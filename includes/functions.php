<?php
/**
 * Helper Functions
 */

/**
 * Check if running on localhost
 * Returns true for CLI mode or when HTTP_HOST is solar-damage-report.hc
 */
function is_localhost() {
    // CLI mode is always considered localhost
    if (php_sapi_name() === 'cli') {
        return true;
    }
    // Web mode - check HTTP_HOST
    return isset($_SERVER['HTTP_HOST']) && $_SERVER['HTTP_HOST'] == "solar-damage-report.hc";
}

/**
 * Get base path for web-accessible URLs
 * Returns the subdirectory path (e.g., "/sol-earth-dashboard") or empty string for localhost
 */
function getBasePath() {
    static $basePath = null;
    
    if ($basePath === null) {
        if (is_localhost()) {
            $basePath = ''; // No subdirectory on localhost
        } else {
            // Read BASE_URL from config/database.php
            $configFile = __DIR__ . '/../config/database.php';
            $baseUrl = null;
            
            if (file_exists($configFile)) {
                // Read the config file and extract BASE_URL
                // The config file sets $BASE_URL as a global variable
                $oldBaseUrl = isset($GLOBALS['BASE_URL']) ? $GLOBALS['BASE_URL'] : null;
                
                // Include the config file to set BASE_URL
                include $configFile;
                
                // Check if BASE_URL was set
                $baseUrl = isset($GLOBALS['BASE_URL']) ? $GLOBALS['BASE_URL'] : (isset($BASE_URL) ? $BASE_URL : $oldBaseUrl);
            }
            
            if ($baseUrl) {
                // Extract path from URL (e.g., "https://www.hardcode-studios.com/sol-earth-dashboard" -> "/sol-earth-dashboard")
                $parsed = parse_url($baseUrl);
                $basePath = $parsed['path'] ?? '';
                // Remove trailing slash for consistency
                if ($basePath && $basePath !== '/') {
                    $basePath = rtrim($basePath, '/');
                }
            } else {
                // Fallback: try to detect from REQUEST_URI or SCRIPT_NAME
                if (isset($_SERVER['SCRIPT_NAME'])) {
                    $scriptName = $_SERVER['SCRIPT_NAME'];
                    // Extract the directory containing the script
                    // For "/sol-earth-dashboard/api/get_solar_events.php", we want "/sol-earth-dashboard"
                    // So we need to go up one level from the script's directory
                    $scriptDir = dirname($scriptName);
                    
                    // If script is in a subdirectory (like "api/", "includes/", etc.), get the parent directory
                    // Check if the directory name is a known subdirectory
                    $knownSubdirs = ['api', 'includes', 'cron', 'assets', 'config'];
                    $dirName = basename($scriptDir);
                    
                    if (in_array($dirName, $knownSubdirs)) {
                        // Script is in a subdirectory, go up one level to get base path
                        $basePath = dirname($scriptDir);
                    } elseif ($scriptDir !== '/' && $scriptDir !== '.') {
                        $basePath = $scriptDir;
                    } else {
                        $basePath = '';
                    }
                    
                    // Ensure we don't have trailing slash
                    if ($basePath && $basePath !== '/') {
                        $basePath = rtrim($basePath, '/');
                    }
                } else {
                    $basePath = '';
                }
            }
        }
    }
    
    return $basePath;
}

/**
 * Get database connection
 * @param bool $forceFresh Force a fresh connection
 * @param int $maxRetries Maximum number of retry attempts for connection errors
 * @return PDO|false Returns PDO on success, false on failure after retries
 */
function getDB($forceFresh = false, $maxRetries = 5) {
    static $pdo = null;
    
    // Force a fresh connection if requested (useful for API endpoints that need latest data)
    if ($forceFresh && $pdo !== null) {
        $pdo = null;
    }
    
    if ($pdo === null) {
        $config = require __DIR__ . '/../config/database.php';
        
        $retryCount = 0;
        $lastError = null;
        
        while ($retryCount <= $maxRetries) {
            try {
                $port = isset($config['port']) ? (int)$config['port'] : 3306;
                $host = $config['host'];
                
                // If host is 'localhost', use '127.0.0.1' to force TCP/IP instead of socket
                if ($host === 'localhost') {
                    $host = '127.0.0.1';
                }
                
                // Build DSN with port to force TCP/IP connection
                $dsn = "mysql:host={$host};port={$port};dbname={$config['database']};charset={$config['charset']}";
                
                // Build options array - ensure all PDO attributes are properly typed
                $options = $config['options'];
                $options[PDO::MYSQL_ATTR_INIT_COMMAND] = "SET NAMES {$config['charset']}";
                
                $pdo = new PDO($dsn, $config['username'], $config['password'], $options);
                
                // Connection successful, break out of retry loop
                break;
                
            } catch (PDOException $e) {
                $lastError = $e;
                $errorCode = $e->getCode();
                $errorMessage = $e->getMessage();
                
                // Check if it's a max_user_connections error (1203) or connection limit error
                $isConnectionLimitError = (
                    strpos($errorMessage, 'max_user_connections') !== false ||
                    strpos($errorMessage, 'Too many connections') !== false ||
                    $errorCode == 1203 ||
                    $errorCode == 1040
                );
                
                // If connection with port fails, try without port (some hosts handle it differently)
                if (strpos($errorMessage, '2002') !== false && $host !== '127.0.0.1' && $retryCount == 0) {
                    try {
                        // Retry without explicit port - let PDO use default
                        $dsn = "mysql:host={$host};dbname={$config['database']};charset={$config['charset']}";
                        $pdo = new PDO($dsn, $config['username'], $config['password'], $config['options']);
                        // Success, break out of retry loop
                        break;
                    } catch (PDOException $e2) {
                        $lastError = $e2;
                        $errorCode = $e2->getCode();
                        $errorMessage = $e2->getMessage();
                        $isConnectionLimitError = (
                            strpos($errorMessage, 'max_user_connections') !== false ||
                            strpos($errorMessage, 'Too many connections') !== false ||
                            $errorCode == 1203 ||
                            $errorCode == 1040
                        );
                    }
                }
                
                // If it's a connection limit error and we have retries left, wait and retry
                if ($isConnectionLimitError && $retryCount < $maxRetries) {
                    $retryCount++;
                    // Exponential backoff: wait 1s, 2s, 4s, 8s
                    $waitTime = pow(2, $retryCount - 1);
                    // Add random jitter (0-1 second) to prevent all scripts from retrying simultaneously
                    $jitter = mt_rand(0, 1000) / 1000;
                    $totalWait = $waitTime + $jitter;
                    logMessage("Database connection limit reached, retrying in " . round($totalWait, 2) . "s (attempt {$retryCount}/{$maxRetries})", 'WARNING');
                    usleep((int)($totalWait * 1000000));
                    continue;
                }
                
                // If we've exhausted retries or it's not a retryable error, break
                break;
            }
        }
        
        // If we still don't have a connection after retries, handle the error
        if ($pdo === null && $lastError !== null) {
            $errorMsg = "Database connection failed: " . $lastError->getMessage();
            $errorMsg .= " (Host: {$config['host']}, Port: {$port}, DB: {$config['database']})";
            
            // Check if it's a connection limit error
            $isConnectionLimitError = (
                strpos($lastError->getMessage(), 'max_user_connections') !== false ||
                strpos($lastError->getMessage(), 'Too many connections') !== false ||
                $lastError->getCode() == 1203 ||
                $lastError->getCode() == 1040
            );
            
            if ($isConnectionLimitError) {
                $errorMsg .= " | Too many database connections. Please wait a moment and try again.";
            }
            
            error_log($errorMsg);
            
            // For web requests, throw an exception instead of dying so the page can handle it gracefully
            if (php_sapi_name() !== 'cli') {
                throw new RuntimeException($errorMsg);
            } else {
                fwrite(STDERR, $errorMsg . "\n");
                exit(1);
            }
        }
    }
    
    return $pdo;
}

/**
 * Get application config
 */
function getConfig($key = null) {
    static $config = null;
    
    if ($config === null) {
        $config = require __DIR__ . '/../config/config.php';
    }
    
    if ($key === null) {
        return $config;
    }
    
    return $config[$key] ?? null;
}

/**
 * Log message to file
 */
function logMessage($message, $type = 'INFO') {
    $log_file = __DIR__ . '/../logs/' . date('Y-m-d') . '.log';
    $log_dir = dirname($log_file);
    
    if (!is_dir($log_dir)) {
        mkdir($log_dir, 0755, true);
    }
    
    $timestamp = date('Y-m-d H:i:s');
    $log_entry = "[$timestamp] [$type] $message\n";
    file_put_contents($log_file, $log_entry, FILE_APPEND);
}

/**
 * Make HTTP request with error handling
 */
function httpRequest($url, $options = []) {
    $defaults = [
        'timeout' => 30,
        'user_agent' => 'Solar Damage Report Bot/1.0',
        'follow_redirects' => true,
        'verify_ssl' => true
    ];
    
    $options = array_merge($defaults, $options);
    
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => $options['timeout'],
        CURLOPT_USERAGENT => $options['user_agent'],
        CURLOPT_FOLLOWLOCATION => $options['follow_redirects'],
        CURLOPT_SSL_VERIFYPEER => $options['verify_ssl'],
        CURLOPT_SSL_VERIFYHOST => $options['verify_ssl'] ? 2 : 0,
    ]);
    
    $response = curl_exec($ch);
    $http_code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $error = curl_error($ch);
    curl_close($ch);
    
    if ($error) {
        logMessage("cURL error for $url: $error", 'ERROR');
        return false;
    }
    
    if ($http_code !== 200) {
        logMessage("HTTP $http_code for $url", 'WARNING');
        return false;
    }
    
    return $response;
}

/**
 * Parse JSON response with error handling
 */
function parseJSON($json_string) {
    $data = json_decode($json_string, true);
    
    if (json_last_error() !== JSON_ERROR_NONE) {
        logMessage("JSON parse error: " . json_last_error_msg(), 'ERROR');
        return false;
    }
    
    return $data;
}

/**
 * Convert UTC datetime string to MySQL datetime
 */
function toMySQLDateTime($datetime_string) {
    try {
        $dt = new DateTime($datetime_string, new DateTimeZone('UTC'));
        return $dt->format('Y-m-d H:i:s');
    } catch (Exception $e) {
        logMessage("DateTime conversion error: " . $e->getMessage(), 'ERROR');
        return null;
    }
}

/**
 * Get current UTC datetime
 */
function getCurrentUTC() {
    return (new DateTime('now', new DateTimeZone('UTC')))->format('Y-m-d H:i:s');
}


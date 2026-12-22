<?php
/**
 * Recursive SWPC Animations Directory Scanner
 * 
 * Phase 1: Go into each directory at https://services.swpc.noaa.gov/images/animations/
 * Phase 2: If the first file is an image, start scanning images, or else if it is a directory, recursively go through each directory
 * Phase 3: Assuming the directory only has files (no folders), then scan each one, if it doesn't return an error, download it (marked to its timestamp)
 */

require_once __DIR__ . '/../includes/functions.php';

logMessage('Starting recursive SWPC animations directory scan');

$baseUrl = 'https://services.swpc.noaa.gov/images/animations/';
$db = getDB();

// Load directory whitelist if configured
$configFile = __DIR__ . '/../config/swpc_directories.php';
$allowedDirectories = [];
if (file_exists($configFile)) {
    $rawDirectories = require $configFile;
    if (!is_array($rawDirectories)) {
        $rawDirectories = [];
    }
    // Normalize directory paths: remove trailing slashes, ensure consistent format
    foreach ($rawDirectories as $dir) {
        $normalized = trim($dir, '/');
        if (!empty($normalized)) {
            $allowedDirectories[] = $normalized;
        }
    }
    if (!empty($allowedDirectories)) {
        logMessage('Using directory whitelist (' . count($allowedDirectories) . ' directories): ' . implode(', ', array_slice($allowedDirectories, 0, 10)) . (count($allowedDirectories) > 10 ? '...' : ''));
    } else {
        logMessage('No directory whitelist - scanning all directories');
    }
}

// Ensure swpc_images table exists
$db->exec("
    CREATE TABLE IF NOT EXISTS swpc_images (
        id INT PRIMARY KEY AUTO_INCREMENT,
        file_path VARCHAR(500) NOT NULL,
        file_name VARCHAR(255) NOT NULL,
        directory VARCHAR(500) DEFAULT '',
        category VARCHAR(50) NOT NULL,
        last_modified DATETIME,
        image_timestamp DATETIME COMMENT 'Timestamp extracted from filename or metadata',
        file_size INT DEFAULT 0,
        image_url VARCHAR(1000) NOT NULL,
        local_path VARCHAR(500),
        cached_at DATETIME,
        metadata JSON,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_category (category),
        INDEX idx_directory (directory),
        INDEX idx_last_modified (last_modified),
        INDEX idx_image_timestamp (image_timestamp),
        INDEX idx_file_path (file_path),
        UNIQUE KEY idx_unique_file_path (file_path)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
");

/**
 * Extract timestamp from filename
 */
function extractTimestampFromFilename($filename) {
    // Try various timestamp patterns in filename
    $patterns = [
        // YYYYMMDD_HHMMSS or YYYYMMDD_HHMM (e.g., 20251114_153000 or 20251114_1530)
        '/\b(\d{8})[_\-\s](\d{4,6})\b/',
        // YYYY-MM-DD_HH-MM-SS or YYYY-MM-DD_HH-MM (e.g., 2025-11-14_15-30-00)
        '/\b(\d{4}-\d{2}-\d{2})[_\-\sT](\d{2}[:-]?\d{2}([:-]?\d{2})?)\b/',
        // YYYYMMDDTHHMMSSZ (ISO format, e.g., 20251114T153000Z)
        '/\b(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z?\b/i',
        // YYYY-MM-DD (e.g., 2025-11-14)
        '/\b(\d{4}-\d{2}-\d{2})\b/',
    ];
    
    foreach ($patterns as $pattern) {
        if (preg_match($pattern, $filename, $matches)) {
            $dateStr = '';
            
            if (count($matches) >= 3) {
                // Format: YYYYMMDD_HHMMSS or YYYYMMDD_HHMM
                if (strlen($matches[1]) === 8 && is_numeric($matches[1])) {
                    $timePart = str_pad($matches[2], 6, '0', STR_PAD_RIGHT);
                    $dateStr = substr($matches[1], 0, 4) . '-' . substr($matches[1], 4, 2) . '-' . substr($matches[1], 6, 2);
                    $dateStr .= ' ' . substr($timePart, 0, 2) . ':' . substr($timePart, 2, 2) . ':' . substr($timePart, 4, 2);
                }
                // Format: YYYY-MM-DD_HH-MM-SS or YYYY-MM-DD_HH-MM
                elseif (strpos($matches[1], '-') !== false) {
                    $dateStr = $matches[1];
                    $timePart = str_replace([':', '-'], '', $matches[2]);
                    $timePart = str_pad($timePart, 6, '0', STR_PAD_RIGHT);
                    $dateStr .= ' ' . substr($timePart, 0, 2) . ':' . substr($timePart, 2, 2) . ':' . substr($timePart, 4, 2);
                }
            } elseif (count($matches) >= 7) {
                // ISO format: YYYYMMDDTHHMMSSZ
                $dateStr = $matches[1] . '-' . $matches[2] . '-' . $matches[3] . ' ' . 
                          $matches[4] . ':' . $matches[5] . ':' . $matches[6];
            } elseif (count($matches) >= 2) {
                // Just date: YYYY-MM-DD
                $dateStr = $matches[1] . ' 00:00:00';
            }
            
            if ($dateStr) {
                try {
                    $timestamp = DateTime::createFromFormat('Y-m-d H:i:s', $dateStr);
                    if ($timestamp) {
                        return $timestamp->format('Y-m-d H:i:s');
                    }
                } catch (Exception $e) {
                    // Continue to next pattern
                }
            }
        }
    }
    
    return null;
}

/**
 * Parse directory listing and return items (files and directories)
 */
function parseDirectoryListing($html, $baseUrl) {
    $items = ['files' => [], 'directories' => []];
    
    $dom = new DOMDocument();
    @$dom->loadHTML('<?xml encoding="UTF-8">' . $html);
    $xpath = new DOMXPath($dom);
    
    // Find all links in the directory listing
    $links = $xpath->query("//a[@href]");
    
    foreach ($links as $link) {
        $href = $link->getAttribute('href');
        $text = trim($link->textContent);
        
        // Skip parent directory, current directory, and navigation links
        if (empty($href) || 
            $href === '../' || 
            $href === './' || 
            $href === '/' ||
            $text === 'Parent Directory' ||
            strtolower($text) === 'parent directory' ||
            strpos($href, '#') === 0 ||
            strpos(strtolower($text), 'parent') !== false) {
            continue;
        }
        
        // Remove query strings and fragments
        $href = strtok($href, '?#');
        
        if (empty($href)) {
            continue;
        }
        
        // Construct full URL
        if (strpos($href, 'http') === 0) {
            $fullUrl = $href;
        } else {
            $fullUrl = rtrim($baseUrl, '/') . '/' . ltrim($href, '/');
        }
        
        // Fix malformed URLs
        $fullUrl = str_replace('https://services.swpc.noaa.govimages/', 'https://services.swpc.noaa.gov/images/', $fullUrl);
        $fullUrl = str_replace('https://services.swpc.noaa.govmages/', 'https://services.swpc.noaa.gov/images/', $fullUrl);
        
        // Check if it's a directory (ends with /) or an image file
        if (substr($href, -1) === '/') {
            $items['directories'][] = [
                'name' => rtrim($href, '/'),
                'url' => $fullUrl
            ];
        } else {
            $ext = strtolower(pathinfo($href, PATHINFO_EXTENSION));
            if (in_array($ext, ['png', 'jpg', 'jpeg', 'gif', 'webp'])) {
                $items['files'][] = [
                    'name' => $href,
                    'url' => $fullUrl
                ];
            }
        }
    }
    
    return $items;
}

/**
 * Download image and extract timestamp
 */
function downloadImage($imageUrl, $directory, $db) {
    global $baseUrl;
    
    // Get HTTP headers to check last-modified
    $ch = curl_init($imageUrl);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HEADER => true,
        CURLOPT_NOBODY => true,
        CURLOPT_TIMEOUT => 30,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_USERAGENT => 'Solar Damage Report Bot/1.0',
        CURLOPT_SSL_VERIFYPEER => true,
    ]);
    
    $headers = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $error = curl_error($ch);
    curl_close($ch);
    
    if ($error) {
        logMessage("  cURL error for $imageUrl: $error", 'WARNING');
        return false;
    }
    
    if ($httpCode !== 200) {
        logMessage("  Image not found (HTTP $httpCode): $imageUrl", 'WARNING');
        return false;
    }
    
    // Extract last-modified from headers
    $lastModified = null;
    if (preg_match('/Last-Modified:\s*(.+)/i', $headers, $matches)) {
        $lastModified = date('Y-m-d H:i:s', strtotime(trim($matches[1])));
    }
    
    // Extract filename from URL
    $urlPath = parse_url($imageUrl, PHP_URL_PATH);
    $fileName = basename($urlPath);
    $fileName = urldecode($fileName);
    
    // Extract timestamp from filename
    $imageTimestamp = extractTimestampFromFilename($fileName);
    
    // If no timestamp from filename, use last-modified
    if (!$imageTimestamp && $lastModified) {
        $imageTimestamp = $lastModified;
    }
    
    // Build file path
    $filePath = $directory . '/' . $fileName;
    
    // Determine category from directory
    $category = 'Animations';
    $dirLower = strtolower($directory);
    if (strpos($dirLower, 'lasco') !== false) {
        $category = 'LASCO';
    } elseif (strpos($dirLower, 'ccor') !== false) {
        $category = 'CCOR';
    } elseif (strpos($dirLower, 'coronagraph') !== false) {
        $category = 'Coronagraph';
    } elseif (strpos($dirLower, 'suvi') !== false) {
        $category = 'SUVI';
    } elseif (strpos($dirLower, 'enlil') !== false) {
        $category = 'ENLIL';
    } elseif (strpos($dirLower, 'ovation') !== false) {
        $category = 'Ovation';
    } elseif (strpos($dirLower, 'geospace') !== false) {
        $category = 'Geospace';
    }
    
    // Store in database
    $stmt = $db->prepare("
        INSERT INTO swpc_images 
        (file_path, file_name, directory, category, image_url, last_modified, image_timestamp, metadata)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
            image_url = VALUES(image_url),
            last_modified = VALUES(last_modified),
            image_timestamp = VALUES(image_timestamp),
            metadata = VALUES(metadata)
    ");
    
    $metadata = json_encode([
        'source' => 'recursive_scan',
        'scanned_at' => getCurrentUTC(),
        'timestamp_source' => $imageTimestamp ? 'filename' : ($lastModified ? 'http_header' : 'none')
    ]);
    
    $stmt->execute([
        $filePath,
        $fileName,
        $directory,
        $category,
        $imageUrl,
        $lastModified ?: getCurrentUTC(),
        $imageTimestamp ?: null,
        $metadata
    ]);
    
    logMessage("  Stored: $filePath" . ($imageTimestamp ? " (timestamp: $imageTimestamp)" : ""));
    
    return true;
}

/**
 * Recursively scan directory
 */
function scanDirectory($directoryUrl, $directoryPath, $db, $depth = 0) {
    global $baseUrl, $allowedDirectories;
    
    // Check if directory is in whitelist (if whitelist is configured)
    if (!empty($allowedDirectories)) {
        // Normalize the directory path for comparison (remove trailing slashes)
        $normalizedPath = trim($directoryPath, '/');
        
        // Special case: if we're at the base "animations" directory, always allow it
        // so we can scan into subdirectories
        if ($normalizedPath === 'animations' || $normalizedPath === '') {
            // Allow base directory to be scanned
        } else {
            // Check if this directory or any parent matches the whitelist
            $pathParts = explode('/', $normalizedPath);
            $matched = false;
            
            // Check exact match first
            if (in_array($normalizedPath, $allowedDirectories)) {
                $matched = true;
            } else {
                // Check if any parent path matches (but not "animations" itself)
                for ($i = count($pathParts); $i > 0; $i--) {
                    $checkPath = implode('/', array_slice($pathParts, 0, $i));
                    // Skip checking "animations" itself - we already allow it above
                    if ($checkPath === 'animations') {
                        continue;
                    }
                    if (in_array($checkPath, $allowedDirectories)) {
                        $matched = true;
                        break;
                    }
                }
            }
            
            if (!$matched) {
                logMessage(str_repeat('  ', $depth) . "Skipping (not in whitelist): $directoryPath");
                return;
            }
        }
    }
    
    // Prevent infinite recursion
    if ($depth > 10) {
        logMessage("  Max depth reached for: $directoryUrl", 'WARNING');
        return;
    }
    
    logMessage(str_repeat('  ', $depth) . "Scanning: $directoryPath");
    
    // Fetch directory listing
    $html = httpRequest($directoryUrl, ['timeout' => 30]);
    if (!$html) {
        logMessage(str_repeat('  ', $depth) . "  Failed to fetch: $directoryUrl", 'WARNING');
        return;
    }
    
    // Parse directory listing
    $items = parseDirectoryListing($html, $directoryUrl);
    
    // Phase 2: Check if first item is an image or directory
    $hasDirectories = !empty($items['directories']);
    $hasFiles = !empty($items['files']);
    
    if ($hasDirectories) {
        // Phase 2: Recursively go through each subdirectory
        foreach ($items['directories'] as $subdir) {
            $subdirUrl = $subdir['url'];
            $subdirPath = $directoryPath . '/' . $subdir['name'];
            scanDirectory($subdirUrl, $subdirPath, $db, $depth + 1);
        }
    }
    
    // Phase 3: If directory has files (and no subdirectories, or we're processing files anyway)
    // Scan each image file
    if ($hasFiles && !$hasDirectories) {
        // This directory only has files - scan all images
        logMessage(str_repeat('  ', $depth) . "  Found " . count($items['files']) . " image(s)");
        
        foreach ($items['files'] as $file) {
            // Download and store image with timestamp
            downloadImage($file['url'], $directoryPath, $db);
            
            // Small delay to avoid overwhelming server
            usleep(50000); // 0.05 seconds
        }
    } elseif ($hasFiles && $hasDirectories) {
        // Directory has both files and subdirectories
        // Process files in current directory
        logMessage(str_repeat('  ', $depth) . "  Found " . count($items['files']) . " image(s) in mixed directory");
        
        foreach ($items['files'] as $file) {
            downloadImage($file['url'], $directoryPath, $db);
            usleep(50000);
        }
    }
}

// Start recursive scan from base animations directory
logMessage("Starting recursive scan from: $baseUrl");
scanDirectory($baseUrl, 'animations', $db, 0);

logMessage('Recursive SWPC animations scan complete');


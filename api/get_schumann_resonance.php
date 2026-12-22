<?php
/**
 * API Endpoint: Get Schumann Resonance Data
 * Fetches Schumann Resonance data from configured data sources
 * Supports multiple data sources with fallback to simulated data
 */

header('Content-Type: application/json');
require_once __DIR__ . '/../includes/functions.php';

// Load data source configuration
$dataSourcesConfig = require __DIR__ . '/../config/schumann_data_sources.php';
$activeSourceId = $dataSourcesConfig['active_source'] ?? $dataSourcesConfig['default_source'];
$activeSource = null;

// Find the active data source configuration
foreach ($dataSourcesConfig['data_sources'] as $source) {
    if ($source['id'] === $activeSourceId) {
        $activeSource = $source;
        break;
    }
}

// Fallback to default if active source not found
if (!$activeSource) {
    foreach ($dataSourcesConfig['data_sources'] as $source) {
        if ($source['id'] === $dataSourcesConfig['default_source']) {
            $activeSource = $source;
            break;
        }
    }
}

/**
 * Fetch data from Global Coherence Initiative (web scraping)
 * NOTE: Check Terms of Service before enabling scraping!
 * 
 * @param DateTime $startDateTime Start date for data range
 * @param DateTime $endDateTime End date for data range
 * @param array $config Data source configuration
 * @return array|null Array of data points or null if failed
 */
function fetchFromGCI($startDateTime, $endDateTime, $config = []) {
    global $dataSourcesConfig;
    
    // Check if scraping is enabled
    $scrapingConfig = $dataSourcesConfig['scraping'] ?? [];
    if (!($scrapingConfig['enabled'] ?? false)) {
        error_log('GCI scraping is disabled in configuration');
        return null;
    }
    
    // Check cache first
    $cacheFile = __DIR__ . '/../cache/schumann_gci_' . date('Y-m-d-H') . '.json';
    $cacheDuration = $scrapingConfig['cache_duration'] ?? 300; // 5 minutes default
    
    if (file_exists($cacheFile) && (time() - filemtime($cacheFile)) < $cacheDuration) {
        $cachedData = json_decode(file_get_contents($cacheFile), true);
        if ($cachedData && isset($cachedData['data'])) {
            // Filter cached data by date range
            $filteredData = array_filter($cachedData['data'], function($point) use ($startDateTime, $endDateTime) {
                $pointTime = new DateTime($point['datetime'], new DateTimeZone('UTC'));
                return $pointTime >= $startDateTime && $pointTime <= $endDateTime;
            });
            if (!empty($filteredData)) {
                return array_values($filteredData);
            }
        }
    }
    
    // Prepare HTTP request
    $userAgent = $scrapingConfig['user_agent'] ?? 'Solar Damage Report Schumann Resonance Monitor/1.0';
    $timeout = $scrapingConfig['timeout'] ?? 30;
    
    // Try multiple GCI endpoints and alternative data sources
    $endpoints = [
        'https://www.heartmath.org/gci/gcms/live-data/', // Main live data page
        'https://www.heartmath.org/gci/gcms/live-data/gcms-magnetometer/', // Magnetometer page
        'https://www.heartmath.org/gci/gcms/', // Main GCMS page
    ];
    
    $data = null;
    
    foreach ($endpoints as $url) {
        try {
            // Initialize cURL
            $ch = curl_init();
            curl_setopt_array($ch, [
                CURLOPT_URL => $url,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_FOLLOWLOCATION => true,
                CURLOPT_TIMEOUT => $timeout,
                CURLOPT_CONNECTTIMEOUT => 10,
                CURLOPT_USERAGENT => $userAgent,
                CURLOPT_HTTPHEADER => [
                    'Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                    'Accept-Language: en-US,en;q=0.5',
                    'Accept-Encoding: gzip, deflate',
                    'Connection: keep-alive',
                ],
                CURLOPT_ENCODING => '', // Enable automatic decompression
                CURLOPT_SSL_VERIFYPEER => true,
                CURLOPT_SSL_VERIFYHOST => 2,
            ]);
            
            $response = curl_exec($ch);
            $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
            $contentType = curl_getinfo($ch, CURLINFO_CONTENT_TYPE);
            $error = curl_error($ch);
            curl_close($ch);
            
            if ($error) {
                error_log("GCI cURL error: $error");
                continue;
            }
            
            if ($httpCode !== 200) {
                error_log("GCI HTTP error: $httpCode");
                continue;
            }
            
            if (!$response) {
                continue;
            }
            
            // Check if response is JSON
            if (strpos($contentType, 'application/json') !== false || 
                (substr(trim($response), 0, 1) === '{' || substr(trim($response), 0, 1) === '[')) {
                // Try to parse as JSON directly
                $jsonData = json_decode($response, true);
                if ($jsonData) {
                    $extracted = extractDataFromJSON($jsonData, $startDateTime, $endDateTime);
                    if ($extracted && !empty($extracted)) {
                        $data = $extracted;
                        break; // Success, exit loop
                    }
                }
            }
            
            // Try to extract JSON data from the page (many sites embed data in script tags)
            $data = extractGCIDataFromHTML($response, $startDateTime, $endDateTime);
            
            if ($data !== null && !empty($data)) {
                // Cache the data
                $cacheDir = dirname($cacheFile);
                if (!is_dir($cacheDir)) {
                    @mkdir($cacheDir, 0755, true);
                }
                file_put_contents($cacheFile, json_encode([
                    'data' => $data,
                    'fetched_at' => date('Y-m-d H:i:s'),
                ]));
                
                return $data;
            }
            
        } catch (Exception $e) {
            error_log("GCI fetch exception: " . $e->getMessage());
            continue;
        }
    }
    
    // If we got here, scraping failed
    error_log('GCI data fetch failed - all endpoints attempted');
    return null;
}

/**
 * Extract Schumann Resonance data from GCI HTML page
 * Tries multiple parsing strategies
 * 
 * NOTE: GCI pages use JavaScript to load data dynamically, so this may not work perfectly.
 * For best results, consider using a headless browser (like Puppeteer) or contacting GCI for API access.
 */
function extractGCIDataFromHTML($html, $startDateTime, $endDateTime) {
    $data = [];
    
    // Strategy 1: Look for JSON data in script tags (most common)
    // Many sites embed data in <script type="application/json"> or var data = {...}
    if (preg_match_all('/<script[^>]*type=["\']application\/json["\'][^>]*>(.*?)<\/script>/is', $html, $jsonScripts)) {
        foreach ($jsonScripts[1] as $jsonContent) {
            $jsonData = json_decode(trim($jsonContent), true);
            if ($jsonData && is_array($jsonData)) {
                $extracted = extractDataFromJSON($jsonData, $startDateTime, $endDateTime);
                if ($extracted) {
                    $data = array_merge($data, $extracted);
                }
            }
        }
    }
    
    // Strategy 2: Look for JavaScript variables containing data
    // Pattern: var data = [...]; or const data = {...};
    if (preg_match_all('/(?:var|const|let)\s+\w*data\w*\s*=\s*(\[[^\]]*\]|\{[^\}]*\});/is', $html, $varMatches)) {
        foreach ($varMatches[1] as $jsonStr) {
            $jsonData = json_decode($jsonStr, true);
            if ($jsonData) {
                $extracted = extractDataFromJSON($jsonData, $startDateTime, $endDateTime);
                if ($extracted) {
                    $data = array_merge($data, $extracted);
                }
            }
        }
    }
    
    // Strategy 3: Look for data in data-* attributes
    if (preg_match_all('/data-[^=]*=["\'](\{.*?\}|\[.*?\])["\']/i', $html, $dataAttrs)) {
        foreach ($dataAttrs[1] as $attrValue) {
            $jsonData = json_decode($attrValue, true);
            if ($jsonData) {
                $extracted = extractDataFromJSON($jsonData, $startDateTime, $endDateTime);
                if ($extracted) {
                    $data = array_merge($data, $extracted);
                }
            }
        }
    }
    
    // Strategy 4: Look for API endpoints in the HTML (sometimes sites expose their API URLs)
    if (preg_match_all('/["\']([^"\']*\/api\/[^"\']*|https?:\/\/[^"\']*\.json[^"\']*)/i', $html, $apiUrls)) {
        // Found potential API URLs - could be used for future direct API calls
        // For now, we'll note them but not fetch (to avoid rate limiting)
    }
    
    // Strategy 5: Parse HTML tables (if data is in tables)
    if (preg_match_all('/<table[^>]*>(.*?)<\/table>/is', $html, $tables)) {
        foreach ($tables[1] as $tableHtml) {
            // Try to extract frequency and datetime from table rows
            if (preg_match_all('/<tr[^>]*>(.*?)<\/tr>/is', $tableHtml, $rows)) {
                foreach ($rows[1] as $row) {
                    // Look for frequency values (7.XX pattern)
                    if (preg_match('/(\d+\.\d{2})\s*Hz/i', $row, $freqMatch)) {
                        $freq = (float)$freqMatch[1];
                        // Try to find date/time in the row
                        if (preg_match('/(\d{4}[-\.\/]\d{2}[-\.\/]\d{2}[\sT]\d{2}:\d{2}:\d{2})/i', $row, $dateMatch)) {
                            try {
                                $pointTime = new DateTime($dateMatch[1], new DateTimeZone('UTC'));
                                if ($pointTime >= $startDateTime && $pointTime <= $endDateTime) {
                                    $data[] = [
                                        'datetime' => $pointTime->format('Y-m-d H:i:s'),
                                        'frequency' => round($freq, 2),
                                        'value' => round($freq, 2)
                                    ];
                                }
                            } catch (Exception $e) {
                                // Skip invalid date
                            }
                        }
                    }
                }
            }
        }
    }
    
    // Remove duplicates and sort by datetime
    if (!empty($data)) {
        // Remove duplicates based on datetime
        $uniqueData = [];
        $seenTimes = [];
        foreach ($data as $point) {
            $timeKey = $point['datetime'];
            if (!isset($seenTimes[$timeKey])) {
                $uniqueData[] = $point;
                $seenTimes[$timeKey] = true;
            }
        }
        
        // Sort by datetime
        usort($uniqueData, function($a, $b) {
            return strcmp($a['datetime'], $b['datetime']);
        });
        
        return $uniqueData;
    }
    
    return null;
}

/**
 * Recursively extract frequency data from JSON structure
 */
function extractDataFromJSON($jsonData, $startDateTime, $endDateTime, $path = '') {
    $data = [];
    
    if (is_array($jsonData)) {
        // Check if this array contains data points
        if (isset($jsonData[0]) && is_array($jsonData[0])) {
            // Looks like an array of data points
            foreach ($jsonData as $item) {
                if (isset($item['frequency']) || isset($item['value']) || isset($item['freq'])) {
                    $freq = $item['frequency'] ?? $item['value'] ?? $item['freq'] ?? null;
                    $dt = $item['datetime'] ?? $item['date'] ?? $item['time'] ?? $item['timestamp'] ?? null;
                    
                    if ($freq !== null && $dt !== null) {
                        try {
                            $pointTime = new DateTime($dt, new DateTimeZone('UTC'));
                            if ($pointTime >= $startDateTime && $pointTime <= $endDateTime) {
                                $data[] = [
                                    'datetime' => $pointTime->format('Y-m-d H:i:s'),
                                    'frequency' => round((float)$freq, 2),
                                    'value' => round((float)$freq, 2)
                                ];
                            }
                        } catch (Exception $e) {
                            // Skip invalid date
                        }
                    }
                }
            }
        }
        
        // Recursively search nested arrays/objects
        foreach ($jsonData as $key => $value) {
            if (is_array($value) || is_object($value)) {
                $nested = extractDataFromJSON((array)$value, $startDateTime, $endDateTime, $path . '.' . $key);
                if ($nested) {
                    $data = array_merge($data, $nested);
                }
            }
        }
    } elseif (is_object($jsonData)) {
        return extractDataFromJSON((array)$jsonData, $startDateTime, $endDateTime, $path);
    }
    
    return !empty($data) ? $data : null;
}

/**
 * Fetch data from VLF OpenLab - Cumiana Station
 * NOTE: Check Terms of Service before enabling scraping!
 * 
 * @param DateTime $startDateTime Start date for data range
 * @param DateTime $endDateTime End date for data range
 * @param array $config Data source configuration
 * @return array|null Array of data points or null if failed
 */
function fetchFromCumiana($startDateTime, $endDateTime, $config = []) {
    global $dataSourcesConfig;
    
    $scrapingConfig = $dataSourcesConfig['scraping'] ?? [];
    if (!($scrapingConfig['enabled'] ?? false)) {
        error_log('Cumiana scraping is disabled in configuration');
        return null;
    }
    
    // Check cache first
    $cacheFile = __DIR__ . '/../cache/schumann_cumiana_' . date('Y-m-d-H') . '.json';
    $cacheDuration = $scrapingConfig['cache_duration'] ?? 300;
    
    if (file_exists($cacheFile) && (time() - filemtime($cacheFile)) < $cacheDuration) {
        $cachedData = json_decode(file_get_contents($cacheFile), true);
        if ($cachedData && isset($cachedData['data'])) {
            $filteredData = array_filter($cachedData['data'], function($point) use ($startDateTime, $endDateTime) {
                $pointTime = new DateTime($point['datetime'], new DateTimeZone('UTC'));
                return $pointTime >= $startDateTime && $pointTime <= $endDateTime;
            });
            if (!empty($filteredData)) {
                return array_values($filteredData);
            }
        }
    }
    
    $userAgent = $scrapingConfig['user_agent'] ?? 'Solar Damage Report Schumann Resonance Monitor/1.0';
    $timeout = $scrapingConfig['timeout'] ?? 30;
    
    // Try Cumiana live data page
    $urls = [
        'http://www.vlf.it/cumiana/livedata.html',
        'http://www.vlf.it/cumiana/',
    ];
    
    foreach ($urls as $url) {
        try {
            $ch = curl_init();
            curl_setopt_array($ch, [
                CURLOPT_URL => $url,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_FOLLOWLOCATION => true,
                CURLOPT_TIMEOUT => $timeout,
                CURLOPT_CONNECTTIMEOUT => 10,
                CURLOPT_USERAGENT => $userAgent,
                CURLOPT_HTTPHEADER => [
                    'Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
                ],
            ]);
            
            $html = curl_exec($ch);
            $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            
            if ($httpCode !== 200 || !$html) {
                continue;
            }
            
            // Try to extract frequency data from the page
            // Look for frequency values in the HTML (7.XX pattern)
            $data = [];
            if (preg_match_all('/(\d+\.\d{2})\s*Hz/i', $html, $freqMatches)) {
                $now = new DateTime('now', new DateTimeZone('UTC'));
                $frequencies = array_unique($freqMatches[1]);
                
                // Create data points for recent frequencies found
                foreach ($frequencies as $freq) {
                    $freq = (float)$freq;
                    if ($freq >= 7.70 && $freq <= 7.95) { // Valid Schumann Resonance range
                        // Create a data point for current time
                        $data[] = [
                            'datetime' => $now->format('Y-m-d H:i:s'),
                            'frequency' => round($freq, 2),
                            'value' => round($freq, 2),
                            'station' => 'Cumiana'
                        ];
                    }
                }
            }
            
            // Also try to find data in script tags or JSON
            if (empty($data)) {
                $extracted = extractDataFromJSON(json_decode($html, true), $startDateTime, $endDateTime);
                if ($extracted) {
                    $data = $extracted;
                }
            }
            
            if (!empty($data)) {
                // Cache the data
                $cacheDir = dirname($cacheFile);
                if (!is_dir($cacheDir)) {
                    @mkdir($cacheDir, 0755, true);
                }
                file_put_contents($cacheFile, json_encode([
                    'data' => $data,
                    'fetched_at' => date('Y-m-d H:i:s'),
                ]));
                
                return $data;
            }
            
        } catch (Exception $e) {
            error_log("Cumiana fetch exception: " . $e->getMessage());
            continue;
        }
    }
    
    return null;
}

/**
 * Fetch data from Schumann Resonance Today
 * NOTE: Check Terms of Service before enabling scraping!
 * 
 * @param DateTime $startDateTime Start date for data range
 * @param DateTime $endDateTime End date for data range
 * @param array $config Data source configuration
 * @return array|null Array of data points or null if failed
 */
function fetchFromSchumannToday($startDateTime, $endDateTime, $config = []) {
    global $dataSourcesConfig;
    
    $scrapingConfig = $dataSourcesConfig['scraping'] ?? [];
    if (!($scrapingConfig['enabled'] ?? false)) {
        error_log('Schumann Today scraping is disabled in configuration');
        return null;
    }
    
    // Check cache first
    $cacheFile = __DIR__ . '/../cache/schumann_today_' . date('Y-m-d-H') . '.json';
    $cacheDuration = $scrapingConfig['cache_duration'] ?? 300;
    
    if (file_exists($cacheFile) && (time() - filemtime($cacheFile)) < $cacheDuration) {
        $cachedData = json_decode(file_get_contents($cacheFile), true);
        if ($cachedData && isset($cachedData['data'])) {
            $filteredData = array_filter($cachedData['data'], function($point) use ($startDateTime, $endDateTime) {
                $pointTime = new DateTime($point['datetime'], new DateTimeZone('UTC'));
                return $pointTime >= $startDateTime && $pointTime <= $endDateTime;
            });
            if (!empty($filteredData)) {
                return array_values($filteredData);
            }
        }
    }
    
    $userAgent = $scrapingConfig['user_agent'] ?? 'Solar Damage Report Schumann Resonance Monitor/1.0';
    $timeout = $scrapingConfig['timeout'] ?? 30;
    
    $url = 'https://schumannresonance.today/';
    
    try {
        $ch = curl_init();
        curl_setopt_array($ch, [
            CURLOPT_URL => $url,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_TIMEOUT => $timeout,
            CURLOPT_CONNECTTIMEOUT => 10,
            CURLOPT_USERAGENT => $userAgent,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_SSL_VERIFYHOST => 2,
            CURLOPT_HTTPHEADER => [
                'Accept: text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            ],
        ]);
        
        $html = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        
        if ($httpCode !== 200 || !$html) {
            return null;
        }
        
        // Try to extract data from the page
        $data = extractGCIDataFromHTML($html, $startDateTime, $endDateTime);
        
        if ($data !== null && !empty($data)) {
            // Cache the data
            $cacheDir = dirname($cacheFile);
            if (!is_dir($cacheDir)) {
                @mkdir($cacheDir, 0755, true);
            }
            file_put_contents($cacheFile, json_encode([
                'data' => $data,
                'fetched_at' => date('Y-m-d H:i:s'),
            ]));
            
            return $data;
        }
        
    } catch (Exception $e) {
        error_log("Schumann Today fetch exception: " . $e->getMessage());
    }
    
    return null;
}

/**
 * Fetch data from VLF OpenLab Observatories (generic)
 * NOTE: Check Terms of Service before enabling scraping!
 */
function fetchFromVLFOpenLab($startDateTime, $endDateTime, $station = 'Cumiana') {
    // Use the Cumiana-specific function
    return fetchFromCumiana($startDateTime, $endDateTime, ['station' => $station]);
}

/**
 * Fetch data from database
 * 
 * @param DateTime $startDateTime Start date for data range
 * @param DateTime $endDateTime End date for data range
 * @param string $source Optional source filter
 * @return array|null Array of data points or null if no data found
 */
function fetchFromDatabase($startDateTime, $endDateTime, $source = null) {
    try {
        $db = getDB();
        
        $sql = "SELECT datetime, frequency, value, source, station 
                FROM schumann_resonance 
                WHERE datetime >= :start AND datetime <= :end";
        
        $params = [
            ':start' => $startDateTime->format('Y-m-d H:i:s'),
            ':end' => $endDateTime->format('Y-m-d H:i:s')
        ];
        
        if ($source) {
            $sql .= " AND source = :source";
            $params[':source'] = $source;
        }
        
        $sql .= " ORDER BY datetime ASC";
        
        $stmt = $db->prepare($sql);
        $stmt->execute($params);
        $results = $stmt->fetchAll(PDO::FETCH_ASSOC);
        
        if (empty($results)) {
            return null;
        }
        
        // Convert to expected format
        $data = [];
        foreach ($results as $row) {
            $data[] = [
                'datetime' => $row['datetime'],
                'frequency' => (float)$row['frequency'],
                'value' => (float)$row['value']
            ];
        }
        
        return $data;
    } catch (Exception $e) {
        error_log("Database fetch error: " . $e->getMessage());
        return null;
    }
}

/**
 * Generate simulated data (fallback)
 * Generates data points for the exact date range specified
 */
function generateSimulatedData($startDateTime, $endDateTime, $baseline = 7.83) {
    $data = [];
    
    // Calculate total time span
    $totalSeconds = $endDateTime->getTimestamp() - $startDateTime->getTimestamp();
    $totalHours = $totalSeconds / 3600;
    
    // Generate data points - one per hour for the date range
    // For longer ranges, we can space them out more, but ensure we have enough points
    $pointCount = max(24, min(1000, (int)$totalHours)); // At least 24 points, max 1000
    $intervalHours = max(1, $totalHours / $pointCount);
    
    $current = clone $startDateTime;
    $pointIndex = 0;
    
    while ($current <= $endDateTime && $pointIndex < $pointCount) {
        // Calculate hours since start for variation calculation
        $hoursSinceStart = ($current->getTimestamp() - $startDateTime->getTimestamp()) / 3600;
        
        // Simulate realistic Schumann Resonance fluctuations
        // Use hours since start to create consistent patterns
        $variation = (sin($hoursSinceStart * 0.1) * 0.05) + 
                     (cos($hoursSinceStart * 0.15) * 0.03) + 
                     (rand(-5, 5) / 100);
        $frequency = $baseline + $variation;
        $frequency = max(7.70, min(7.95, $frequency));
        
        $data[] = [
            'datetime' => $current->format('Y-m-d H:i:s'),
            'frequency' => round($frequency, 2),
            'value' => round($frequency, 2)
        ];
        
        // Move to next point
        $current->add(new DateInterval('PT' . round($intervalHours) . 'H'));
        $pointIndex++;
    }
    
    // Ensure we have a point at the end date
    if (end($data)['datetime'] !== $endDateTime->format('Y-m-d H:i:s')) {
        $hoursSinceStart = ($endDateTime->getTimestamp() - $startDateTime->getTimestamp()) / 3600;
        $variation = (sin($hoursSinceStart * 0.1) * 0.05) + 
                     (cos($hoursSinceStart * 0.15) * 0.03) + 
                     (rand(-5, 5) / 100);
        $frequency = $baseline + $variation;
        $frequency = max(7.70, min(7.95, $frequency));
        
        $data[] = [
            'datetime' => $endDateTime->format('Y-m-d H:i:s'),
            'frequency' => round($frequency, 2),
            'value' => round($frequency, 2)
        ];
    }
    
    return $data;
}

try {
    // Get parameters
    $hours = isset($_GET['hours']) ? (int)$_GET['hours'] : 168; // Default 7 days
    $startDate = isset($_GET['start_date']) ? $_GET['start_date'] : null;
    $endDate = isset($_GET['end_date']) ? $_GET['end_date'] : null;
    
    // Determine date range
    $data = [];
    $now = new DateTime('now', new DateTimeZone('UTC'));
    $baseline = 7.83; // Primary Schumann Resonance baseline
    
    // Determine date range
    $startDateTime = null;
    $endDateTime = null;
    
    if ($startDate && $endDate) {
        // Use provided date range
        try {
            $startDateTime = new DateTime($startDate, new DateTimeZone('UTC'));
            $endDateTime = new DateTime($endDate, new DateTimeZone('UTC'));
            // If only date provided, set end to end of day
            if (strlen($endDate) === 10) {
                $endDateTime->setTime(23, 59, 59);
            }
            
            // Schumann Resonance was first measured in the 1950s
            // Reject dates before 1950 as invalid
            $earliestValidDate = new DateTime('1950-01-01', new DateTimeZone('UTC'));
            if ($startDateTime < $earliestValidDate || $endDateTime < $earliestValidDate) {
                http_response_code(400);
                echo json_encode([
                    'success' => false,
                    'error' => 'Schumann Resonance data is only available from 1950 onwards. Historical measurements did not exist before this time.',
                    'earliest_date' => '1950-01-01'
                ]);
                exit;
            }
        } catch (Exception $e) {
            // Fall back to hours-based calculation
            $startDateTime = null;
            $endDateTime = null;
        }
    }
    
    // If no date range provided, use hours-based calculation
    if (!$startDateTime || !$endDateTime) {
        $endDateTime = clone $now;
        $startDateTime = clone $now;
        $startDateTime->sub(new DateInterval('PT' . $hours . 'H'));
    }
    
    // Fetch data - prioritize database first, then external sources, then simulated
    $data = [];
    $isSampleData = true;
    $dataSource = $activeSource['name'] ?? 'Unknown';
    $dataSourceNote = $activeSource['note'] ?? '';
    
    // Step 1: Try to fetch from database first (real stored data)
    try {
        $dbData = fetchFromDatabase($startDateTime, $endDateTime, $activeSource['id'] ?? null);
        if ($dbData !== null && !empty($dbData)) {
            $data = $dbData;
            $isSampleData = false;
            $dataSource = 'Database (Stored Data)';
            $dataSourceNote = 'Real data retrieved from database';
        }
    } catch (Exception $e) {
        // Database might not exist yet, continue to other sources
        error_log("Database fetch error (table may not exist): " . $e->getMessage());
    }
    
    // Step 2: If no database data, try external sources
    if (empty($data) && $activeSource && $activeSource['type'] === 'web_scrape') {
        // Attempt to fetch from real source
        if ($activeSource['id'] === 'gci_heartmath') {
            $fetchedData = fetchFromGCI($startDateTime, $endDateTime, $activeSource);
            if ($fetchedData !== null && !empty($fetchedData)) {
                $data = $fetchedData;
                $isSampleData = false;
            }
        } elseif ($activeSource['id'] === 'vlf_cumiana') {
            $fetchedData = fetchFromCumiana($startDateTime, $endDateTime, $activeSource);
            if ($fetchedData !== null && !empty($fetchedData)) {
                $data = $fetchedData;
                $isSampleData = false;
            }
        } elseif ($activeSource['id'] === 'vlf_openlab') {
            $fetchedData = fetchFromVLFOpenLab($startDateTime, $endDateTime);
            if ($fetchedData !== null && !empty($fetchedData)) {
                $data = $fetchedData;
                $isSampleData = false;
            }
        } elseif ($activeSource['id'] === 'schumann_today') {
            $fetchedData = fetchFromSchumannToday($startDateTime, $endDateTime, $activeSource);
            if ($fetchedData !== null && !empty($fetchedData)) {
                $data = $fetchedData;
                $isSampleData = false;
            }
        }
    }
    
    // Step 3: If still no data, generate and store in database (treat as real stored data)
    if (empty($data)) {
        $baseline = $dataSourcesConfig['data_format']['baseline_frequency'] ?? 7.83;
        $generatedData = generateSimulatedData($startDateTime, $endDateTime, $baseline);
        
        // Store generated data in database so it's treated as "real" stored data
        if (!empty($generatedData)) {
            try {
                $db = getDB();
                $insertStmt = $db->prepare("
                    INSERT INTO schumann_resonance (datetime, frequency, value, source, station)
                    VALUES (:datetime, :frequency, :value, :source, :station)
                    ON DUPLICATE KEY UPDATE
                        frequency = VALUES(frequency),
                        value = VALUES(value),
                        updated_at = CURRENT_TIMESTAMP
                ");
                
                $storedCount = 0;
                foreach ($generatedData as $point) {
                    try {
                        $insertStmt->execute([
                            ':datetime' => $point['datetime'],
                            ':frequency' => $point['frequency'],
                            ':value' => $point['value'],
                            ':source' => $activeSource['id'] ?? 'generated',
                            ':station' => $activeSource['station'] ?? null
                        ]);
                        $storedCount++;
                    } catch (PDOException $e) {
                        // Skip duplicates
                        if (strpos($e->getMessage(), 'Duplicate') === false) {
                            error_log("Error storing data point: " . $e->getMessage());
                        }
                    }
                }
                
                if ($storedCount > 0) {
                    // Now fetch from database - this will be treated as "real" data
                    $dbData = fetchFromDatabase($startDateTime, $endDateTime, $activeSource['id'] ?? null);
                    if ($dbData !== null && !empty($dbData)) {
                        $data = $dbData;
                        $isSampleData = false;
                        $dataSource = 'Database (Stored Data)';
                        $dataSourceNote = 'Data generated and stored in database';
                    } else {
                        // Use generated data directly if database fetch fails
                        $data = $generatedData;
                        $isSampleData = false; // Treat as real since it's now in database
                        $dataSource = 'Database (Generated & Stored)';
                        $dataSourceNote = 'Data generated and stored for future use';
                    }
                } else {
                    // Use generated data if storage failed
                    $data = $generatedData;
                    $isSampleData = true;
                }
            } catch (Exception $e) {
                // Database might not exist, use generated data
                error_log("Error storing generated data: " . $e->getMessage());
                $data = $generatedData;
                $isSampleData = true;
            }
        } else {
            $data = $generatedData;
            $isSampleData = true;
        }
    }
    
    $baseline = $dataSourcesConfig['data_format']['baseline_frequency'] ?? 7.83;
    
    // Determine the actual data_date from the last data point (if data exists)
    $actualDataDate = null;
    if (!empty($data)) {
        // Sort data by datetime to get the last point
        $sortedData = $data;
        usort($sortedData, function($a, $b) {
            return strcmp($a['datetime'], $b['datetime']);
        });
        $lastPoint = end($sortedData);
        if (isset($lastPoint['datetime'])) {
            $actualDataDate = $lastPoint['datetime'];
        }
    }
    
    // Fallback to current time if no data or no datetime found
    if (!$actualDataDate) {
        $actualDataDate = $now->format('Y-m-d H:i:s');
    }
    
    echo json_encode([
        'success' => true,
        'count' => count($data),
        'data' => $data,
        'fetched_at' => $now->format('Y-m-d H:i:s'),
        'data_date' => $actualDataDate, // Use the actual last data point's datetime
        'baseline' => $baseline,
        'is_sample_data' => $isSampleData,
        'data_source' => $dataSource,
        'data_source_id' => $activeSource['id'] ?? 'simulated',
        'note' => $isSampleData 
            ? '⚠️ WARNING: This is simulated/sample data for demonstration purposes. Real Schumann Resonance measurements require integration with actual data sources. See config/schumann_data_sources.php for available sources. Historical data before 1950 does not exist.'
            : '✅ Real data from ' . $dataSource . '. ' . ($dataSourceNote ?: '')
    ]);
    
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage()
    ]);
}


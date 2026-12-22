<?php
/**
 * API Endpoint: Get Solar Events
 * Returns JSON array of solar events and space weather conditions
 */

header('Content-Type: application/json');
require_once __DIR__ . '/../includes/functions.php';

// Force a fresh database connection to avoid stale data
// Use forceFresh=true to bypass static cache and get latest data
if (function_exists('getDB')) {
    // Force a fresh connection to ensure we see latest data
    $db = getDB(true); // true = force fresh connection
    
    // Force MySQL to refresh and ensure we see latest data
    $db->exec('SET SESSION TRANSACTION ISOLATION LEVEL READ COMMITTED');
    
    // Verify we're connected to the right database and can see latest data
    $dbCheck = $db->query("SELECT DATABASE() as db_name, COUNT(*) as total FROM solar_events");
    $dbInfo = $dbCheck->fetch(PDO::FETCH_ASSOC);
    
    // Log database info for debugging
    $debugFile = __DIR__ . '/../debug_solar_events.txt';
    file_put_contents($debugFile, "=== API Database Connection Check ===\n", FILE_APPEND);
    file_put_contents($debugFile, "Database: {$dbInfo['db_name']}, Total events visible: {$dbInfo['total']}\n", FILE_APPEND);
    
    // Get latest event date to verify we're seeing current data
    $latestStmt = $db->query("SELECT MAX(DATE(COALESCE(peak_time, start_time))) as latest FROM solar_events WHERE COALESCE(peak_time, start_time) IS NOT NULL");
    $latestInfo = $latestStmt->fetch(PDO::FETCH_ASSOC);
    file_put_contents($debugFile, "Latest event date visible to API: " . ($latestInfo['latest'] ?? 'NULL') . "\n", FILE_APPEND);
    
    // Force a simple query to ensure connection is fresh
    $db->query('SELECT 1');
} else {
    die('Database connection function not available');
}

try {
    // Clear debug file if it's getting too large (keep last 1000 lines)
    $debugFile = __DIR__ . '/../debug_solar_events.txt';
    if (file_exists($debugFile) && filesize($debugFile) > 100000) { // 100KB
        $lines = file($debugFile);
        if (count($lines) > 1000) {
            $keepLines = array_slice($lines, -1000);
            file_put_contents($debugFile, implode('', $keepLines));
        }
    }
    
    // Request parameters
    // Default to last 30 days to ensure we get recent data including Nov 29 - Dec 5
    $start_date = $_GET['start_date'] ?? date('Y-m-d', strtotime('-30 days'));
    $end_date = $_GET['end_date'] ?? date('Y-m-d H:i:s');
    $event_type_param = $_GET['event_type'] ?? null;
    $limit = isset($_GET['limit']) ? max(1, (int)$_GET['limit']) : 50;
    
    // Normalize date formats - handle both date-only and datetime formats
    // First, handle ISO datetime format (with T separator)
    $start_date = str_replace('T', ' ', $start_date);
    $end_date = str_replace('T', ' ', $end_date);
    
    // Trim any whitespace
    $start_date = trim($start_date);
    $end_date = trim($end_date);
    
    // If start_date is date-only, add time component
    if (strlen($start_date) === 10 && strpos($start_date, ' ') === false) {
        $start_date = $start_date . ' 00:00:00';
    }
    // If end_date is date-only, add time component
    if (strlen($end_date) === 10 && strpos($end_date, ' ') === false) {
        $end_date = $end_date . ' 23:59:59';
    }

    $eventTypesFilter = null;
    if ($event_type_param) {
        $eventTypesFilter = array_values(array_filter(array_map('trim', explode(',', $event_type_param))));
        if (empty($eventTypesFilter)) {
            $eventTypesFilter = null;
        }
    }

    $result = [
        'space_weather' => [],
        'solar_images' => [],
        'solar_events' => [],
        'metadata' => [
            'requested_range' => [
                'start' => $start_date,
                'end' => $end_date,
            ],
            'filters' => [
                'event_types' => $eventTypesFilter,
            ],
        ],
    ];

    $projectRoot = realpath(__DIR__ . '/..');

    $resolveLocalImage = static function (?string $localPath) use ($projectRoot) {
        if (!$localPath) {
            return [null, false];
        }

        // Normalize path separators
        $normalized = str_replace('\\', '/', $localPath);
        $normalized = ltrim($normalized, '/');
        
        // Try multiple path resolution strategies
        $pathsToTry = [];
        
        // Strategy 0: If path is already absolute and exists, use it directly
        if (($normalized[0] === '/' || (strlen($normalized) > 1 && $normalized[1] === ':')) && file_exists($normalized)) {
            $webPath = str_replace($projectRoot, '', $normalized);
            $webPath = str_replace('\\', '/', $webPath);
            $webPath = '/' . ltrim($webPath, '/');
            return [$webPath, true];
        }
        
        // Strategy 1: Direct path from project root
        $pathsToTry[] = $projectRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $normalized);
        
        // Strategy 2: If path contains "includes/../", resolve it
        if (strpos($normalized, 'includes/../') !== false) {
            $cleaned = str_replace('includes/../', '', $normalized);
            $pathsToTry[] = $projectRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $cleaned);
        }
        
        // Strategy 3: If path starts with "assets/", try it directly
        if (strpos($normalized, 'assets/') === 0) {
            $pathsToTry[] = $projectRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $normalized);
        }
        
        // Strategy 4: Try with absolute path if it looks like one (Windows drive letter)
        if (strlen($normalized) > 1 && $normalized[1] === ':') {
            $pathsToTry[] = $normalized;
        }
        
        // Get base path for server subdirectory
        $basePath = function_exists('getBasePath') ? getBasePath() : '';
        
        // Try each path until we find one that exists
        foreach ($pathsToTry as $fullPath) {
            if (file_exists($fullPath)) {
                // Return the web-accessible path with base path prefix
                $webPath = str_replace($projectRoot, '', $fullPath);
                $webPath = str_replace('\\', '/', $webPath);
                $webPath = '/' . ltrim($webPath, '/');
                // Prepend base path if on server
                if ($basePath && $basePath !== '/') {
                    $webPath = rtrim($basePath, '/') . $webPath;
                }
                return [$webPath, true];
            }
        }

        return [null, false];
    };

    $sanitizeUrl = static function (?string $value) {
        if (!$value) {
            return null;
        }

        $url = trim($value);
        if ($url === '') {
            return null;
        }

        if (preg_match('/src=["\']([^"\']+)["\']/i', $url, $matches)) {
            $url = $matches[1];
        } elseif (preg_match('/<[^>]*>([^<]+)<\/[^>]*>/', $url, $matches)) {
            $url = $matches[1];
        }

        $url = preg_replace('/<[^>]*>/', '', $url);
        $url = preg_replace('/\s+class=["\'][^"\']*["\']/', '', $url);
        $url = preg_replace('/\s+style=["\'][^"\']*["\']/', '', $url);

        if (preg_match('/^([^\s"\'<>]+)/', $url, $matches)) {
            $url = trim($matches[1]);
        }

        $url = preg_replace('/["\'<>].*$/', '', $url);
        $url = trim($url);

        return $url !== '' ? $url : null;
    };

    $categorizeEventType = static function (?string $eventType) {
        if (!$eventType) {
            return 'unknown';
        }

        $type = strtolower($eventType);
        if (strpos($type, 'flare') !== false) {
            return 'flare';
        }
        if (strpos($type, 'cme') !== false) {
            return 'cme';
        }
        if (strpos($type, 'radiation') !== false) {
            return 'radiation';
        }
        if (strpos($type, 'proton') !== false) {
            return 'proton';
        }
        if (strpos($type, 'geomagnetic') !== false || strpos($type, 'storm') !== false) {
            return 'geomagnetic';
        }
        if (strpos($type, 'space_weather') !== false) {
            return 'space_weather';
        }
        return $type;
    };

    // Space weather samples (keep more entries than event limit for charting)
    $spaceWeatherLimit = max($limit, 120);
    $sql = "SELECT * FROM space_weather_conditions 
            WHERE timestamp BETWEEN ? AND ?
            ORDER BY timestamp DESC
            LIMIT ?";
    $stmt = $db->prepare($sql);
    $stmt->execute([$start_date, $end_date, $spaceWeatherLimit]);
    $result['space_weather'] = $stmt->fetchAll(PDO::FETCH_ASSOC);

    // Solar images with preference for cached files
    $imageSql = "SELECT * FROM solar_images WHERE timestamp BETWEEN ? AND ?";
    $imageParams = [$start_date, $end_date];
    
    $imageSql .= " ORDER BY timestamp DESC LIMIT ?";
    $imageParams[] = $limit;

    $stmt = $db->prepare($imageSql);
    $stmt->execute($imageParams);
    $images = $stmt->fetchAll(PDO::FETCH_ASSOC);

    foreach ($images as &$img) {
        $img['image_url'] = $sanitizeUrl($img['image_url'] ?? null);
        [$localUrl, $exists] = $resolveLocalImage($img['local_path'] ?? null);
        $img['local_exists'] = $exists;
        
        // Parse metadata to check for fallback URLs
        $metadata = null;
        $fallbackUrl = null;
        if (!empty($img['metadata'])) {
            try {
                $metadata = is_string($img['metadata']) ? json_decode($img['metadata'], true) : $img['metadata'];
                $fallbackUrl = $metadata['fallback_url'] ?? $metadata['image_url'] ?? $metadata['original_url'] ?? null;
            } catch (Exception $e) {
                // Invalid JSON, ignore
            }
        }
        
        // Priority: 1) Local file if exists, 2) Remote URL from image_url, 3) Fallback URL from metadata, 4) Local path (if exists), 5) null
        if ($exists && $localUrl) {
            // Local file exists - use it
            $img['resolved_image_url'] = $localUrl;
        } elseif ($img['image_url']) {
            $imageUrl = $img['image_url'];
            // Check if it's a remote URL (http/https)
            if (preg_match('#^https?://#i', $imageUrl)) {
                // It's a remote URL - always use it
                $img['resolved_image_url'] = $imageUrl;
            } elseif (preg_match('#^(/|assets/images/solar/)#', $imageUrl)) {
                // It's a local path
                if ($exists) {
                    // File exists - use it
                    $img['resolved_image_url'] = $imageUrl;
                } elseif ($fallbackUrl && preg_match('#^https?://#i', $fallbackUrl)) {
                    // Local file doesn't exist, but we have a remote fallback URL - use it
                    $img['resolved_image_url'] = $fallbackUrl;
                } else {
                    // Local path doesn't exist and no fallback - set to null so frontend can trigger fetch
                    $img['resolved_image_url'] = null;
                }
            } else {
                // Unknown format - use it anyway (might be a relative path or other format)
                $img['resolved_image_url'] = $imageUrl;
            }
        } elseif ($fallbackUrl && preg_match('#^https?://#i', $fallbackUrl)) {
            // No image_url, but we have a remote fallback URL in metadata - use it
            $img['resolved_image_url'] = $fallbackUrl;
        } else {
            // No image_url and no local file and no fallback - set to null
            $img['resolved_image_url'] = null;
        }
    }
    unset($img);
    $result['solar_images'] = $images;

    // Solar events including additional NOAA categories
    // Normalize dates to ensure proper comparison
    // Convert to datetime format if needed
    $normalizeDate = function($dateStr) {
        // If it's just a date (YYYY-MM-DD), add time
        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateStr)) {
            return $dateStr . ' 00:00:00';
        }
        // If it's datetime but missing seconds, add them
        if (preg_match('/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/', $dateStr)) {
            return $dateStr . ':00';
        }
        return $dateStr;
    };
    
    $normalizedStart = $normalizeDate($start_date);
    $normalizedEnd = $normalizeDate($end_date);
    
    // Ensure end_date includes full day (23:59:59) to include all events on that date
    // Always extract just the date part and set to 23:59:59, regardless of time component
    if (preg_match('/^(\d{4}-\d{2}-\d{2})/', $normalizedEnd, $matches)) {
        $normalizedEnd = $matches[1] . ' 23:59:59';
    } else {
        // If no date pattern found, try to extract date from datetime string
        $datePart = substr($normalizedEnd, 0, 10);
        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $datePart)) {
            $normalizedEnd = $datePart . ' 23:59:59';
        }
    }
    
    // Also ensure start is at beginning of day if it's a date-only input
    if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $start_date) || preg_match('/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/', $normalizedStart)) {
        // Start is already normalized, but ensure it's at 00:00:00
        if (strlen($normalizedStart) >= 19) {
            $normalizedStart = substr($normalizedStart, 0, 10) . ' 00:00:00';
        }
    }
    
    // Extract date-only parts for DATE() comparison (more reliable)
    $startDateOnly = substr($normalizedStart, 0, 10); // YYYY-MM-DD
    $endDateOnly = substr($normalizedEnd, 0, 10);     // YYYY-MM-DD
    
    // Use DATE() function for date comparison to avoid timezone/datetime casting issues
    // This is more reliable than CAST(? AS DATETIME) with prepared statements
    $eventSql = "SELECT * FROM solar_events 
                 WHERE COALESCE(peak_time, start_time) IS NOT NULL 
                 AND DATE(COALESCE(peak_time, start_time)) >= ? 
                 AND DATE(COALESCE(peak_time, start_time)) <= ?";
    $eventParams = [$startDateOnly, $endDateOnly];
    
    if ($eventTypesFilter) {
        $placeholders = implode(', ', array_fill(0, count($eventTypesFilter), '?'));
        $eventSql .= " AND event_type IN ($placeholders)";
        $eventParams = array_merge($eventParams, $eventTypesFilter);
    }
    
    $eventSql .= " ORDER BY COALESCE(peak_time, start_time) DESC LIMIT ?";
    $eventParams[] = $limit;
    
    // Debug: Write to file instead of error_log
    $debugFile = __DIR__ . '/../debug_solar_events.txt';
    $debugInfo = "=== Solar Events Query Debug ===\n";
    $debugInfo .= "Time: " . date('Y-m-d H:i:s') . "\n";
    $debugInfo .= "Request Method: " . ($_SERVER['REQUEST_METHOD'] ?? 'CLI') . "\n";
    $debugInfo .= "SQL: " . str_replace(["\r", "\n"], " ", $eventSql) . "\n";
    $debugInfo .= "Normalized dates: Start=$normalizedStart, End=$normalizedEnd\n";
    file_put_contents($debugFile, $debugInfo, FILE_APPEND);
    
    // Execute query using DATE() function which we know works reliably
    $events = [];
    
    try {
        file_put_contents($debugFile, "Executing query with DATE() function...\n", FILE_APPEND);
        file_put_contents($debugFile, "SQL: " . $eventSql . "\n", FILE_APPEND);
        file_put_contents($debugFile, "Date range: $startDateOnly to $endDateOnly\n", FILE_APPEND);
        
        $stmt = $db->prepare($eventSql);
        
        // Bind LIMIT parameter as integer explicitly (PDO sometimes has issues with LIMIT ?)
        // For the date parameters, bind them as strings
        $stmt->bindValue(1, $startDateOnly, PDO::PARAM_STR);
        $stmt->bindValue(2, $endDateOnly, PDO::PARAM_STR);
        $paramIndex = 3;
        if ($eventTypesFilter) {
            foreach ($eventTypesFilter as $type) {
                $stmt->bindValue($paramIndex++, $type, PDO::PARAM_STR);
            }
        }
        $stmt->bindValue($paramIndex, (int)$limit, PDO::PARAM_INT);
        
        $executeResult = $stmt->execute();
        
        if ($executeResult === false) {
            $errorInfo = $stmt->errorInfo();
            file_put_contents($debugFile, "Execute failed: " . json_encode($errorInfo) . "\n", FILE_APPEND);
            $events = [];
        } else {
            $events = $stmt->fetchAll(PDO::FETCH_ASSOC);
            file_put_contents($debugFile, "Query returned " . count($events) . " events\n", FILE_APPEND);
            if (count($events) > 0) {
                file_put_contents($debugFile, "First event: " . ($events[0]['event_type'] ?? 'N/A') . " at " . ($events[0]['peak_time'] ?? $events[0]['start_time'] ?? 'N/A') . "\n", FILE_APPEND);
            } else {
                // Additional debugging when no events found
                file_put_contents($debugFile, "No events found. Testing query without LIMIT...\n", FILE_APPEND);
                file_put_contents($debugFile, "Date parameters: startDateOnly=$startDateOnly, endDateOnly=$endDateOnly\n", FILE_APPEND);
                
                // Check database connection info
                $dbInfoStmt = $db->query("SELECT DATABASE() as db_name, CONNECTION_ID() as conn_id, NOW() as db_now");
                $dbInfo = $dbInfoStmt->fetch(PDO::FETCH_ASSOC);
                file_put_contents($debugFile, "DB Connection: database={$dbInfo['db_name']}, connection_id={$dbInfo['conn_id']}, db_now={$dbInfo['db_now']}\n", FILE_APPEND);
                
                // Test with direct date strings
                $testSql = "SELECT COUNT(*) as cnt FROM solar_events WHERE COALESCE(peak_time, start_time) IS NOT NULL AND DATE(COALESCE(peak_time, start_time)) >= ? AND DATE(COALESCE(peak_time, start_time)) <= ?";
                $testStmt = $db->prepare($testSql);
                $testStmt->execute([$startDateOnly, $endDateOnly]);
                $testResult = $testStmt->fetch(PDO::FETCH_ASSOC);
                file_put_contents($debugFile, "Count without LIMIT: " . ($testResult['cnt'] ?? 0) . "\n", FILE_APPEND);
                
                // Test with literal dates to see if parameter binding is the issue
                $testSql2 = "SELECT COUNT(*) as cnt FROM solar_events WHERE COALESCE(peak_time, start_time) IS NOT NULL AND DATE(COALESCE(peak_time, start_time)) >= '2025-11-29' AND DATE(COALESCE(peak_time, start_time)) <= '2025-12-05'";
                $testStmt2 = $db->query($testSql2);
                $testResult2 = $testStmt2->fetch(PDO::FETCH_ASSOC);
                file_put_contents($debugFile, "Count with literal dates (Nov 29 - Dec 5): " . ($testResult2['cnt'] ?? 0) . "\n", FILE_APPEND);
                
                // Get total count
                $totalStmt = $db->query("SELECT COUNT(*) as total FROM solar_events");
                $total = $totalStmt->fetch(PDO::FETCH_ASSOC)['total'];
                file_put_contents($debugFile, "Total events in table: $total\n", FILE_APPEND);
                
                // Check what dates actually exist
                $testSql3 = "SELECT DATE(COALESCE(peak_time, start_time)) as event_date, COUNT(*) as cnt FROM solar_events WHERE COALESCE(peak_time, start_time) IS NOT NULL GROUP BY DATE(COALESCE(peak_time, start_time)) ORDER BY event_date DESC LIMIT 10";
                $testStmt3 = $db->query($testSql3);
                $testResult3 = $testStmt3->fetchAll(PDO::FETCH_ASSOC);
                file_put_contents($debugFile, "Latest 10 event dates in DB:\n", FILE_APPEND);
                foreach ($testResult3 as $row) {
                    file_put_contents($debugFile, "  Date: {$row['event_date']}, Count: {$row['cnt']}\n", FILE_APPEND);
                }
                
                // Check if events exist with NULL dates
                $nullDateStmt = $db->query("SELECT COUNT(*) as cnt FROM solar_events WHERE peak_time IS NULL AND start_time IS NULL");
                $nullDateCount = $nullDateStmt->fetch(PDO::FETCH_ASSOC)['cnt'];
                file_put_contents($debugFile, "Events with NULL dates: $nullDateCount\n", FILE_APPEND);
            }
        }
    } catch (Exception $e) {
        file_put_contents($debugFile, "Exception in query execution: " . $e->getMessage() . "\n", FILE_APPEND);
        file_put_contents($debugFile, "Exception trace: " . $e->getTraceAsString() . "\n", FILE_APPEND);
        $events = [];
    }
    
    // Always log when no events found to help debug
    if (count($events) === 0) {
        $debugFile = __DIR__ . '/../debug_solar_events.txt';
        $debugInfo = "=== No Events Found Debug ===\n";
        $debugInfo .= "Time: " . date('Y-m-d H:i:s') . "\n";
        $debugInfo .= "Original dates - Start: $start_date, End: $end_date\n";
        $debugInfo .= "Normalized dates - Start: $normalizedStart, End: $normalizedEnd\n";
        
        // Check database connection and basic info
        try {
            $dbInfoStmt = $db->query("SELECT DATABASE() as db_name, NOW() as db_now, COUNT(*) as total_events FROM solar_events");
            $dbInfo = $dbInfoStmt->fetch();
            $debugInfo .= "Database: {$dbInfo['db_name']}, DB NOW(): {$dbInfo['db_now']}, Total events in table: {$dbInfo['total_events']}\n";
        } catch (Exception $e) {
            $debugInfo .= "Error checking database info: " . $e->getMessage() . "\n";
        }
        
        // Test with a very simple query first
        try {
            $simpleStmt = $db->query("SELECT COUNT(*) as cnt FROM solar_events");
            $simpleResult = $simpleStmt->fetch();
            $debugInfo .= "Simple COUNT(*) query: Found {$simpleResult['cnt']} total events\n";
        } catch (Exception $e) {
            $debugInfo .= "Error with simple query: " . $e->getMessage() . "\n";
        }
        
        // Test with exact date strings using BETWEEN
        try {
            $testStmt3 = $db->prepare("SELECT COUNT(*) as cnt FROM solar_events WHERE ((start_time IS NOT NULL AND start_time BETWEEN ? AND ?) OR (peak_time IS NOT NULL AND peak_time BETWEEN ? AND ?))");
            $testStmt3->execute([$normalizedStart, $normalizedEnd, $normalizedStart, $normalizedEnd]);
            $testResult3 = $testStmt3->fetch();
            $debugInfo .= "Direct BETWEEN test: Found {$testResult3['cnt']} events\n";
        } catch (Exception $e) {
            $debugInfo .= "Error with BETWEEN test: " . $e->getMessage() . "\n";
        }
        
        // Test with >= and <= (same as main query)
        try {
            $testStmt4 = $db->prepare("SELECT COUNT(*) as cnt FROM solar_events WHERE ((start_time IS NOT NULL AND start_time >= ? AND start_time <= ?) OR (peak_time IS NOT NULL AND peak_time >= ? AND peak_time <= ?))");
            $testStmt4->execute([$normalizedStart, $normalizedEnd, $normalizedStart, $normalizedEnd]);
            $testResult4 = $testStmt4->fetch();
            $debugInfo .= "Direct >= <= test: Found {$testResult4['cnt']} events\n";
            
            // If this works but main query doesn't, test the main query structure
            if ($testResult4['cnt'] > 0) {
                $debugInfo .= "WARNING: >= <= test found {$testResult4['cnt']} events but main query found 0!\n";
                $debugInfo .= "Testing main query structure without LIMIT...\n";
                $testStmt5 = $db->prepare("SELECT * FROM solar_events WHERE ((start_time IS NOT NULL AND start_time >= ? AND start_time <= ?) OR (peak_time IS NOT NULL AND peak_time >= ? AND peak_time <= ?)) ORDER BY COALESCE(peak_time, start_time) DESC");
                $testStmt5->execute([$normalizedStart, $normalizedEnd, $normalizedStart, $normalizedEnd]);
                $testEvents5 = $testStmt5->fetchAll();
                $debugInfo .= "Main query without LIMIT: Found " . count($testEvents5) . " events\n";
                
                // Test with LIMIT as integer
                $testStmt6 = $db->prepare("SELECT * FROM solar_events WHERE ((start_time IS NOT NULL AND start_time >= ? AND start_time <= ?) OR (peak_time IS NOT NULL AND peak_time >= ? AND peak_time <= ?)) ORDER BY COALESCE(peak_time, start_time) DESC LIMIT " . (int)$limit);
                $testStmt6->execute([$normalizedStart, $normalizedEnd, $normalizedStart, $normalizedEnd]);
                $testEvents6 = $testStmt6->fetchAll();
                $debugInfo .= "Main query with LIMIT as integer: Found " . count($testEvents6) . " events\n";
            }
        } catch (Exception $e) {
            $debugInfo .= "Error with >= <= test: " . $e->getMessage() . "\n";
        }
        
        $debugInfo .= "---\n";
        file_put_contents($debugFile, $debugInfo, FILE_APPEND);
    }

    foreach ($events as &$event) {
        $event['event_category'] = $categorizeEventType($event['event_type'] ?? null);
        $event['start_time'] = $event['start_time'] ?? null;
        $event['peak_time'] = $event['peak_time'] ?? null;
        $event['end_time'] = $event['end_time'] ?? null;
    }
    unset($event);
    
    // Debug: Log before and after assignment
    $debugFile = __DIR__ . '/../debug_solar_events.txt';
    $debugInfo = "Before assignment - events count: " . count($events) . "\n";
    $debugInfo .= "Result solar_events count before: " . (isset($result['solar_events']) ? count($result['solar_events']) : 'N/A') . "\n";
    
    $result['solar_events'] = $events;
    
    $debugInfo .= "After assignment - result solar_events count: " . count($result['solar_events']) . "\n";
    $debugInfo .= "---\n";
    file_put_contents($debugFile, $debugInfo, FILE_APPEND);

    $categoryCounts = [];
    foreach ($events as $event) {
        $category = $event['event_category'] ?? 'unknown';
        $categoryCounts[$category] = ($categoryCounts[$category] ?? 0) + 1;
    }

    $result['metadata']['event_counts'] = $categoryCounts;
    $result['metadata']['space_weather_count'] = count($result['space_weather']);
    $result['metadata']['image_count'] = count($result['solar_images']);
    
    // Add debug info to help troubleshoot
    $result['metadata']['debug'] = [
        'query_dates' => [
            'original_start' => $start_date,
            'original_end' => $end_date,
            'normalized_start' => $normalizedStart,
            'normalized_end' => $normalizedEnd,
        ],
        'events_found' => count($events),
        'sql_query' => $eventSql,
    ];

    echo json_encode([
        'success' => true,
        'data' => $result,
    ]);

} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage(),
    ]);
}


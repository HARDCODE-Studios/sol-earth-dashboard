<?php
/**
 * Fetch Additional Solar Flares and CMEs from Multiple Sources
 * Scrapes NOAA SWPC reports and other sources for comprehensive flare/CME data
 */

require_once __DIR__ . '/../includes/functions.php';

try {
    $config = getConfig();
    $db = getDB();
    
    if (!$db) {
        logMessage("ERROR: Failed to get database connection", 'ERROR');
        exit(1);
    }
    
    logMessage("Starting comprehensive solar flare/CME fetch");
    $inserted = 0;
    $updated = 0;
    $timestamp = getCurrentUTC();
    
    // Ensure swpc_json_data table exists
    $db->exec("
        CREATE TABLE IF NOT EXISTS swpc_json_data (
            id INT PRIMARY KEY AUTO_INCREMENT,
            data_type VARCHAR(100) NOT NULL COMMENT 'Type of data (planetary-k-index, scales, etc.)',
            data_url VARCHAR(500) NOT NULL COMMENT 'Source URL',
            json_data JSON NOT NULL COMMENT 'The JSON data',
            fetched_at DATETIME NOT NULL COMMENT 'When this data was fetched',
            data_date DATE COMMENT 'Date this data represents (extracted from JSON)',
            metadata JSON COMMENT 'Additional metadata',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_data_type (data_type),
            INDEX idx_fetched_at (fetched_at),
            INDEX idx_data_date (data_date),
            UNIQUE KEY idx_unique_type_date (data_type, data_date)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    /**
     * Helper to insert or update a solar event record.
     *
     * @param array $eventData
     */
    $saveSolarEvent = function(array $eventData) use ($db, &$inserted, &$updated) {
        $eventType = $eventData['event_type'] ?? null;
        if (!$eventType) {
            return;
        }

        $startTime = $eventData['start_time'] ?? null;
        $peakTime = $eventData['peak_time'] ?? null;
        $keyTime = $startTime ?? $peakTime ?? null;
        if (!$keyTime) {
            return;
        }

        $selectSql = "SELECT id, start_time, peak_time, end_time, intensity, location, description, source 
                      FROM solar_events 
                      WHERE event_type = ? AND COALESCE(start_time, peak_time) = ? 
                      LIMIT 1";
        $stmt = $db->prepare($selectSql);
        $stmt->execute([$eventType, $keyTime]);
        $existing = $stmt->fetch(PDO::FETCH_ASSOC);

        $fields = [
            'start_time' => $startTime,
            'peak_time' => $peakTime,
            'end_time' => $eventData['end_time'] ?? null,
            'intensity' => $eventData['intensity'] ?? null,
            'location' => $eventData['location'] ?? null,
            'cme_speed_kms' => $eventData['cme_speed_kms'] ?? null,
            'cme_width_deg' => $eventData['cme_width_deg'] ?? null,
            'cme_is_earth_directed' => $eventData['cme_is_earth_directed'] ?? null,
            'earth_impact_probability' => $eventData['earth_impact_probability'] ?? null,
            'description' => $eventData['description'] ?? null,
            'source' => $eventData['source'] ?? null,
        ];

        if ($existing) {
            $setClauses = [];
            $values = [];

            foreach ($fields as $column => $value) {
                if ($value === null || $value === '') {
                    continue;
                }

                $currentValue = $existing[$column] ?? null;
                if ($currentValue === $value) {
                    continue;
                }

                $setClauses[] = "{$column} = ?";
                $values[] = $value;
            }

            if (!empty($setClauses)) {
                $values[] = $existing['id'];
                $updateSql = "UPDATE solar_events SET " . implode(', ', $setClauses) . " WHERE id = ?";
                $updateStmt = $db->prepare($updateSql);
                $updateStmt->execute($values);
                $updated++;
            }
        } else {
            $columns = ['event_type'];
            $placeholders = ['?'];
            $values = [$eventType];

            foreach ($fields as $column => $value) {
                if ($value === null || $value === '') {
                    continue;
                }
                $columns[] = $column;
                $placeholders[] = '?';
                $values[] = $value;
            }

            $insertSql = sprintf(
                "INSERT INTO solar_events (%s) VALUES (%s)",
                implode(', ', $columns),
                implode(', ', $placeholders)
            );
            $insertStmt = $db->prepare($insertSql);
            $insertStmt->execute($values);
            $inserted++;
        }
    };

    /**
     * Save or update a space weather forecast entry.
     *
     * @param array $forecast
     */
    $saveForecast = function(array $forecast) use ($db, &$inserted, &$updated) {
        if (empty($forecast['product_type']) || empty($forecast['issue_time'])) {
            return;
        }

        $selectSql = "SELECT id FROM space_weather_forecasts WHERE product_type = ? AND issue_time = ? LIMIT 1";
        $stmt = $db->prepare($selectSql);
        $stmt->execute([$forecast['product_type'], $forecast['issue_time']]);
        $existing = $stmt->fetch(PDO::FETCH_ASSOC);

        $fields = [
            'valid_from' => $forecast['valid_from'] ?? null,
            'valid_to' => $forecast['valid_to'] ?? null,
            'expected_max_g' => $forecast['expected_max_g'] ?? null,
            'expected_max_s' => $forecast['expected_max_s'] ?? null,
            'expected_max_r' => $forecast['expected_max_r'] ?? null,
            'probability_g1plus' => $forecast['probability_g1plus'] ?? null,
            'probability_g4plus' => $forecast['probability_g4plus'] ?? null,
            'summary' => $forecast['summary'] ?? null,
            'source' => $forecast['source'] ?? null,
            'raw_data' => $forecast['raw_data'] ?? null,
        ];

        if ($existing) {
            $setClauses = [];
            $values = [];
            foreach ($fields as $column => $value) {
                if ($value === null || $value === '') {
                    continue;
                }
                $setClauses[] = "{$column} = ?";
                $values[] = $value;
            }
            if (!empty($setClauses)) {
                $values[] = $existing['id'];
                $sql = "UPDATE space_weather_forecasts SET " . implode(', ', $setClauses) . " WHERE id = ?";
                $updateStmt = $db->prepare($sql);
                $updateStmt->execute($values);
                $updated++;
            }
        } else {
            $columns = ['product_type', 'issue_time'];
            $placeholders = ['?', '?'];
            $values = [$forecast['product_type'], $forecast['issue_time']];

            foreach ($fields as $column => $value) {
                if ($value === null || $value === '') {
                    continue;
                }
                $columns[] = $column;
                $placeholders[] = '?';
                $values[] = $value;
            }

            $insertSql = sprintf(
                "INSERT INTO space_weather_forecasts (%s) VALUES (%s)",
                implode(', ', $columns),
                implode(', ', $placeholders)
            );
            $insertStmt = $db->prepare($insertSql);
            $insertStmt->execute($values);
            $inserted++;
        }
    };

    $normalizeTime = static function($time) {
        if (!$time) {
            return null;
        }
        return toMySQLDateTime($time);
    };

    // 1. Fetch from NOAA SWPC Latest Events
    $noaa_events_url = 'https://www.swpc.noaa.gov/products/latest-events';
    logMessage("Fetching NOAA SWPC latest events: $noaa_events_url");
    $html = httpRequest($noaa_events_url);

    if ($html) {
        if (preg_match_all('/<tr[^>]*>\s*<td[^>]*>([^<]+)<\/td>.*?<td[^>]*>(Flare)<\/td>.*?<td[^>]*>([A-Z]\d+(?:\.\d+)?)<\/td>/is', $html, $matches, PREG_SET_ORDER)) {
            foreach ($matches as $match) {
                $event_time = $normalizeTime(trim($match[1]));
                $intensity = trim($match[3]);

                if ($event_time && $intensity) {
                    $saveSolarEvent([
                        'event_type' => 'solar_flare',
                        'start_time' => $event_time,
                        'peak_time' => $event_time,
                        'intensity' => $intensity,
                        'source' => 'noaa_swpc_latest'
                    ]);
                }
            }
        }
    }

    // Helper function to store JSON data in swpc_json_data table
    $storeJsonData = function($dataType, $url, $jsonData, $dataDate = null) use ($db) {
        if (!$dataDate) {
            $dataDate = date('Y-m-d');
        }
        
        // Ensure dataDate is a valid date string
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $dataDate)) {
            logMessage("  ERROR: Invalid dataDate format: $dataDate", 'ERROR');
            return false;
        }
        
        try {
            // Prepare JSON data
            $jsonString = is_string($jsonData) ? $jsonData : json_encode($jsonData);
            if ($jsonString === false) {
                logMessage("  ERROR: Failed to encode JSON data", 'ERROR');
                return false;
            }
            
            // Check JSON data size (MySQL JSON column has limits)
            if (strlen($jsonString) > 16777215) { // MEDIUMTEXT limit
                logMessage("  ERROR: JSON data too large: " . strlen($jsonString) . " bytes", 'ERROR');
                return false;
            }
            
            $stmt = $db->prepare("
                INSERT INTO swpc_json_data 
                (data_type, data_url, json_data, fetched_at, data_date, metadata)
                VALUES (?, ?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE
                    json_data = VALUES(json_data),
                    fetched_at = VALUES(fetched_at),
                    metadata = VALUES(metadata),
                    updated_at = CURRENT_TIMESTAMP,
                    data_url = VALUES(data_url)
            ");
            
            $metadata = json_encode([
                'description' => "SWPC JSON data - $dataType",
                'fetched_by' => 'fetch_comprehensive_flares.php',
                'data_rows' => is_array($jsonData) ? count($jsonData) : 0,
                'json_size_bytes' => strlen($jsonString)
            ]);
            
            logMessage("  Attempting INSERT: dataType=$dataType, dataDate=$dataDate, jsonSize=" . strlen($jsonString) . " bytes");
            
            $executeResult = $stmt->execute([
                $dataType,
                $url,
                $jsonString,
                getCurrentUTC(),
                $dataDate,
                $metadata
            ]);
            
            if ($executeResult === false) {
                $errorInfo = $stmt->errorInfo();
                logMessage("  ERROR: Execute failed: " . json_encode($errorInfo), 'ERROR');
                logMessage("  SQL State: " . ($errorInfo[0] ?? 'N/A') . ", Error Code: " . ($errorInfo[1] ?? 'N/A') . ", Error Message: " . ($errorInfo[2] ?? 'N/A'), 'ERROR');
                return false;
            }
            
            $affectedRows = $stmt->rowCount();
            $lastInsertId = $db->lastInsertId();
            logMessage("  INSERT result: affected rows=$affectedRows, lastInsertId=$lastInsertId");
            
            // Verify the record was actually stored
            $verifyStmt = $db->prepare('SELECT id, data_type, data_date, fetched_at FROM swpc_json_data WHERE data_type = ? AND data_date = ?');
            $verifyStmt->execute([$dataType, $dataDate]);
            $verify = $verifyStmt->fetch(PDO::FETCH_ASSOC);
            if ($verify) {
                logMessage("  ✓ VERIFIED: Record ID {$verify['id']} exists - data_type={$verify['data_type']}, data_date={$verify['data_date']}, fetched_at={$verify['fetched_at']}");
                return true;
            } else {
                logMessage("  ✗ ERROR: Record verification failed - record not found after insert! dataType=$dataType, dataDate=$dataDate", 'ERROR');
                
                // Check if record exists with NULL data_date
                $nullCheckStmt = $db->prepare('SELECT id, data_type, data_date FROM swpc_json_data WHERE data_type = ? AND data_date IS NULL');
                $nullCheckStmt->execute([$dataType]);
                $nullCheck = $nullCheckStmt->fetch(PDO::FETCH_ASSOC);
                if ($nullCheck) {
                    logMessage("  Found record with NULL data_date: ID={$nullCheck['id']}, data_type={$nullCheck['data_type']}", 'WARNING');
                }
                
                return false;
            }
        } catch (Exception $e) {
            logMessage("  Error storing JSON data: " . $e->getMessage(), 'ERROR');
            logMessage("  Error details: dataType=$dataType, dataDate=$dataDate, url=" . substr($url, 0, 100), 'ERROR');
            return false;
        }
    };

    // 2. Fetch from NOAA SWPC - use edited_events.json (official reports) and flux data
    $flare_report_urls = [
        // Primary: Edited events (official NOAA event reports)
        'https://services.swpc.noaa.gov/json/edited_events.json',
        // Secondary: X-ray flux data (parse to detect flares)
        'https://services.swpc.noaa.gov/json/goes/primary/xrays-7-day.json',
        'https://services.swpc.noaa.gov/json/goes/primary/xrays-1-day.json',
        'https://services.swpc.noaa.gov/json/goes/secondary/xrays-7-day.json',
        // Old flare report endpoints (fallback - likely 404)
        'https://services.swpc.noaa.gov/json/goes/goes-xrs-report_30d.json',
        'https://services.swpc.noaa.gov/json/goes/goes-xrs-report_7d.json',
        'https://services.swpc.noaa.gov/json/goes/goes-xrs-report_1d.json',
        'https://services.swpc.noaa.gov/json/goes/goes-xrs-report.json',
    ];

    foreach ($flare_report_urls as $url) {
        logMessage("Fetching flare data from: $url");
        $response = httpRequest($url);
        if ($response) {
            $data = parseJSON($response);
            
            // Store raw JSON in swpc_json_data before parsing
            $dataType = 'edited-events';
            if (strpos($url, 'xrays') !== false) {
                $dataType = 'xrays-flux';
            } elseif (strpos($url, 'xrs-report') !== false || strpos($url, 'goes-xrs') !== false) {
                $dataType = 'xrs-report';
            }
            logMessage("  Attempting to store JSON data: type=$dataType, url=" . substr($url, 0, 80));
            $storeResult = $storeJsonData($dataType, $url, $response, date('Y-m-d'));
            if (!$storeResult) {
                logMessage("  WARNING: Failed to store JSON data for $dataType", 'WARNING');
            }
            
            if ($data && is_array($data) && count($data) > 0) {
                $firstItem = $data[0] ?? null;
                
                // Check for edited_events.json format (official NOAA event reports)
                if ($firstItem && (isset($firstItem['event_type']) || isset($firstItem['eventType']))) {
                    logMessage("Processing edited_events.json format from: $url");
                    foreach ($data as $event) {
                        $eventType = strtolower($event['event_type'] ?? $event['eventType'] ?? '');
                        // Look for flare events
                        if (stripos($eventType, 'flare') !== false || 
                            (isset($event['class']) || isset($event['classType']))) {
                            $start_time = $normalizeTime($event['begin_time'] ?? $event['beginTime'] ?? $event['start_time'] ?? $event['startTime'] ?? null);
                            $peak_time = $normalizeTime($event['peak_time'] ?? $event['peakTime'] ?? $event['max_time'] ?? $event['maxTime'] ?? $start_time);
                            $intensity = $event['class'] ?? $event['classType'] ?? $event['intensity'] ?? null;
                            $location = isset($event['active_region']) ? 'AR ' . $event['active_region'] : 
                                       (isset($event['activeRegionNum']) ? 'AR ' . $event['activeRegionNum'] : null);

                            if ($start_time && $peak_time) {
                                $saveSolarEvent([
                                    'event_type' => 'solar_flare',
                                    'start_time' => $start_time,
                                    'peak_time' => $peak_time,
                                    'end_time' => $normalizeTime($event['end_time'] ?? $event['endTime'] ?? null),
                                    'intensity' => $intensity,
                                    'location' => $location,
                                    'description' => json_encode($event),
                                    'source' => 'noaa_edited_events'
                                ]);
                            }
                        }
                    }
                    break; // Stop after first successful fetch
                }
                // Check if this is flux data
                elseif ($firstItem && (isset($firstItem['flux']) || isset($firstItem['xrsa']) || isset($firstItem['xrsb']) || isset($firstItem['xrs_b']) || isset($firstItem['xrs_long']))) {
                    // Flux data - skip for now (would need parsing logic)
                    logMessage("Skipping flux data from $url (flare detection from flux not implemented in comprehensive script)");
                    continue;
                }
                // Check for standard flare report format
                elseif ($firstItem && (isset($firstItem['begin_time']) || isset($firstItem['start_time']) || isset($firstItem['beginTime']))) {
                    // Flare report data
                    logMessage("Processing standard flare report format from: $url");
                    foreach ($data as $flare) {
                        if (!isset($flare['begin_time']) && !isset($flare['beginTime'])) {
                            continue;
                        }

                        $start_time = $normalizeTime($flare['begin_time'] ?? $flare['beginTime'] ?? null);
                        $peak_time = $normalizeTime($flare['max_time'] ?? $flare['maxTime'] ?? $flare['peak_time'] ?? $flare['peakTime'] ?? $start_time);
                        $intensity = $flare['class'] ?? $flare['classType'] ?? $flare['intensity'] ?? null;
                        $location = isset($flare['active_region']) ? 'AR ' . $flare['active_region'] : 
                                   (isset($flare['activeRegionNum']) ? 'AR ' . $flare['activeRegionNum'] : null);

                        if ($start_time && $peak_time) {
                            $saveSolarEvent([
                                'event_type' => 'solar_flare',
                                'start_time' => $start_time,
                                'peak_time' => $peak_time,
                                'intensity' => $intensity,
                                'location' => $location,
                                'source' => 'noaa_goes'
                            ]);
                        }
                    }
                    break; // Stop after first successful fetch
                }
            }
        }
    }

    // 3. Fetch historical flares (last 30 days) from GOES - try new API structure first
    $historical_urls = [
        // New API structure
        'https://services.swpc.noaa.gov/json/goes/primary/xrs-report-30d.json',
        'https://services.swpc.noaa.gov/json/goes/primary/xrs-report-7d.json',
        'https://services.swpc.noaa.gov/json/goes/primary/xrs-report.json',
        'https://services.swpc.noaa.gov/json/goes/secondary/xrs-report-7d.json',
        'https://services.swpc.noaa.gov/json/goes/secondary/xrs-report.json',
        // Old endpoints (fallback)
        'https://services.swpc.noaa.gov/json/goes/goes-xrs-report_30d.json',
        'https://services.swpc.noaa.gov/json/goes/goes-xrs-report_7d.json',
        'https://services.swpc.noaa.gov/json/goes/goes-xrs-report_1d.json',
    ];
    
    foreach ($historical_urls as $historical_url) {
        logMessage("Fetching historical flares from: $historical_url");
        $response = httpRequest($historical_url);
        if ($response) {
            $data = parseJSON($response);
            if ($data && is_array($data) && count($data) > 0) {
                logMessage("Found " . count($data) . " flares from $historical_url");
                foreach ($data as $flare) {
                    if (!isset($flare['begin_time']) || !isset($flare['max_time'])) {
                        continue;
                    }

                    $start_time = $normalizeTime($flare['begin_time']);
                    $peak_time = $normalizeTime($flare['max_time']);
                    $intensity = $flare['class'] ?? $flare['intensity'] ?? null;
                    $location = isset($flare['active_region']) ? 'AR ' . $flare['active_region'] : null;

                    if ($start_time && $peak_time && $intensity) {
                        $saveSolarEvent([
                            'event_type' => 'solar_flare',
                            'start_time' => $start_time,
                            'peak_time' => $peak_time,
                            'intensity' => $intensity,
                            'location' => $location,
                            'source' => 'noaa_goes_historical'
                        ]);
                    }
                }
                break; // Stop after first successful fetch
            }
        }
    }

    // 4. Fetch CME analysis data for speed and Earth impact estimates
    // Try multiple CME endpoints - new and old structure
    $cme_urls = [
        'https://services.swpc.noaa.gov/json/cme_analysis.json',
        'https://services.swpc.noaa.gov/json/cme-list.json',
        'https://services.swpc.noaa.gov/json/goes/cme-analysis.json',
        'https://services.swpc.noaa.gov/json/goes/primary/cme-analysis.json',
    ];
    
    foreach ($cme_urls as $cme_analysis_url) {
        logMessage("Fetching CME analysis from: $cme_analysis_url");
        $cmeAnalysisResponse = httpRequest($cme_analysis_url);
    if ($cmeAnalysisResponse) {
        // Store raw JSON in swpc_json_data before parsing
        $storeJsonData('cme-analysis', $cme_analysis_url, $cmeAnalysisResponse, date('Y-m-d'));
        
        $analysisData = parseJSON($cmeAnalysisResponse);
        if (is_array($analysisData)) {
            foreach ($analysisData as $cme) {
                if (!is_array($cme)) {
                    continue;
                }

                $analysisTime = $normalizeTime($cme['time'] ?? $cme['start_time'] ?? $cme['analysisTime'] ?? null);
                if (!$analysisTime) {
                    continue;
                }

                $speed = isset($cme['speed']) && is_numeric($cme['speed']) ? (float)$cme['speed'] : null;
                $width = isset($cme['halfAngle']) && is_numeric($cme['halfAngle']) ? (float)$cme['halfAngle'] * 2 : null;
                if ($width === null && isset($cme['angularWidth']) && is_numeric($cme['angularWidth'])) {
                    $width = (float)$cme['angularWidth'];
                }
                $earthDirected = null;
                if (isset($cme['isEarthDirected'])) {
                    $earthDirected = (int)filter_var($cme['isEarthDirected'], FILTER_VALIDATE_BOOLEAN);
                } elseif (isset($cme['is earth directed'])) {
                    $earthDirected = (int)filter_var($cme['is earth directed'], FILTER_VALIDATE_BOOLEAN);
                }

                $descriptionParts = [];
                foreach (['note', 'remarks', 'cmeAnalyst', 'speed', 'halfAngle', 'longitude', 'latitude'] as $key) {
                    if (isset($cme[$key]) && $cme[$key] !== '') {
                        $descriptionParts[] = "{$key}: {$cme[$key]}";
                    }
                }
                $description = !empty($descriptionParts) ? implode(' | ', $descriptionParts) : json_encode($cme);

                $saveSolarEvent([
                    'event_type' => 'cme',
                    'start_time' => $analysisTime,
                    'peak_time' => $analysisTime,
                    'intensity' => $cme['speedClass'] ?? $cme['type'] ?? null,
                    'location' => isset($cme['sourceLocation']) ? $cme['sourceLocation'] : ($cme['activeRegionNum'] ?? null),
                    'cme_speed_kms' => $speed,
                    'cme_width_deg' => $width,
                    'cme_is_earth_directed' => $earthDirected,
                    'earth_impact_probability' => isset($cme['earthImpactProb']) && is_numeric($cme['earthImpactProb']) ? (float)$cme['earthImpactProb'] : null,
                    'description' => $description,
                    'source' => 'noaa_cme_analysis'
                ]);
            }
        }
        if ($cmeAnalysisResponse && $analysisData && is_array($analysisData) && count($analysisData) > 0) {
            break; // Stop after first successful fetch
        }
    }

    // 5. Fetch NOAA notifications for additional event types (CMEs, radiation storms, proton events)
    // NOTE: notifications.json often returns 404, so we try multiple endpoints and skip gracefully
    $notifications_urls = [
        'https://services.swpc.noaa.gov/json/notifications.json',
        'https://services.swpc.noaa.gov/json/goes/notifications.json',
        'https://www.swpc.noaa.gov/products/notifications',
    ];
    
    $notifications_data = null;
    foreach ($notifications_urls as $notifications_url) {
        logMessage("Fetching NOAA notifications from: $notifications_url");
        $notifications_response = httpRequest($notifications_url);
        
        if ($notifications_response) {
            // Store raw JSON in swpc_json_data before parsing (if JSON format)
            if (strpos($notifications_url, '.json') !== false) {
                $storeJsonData('notifications', $notifications_url, $notifications_response, date('Y-m-d'));
            }
            
            $notifications_data = parseJSON($notifications_response);
            if ($notifications_data && is_array($notifications_data)) {
                logMessage("Successfully fetched notifications from: $notifications_url");
                break;
            }
        } else {
            // Try to get HTTP code
            $ch = curl_init($notifications_url);
            curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
            curl_setopt($ch, CURLOPT_NOBODY, true);
            curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
            curl_exec($ch);
            $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);
            
            if ($httpCode == 404) {
                logMessage("NOAA notifications endpoint returned 404: $notifications_url (skipping)", 'WARNING');
            } else {
                logMessage("Failed to fetch NOAA notifications (HTTP $httpCode): $notifications_url", 'WARNING');
            }
        }
    }
    
    if ($notifications_data && is_array($notifications_data)) {
        foreach ($notifications_data as $notification) {
                if (!is_array($notification)) {
                    continue;
                }

                $eventTypeRaw = $notification['eventType'] ?? $notification['event_type'] ?? null;
                if (!$eventTypeRaw) {
                    continue;
                }

                if (!preg_match('/(coronal|cme|radiation|proton|geomagnetic|storm)/i', $eventTypeRaw)) {
                    continue;
                }

                $start = $normalizeTime($notification['beginTime'] ?? $notification['eventBeginTime'] ?? $notification['event_begin_time'] ?? $notification['eventTime'] ?? $notification['issueTime'] ?? null);
                $peak = $normalizeTime($notification['peakTime'] ?? $notification['eventPeakTime'] ?? $notification['event_peak_time'] ?? null);
                $end = $normalizeTime($notification['endTime'] ?? $notification['eventEndTime'] ?? $notification['event_end_time'] ?? null);

                if (!$start && !$peak) {
                    // Attempt to use issue time as fallback
                    $start = $normalizeTime($notification['issueTime'] ?? $notification['issue_datetime'] ?? null);
                }

                $location = $notification['region'] ?? $notification['activeRegion'] ?? $notification['location'] ?? null;
                if ($location && preg_match('/^\d{4}$/', $location)) {
                    $location = 'AR ' . $location;
                }

                $intensity = $notification['eventScale'] ?? $notification['scale'] ?? $notification['eventLevel'] ?? $notification['severity'] ?? null;
                $messageParts = [];
                foreach (['messageID', 'message', 'msgIdent', 'productID'] as $key) {
                    if (!empty($notification[$key]) && !in_array($notification[$key], $messageParts, true)) {
                        $messageParts[] = $notification[$key];
                    }
                }
                $description = !empty($messageParts) ? implode(' | ', $messageParts) : null;

                $normalizedType = 'space_weather_event';
                if (preg_match('/coronal|cme/i', $eventTypeRaw)) {
                    $normalizedType = 'cme';
                } elseif (preg_match('/radiation/i', $eventTypeRaw)) {
                    $normalizedType = 'radiation_storm';
                } elseif (preg_match('/proton/i', $eventTypeRaw)) {
                    $normalizedType = 'proton_event';
                } elseif (preg_match('/geomagnetic|storm/i', $eventTypeRaw)) {
                    $normalizedType = 'geomagnetic_storm';
                }

                $saveSolarEvent([
                    'event_type' => $normalizedType,
                    'start_time' => $start,
                    'peak_time' => $peak,
                    'end_time' => $end,
                    'intensity' => $intensity,
                    'location' => $location,
                    'description' => $description,
                    'source' => 'noaa_notifications'
                ]);

                // Store geomagnetic outlook/forecast details when available
                if (preg_match('/geomagnetic|storm watch|storm warning/i', $eventTypeRaw)) {
                    $issueTime = $normalizeTime($notification['issueTime'] ?? $notification['issue_datetime'] ?? null);
                    $forecastSummary = $notification['message'] ?? $description;

                    $expectedG = null;
                    if ($forecastSummary && preg_match_all('/G([0-5])/i', $forecastSummary, $gMatches)) {
                        $expectedG = 'G' . max($gMatches[1]);
                    }

                    $expectedS = null;
                    if ($forecastSummary && preg_match_all('/S([0-5])/i', $forecastSummary, $sMatches)) {
                        $expectedS = 'S' . max($sMatches[1]);
                    }

                    $expectedR = null;
                    if ($forecastSummary && preg_match_all('/R([0-5])/i', $forecastSummary, $rMatches)) {
                        $expectedR = 'R' . max($rMatches[1]);
                    }

                    $forecast = [
                        'product_type' => $eventTypeRaw,
                        'issue_time' => $issueTime ?? $start ?? $peak ?? $end ?? getCurrentUTC(),
                        'valid_from' => $start,
                        'valid_to' => $end,
                        'expected_max_g' => $expectedG,
                        'expected_max_s' => $expectedS,
                        'expected_max_r' => $expectedR,
                        'probability_g1plus' => isset($notification['probabilityG1']) && is_numeric($notification['probabilityG1']) ? (float)$notification['probabilityG1'] : null,
                        'probability_g4plus' => isset($notification['probabilityG4']) && is_numeric($notification['probabilityG4']) ? (float)$notification['probabilityG4'] : null,
                        'summary' => $forecastSummary,
                        'source' => 'noaa_notifications',
                        'raw_data' => json_encode($notification)
                    ];

                    $saveForecast($forecast);
                }
            }
            logMessage("Processed " . count($notifications_data) . " notifications");
        }
    }
    
    if (!$notifications_data || !is_array($notifications_data)) {
        logMessage("Failed to fetch NOAA notifications from all endpoints (endpoints may be unavailable)", 'WARNING');
    }

    logMessage("Comprehensive solar flare/CME fetch complete: $inserted inserted, $updated updated");

} catch (Exception $e) {
    logMessage("Error fetching comprehensive solar flare/CME data: " . $e->getMessage(), 'ERROR');
    exit(1);
}


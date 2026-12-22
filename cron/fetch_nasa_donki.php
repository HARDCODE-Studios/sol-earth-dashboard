<?php
/**
 * Fetch Solar Flares and CMEs from NASA DONKI API
 * Real-time space weather events from NASA
 */

require_once __DIR__ . '/../includes/functions.php';

try {
    $config = getConfig();
    $db = getDB();
    
    if (!$db) {
        logMessage("ERROR: Failed to get database connection", 'ERROR');
        exit(1);
    }
    
    logMessage("Starting NASA DONKI fetch (flares + CMEs)");
    $apiKey = $config['nasa_api_key'] ?? 'DEMO_KEY';
    $baseUrl = $config['nasa_donki_base'] ?? 'https://api.nasa.gov/DONKI';
    
    if ($apiKey === 'DEMO_KEY' || empty($apiKey)) {
        logMessage("WARNING: Using DEMO_KEY - get free API key from https://api.nasa.gov/", 'WARNING');
    }
    
    $inserted = 0;
    $updated = 0;
    
    // Get last entry date for each event type this script handles (will be populated later)
    $eventTypeLastDates = [];
    
    /**
     * Helper to save solar event
     * Now filters by last entry date for the specific event type
     */
    $saveEvent = function(array $event) use ($db, &$inserted, &$updated, &$eventTypeLastDates) {
        $eventType = $event['event_type'] ?? null;
        $startTime = $event['start_time'] ?? null;
        $peakTime = $event['peak_time'] ?? null;
        
        if (!$eventType || (!$startTime && !$peakTime)) {
            return;
        }
        
        $keyTime = $startTime ?? $peakTime;
        
        // Check if this event is after the last entry date for this event type
        // This ensures we only process new events
        if (isset($eventTypeLastDates[$eventType])) {
            $lastDateForType = $eventTypeLastDates[$eventType];
            if ($keyTime <= $lastDateForType) {
                // Event is not newer than last entry for this type, skip it
                // (deduplication will handle exact matches)
                return;
            }
        }
        
        // Check if exists - match by event_type and exact time
        // Use strict matching: only match if same date AND within 1 hour
        // This prevents matching events from different dates
        $keyDate = substr($keyTime, 0, 10);
        $stmt = $db->prepare("
            SELECT id, COALESCE(peak_time, start_time) as existing_time 
            FROM solar_events 
            WHERE event_type = ? 
            AND source = 'nasa_donki'
            AND DATE(COALESCE(peak_time, start_time)) = ?
            AND ABS(TIMESTAMPDIFF(MINUTE, COALESCE(peak_time, start_time), ?)) <= 60
            ORDER BY ABS(TIMESTAMPDIFF(MINUTE, COALESCE(peak_time, start_time), ?))
            LIMIT 1
        ");
        $stmt->execute([$eventType, $keyDate, $keyTime, $keyTime]);
        $existing = $stmt->fetch(PDO::FETCH_ASSOC);
        
        // Debug logging for Nov 29 - Dec 5 range
        if ($keyDate >= '2025-11-29' && $keyDate <= '2025-12-05') {
            if ($existing) {
                logMessage("Matched existing event ID {$existing['id']} for $eventType at $keyTime (existing: {$existing['existing_time']})", 'INFO');
            } else {
                logMessage("No existing match found for $eventType at $keyTime - will INSERT", 'INFO');
            }
        }
        
        $fields = [
            'start_time' => $startTime,
            'peak_time' => $peakTime,
            'end_time' => $event['end_time'] ?? null,
            'intensity' => $event['intensity'] ?? null,
            'location' => $event['location'] ?? null,
            'cme_speed_kms' => $event['cme_speed_kms'] ?? null,
            'cme_width_deg' => $event['cme_width_deg'] ?? null,
            'cme_is_earth_directed' => $event['cme_is_earth_directed'] ?? null,
            'earth_impact_probability' => $event['earth_impact_probability'] ?? null,
            'description' => $event['description'] ?? null,
            'source' => 'nasa_donki'
        ];
        
        if ($existing) {
            // Update existing - ALWAYS update time fields to ensure dates are current
            $setClauses = [];
            $values = [];
            
            // CRITICAL: Always update time fields first to ensure dates are current
            if ($startTime) {
                $setClauses[] = "start_time = ?";
                $values[] = $startTime;
            }
            if ($peakTime) {
                $setClauses[] = "peak_time = ?";
                $values[] = $peakTime;
            }
            if (isset($event['end_time']) && $event['end_time']) {
                $setClauses[] = "end_time = ?";
                $values[] = $event['end_time'];
            }
            
            // Then add other fields
            foreach ($fields as $col => $val) {
                // Skip time fields (already added above)
                if (!in_array($col, ['start_time', 'peak_time', 'end_time']) && $val !== null && $val !== '') {
                    $setClauses[] = "{$col} = ?";
                    $values[] = $val;
                }
            }
            
            if (!empty($setClauses)) {
                $values[] = $existing['id'];
                $sql = "UPDATE solar_events SET " . implode(', ', $setClauses) . " WHERE id = ?";
                $stmt = $db->prepare($sql);
                $stmt->execute($values);
                $updated++;
                
                // Debug: Log if updating an event that's outside the target date range
                $keyDate = substr($keyTime, 0, 10);
                $existingDate = substr($existing['existing_time'], 0, 10);
                if ($keyDate >= '2025-11-29' && $keyDate <= '2025-12-05' && $existingDate < '2025-11-29') {
                    logMessage("WARNING: Updating event ID {$existing['id']} from date $existingDate to $keyDate - this may be wrong!", 'WARNING');
                }
            }
        } else {
            // Insert new
            $columns = ['event_type'];
            $placeholders = ['?'];
            $values = [$eventType];
            
            foreach ($fields as $col => $val) {
                if ($val !== null && $val !== '') {
                    $columns[] = $col;
                    $placeholders[] = '?';
                    $values[] = $val;
                }
            }
            
            $sql = sprintf(
                "INSERT INTO solar_events (%s) VALUES (%s)",
                implode(', ', $columns),
                implode(', ', $placeholders)
            );
            $stmt = $db->prepare($sql);
            $executeResult = $stmt->execute($values);
            
            if ($executeResult === false) {
                $errorInfo = $stmt->errorInfo();
                logMessage("ERROR: INSERT failed for $eventType at $keyTime: " . json_encode($errorInfo), 'ERROR');
            } else {
                $inserted++;
                $newId = $db->lastInsertId();
                
                // Verify the insert worked
                if ($keyDate >= '2025-11-29' && $keyDate <= '2025-12-05') {
                    $verifyStmt = $db->prepare('SELECT id, start_time, peak_time FROM solar_events WHERE id = ?');
                    $verifyStmt->execute([$newId]);
                    $verify = $verifyStmt->fetch(PDO::FETCH_ASSOC);
                    if ($verify) {
                        logMessage("✓ INSERT verified: ID $newId for $eventType at $keyTime (start={$verify['start_time']}, peak={$verify['peak_time']})", 'INFO');
                    } else {
                        logMessage("✗ ERROR: INSERT verification failed - record not found after insert! ID=$newId", 'ERROR');
                    }
                }
            }
        }
    };
    
    // 1. Fetch Solar Flares (FLR) - use date range from command line or default to last 30 days
    // Accept startDate, endDate, and eventTypes from command line arguments
    $startDate = null;
    $endDate = date('Y-m-d'); // Default to today
    $requestedEventTypes = [];
    
    // Check command line arguments
    if (php_sapi_name() === 'cli' && isset($argv)) {
        foreach ($argv as $arg) {
            if (strpos($arg, 'startDate=') === 0) {
                $startDate = substr($arg, 10);
            } elseif (strpos($arg, 'endDate=') === 0) {
                $endDate = substr($arg, 8);
            } elseif (strpos($arg, 'eventTypes=') === 0) {
                $eventTypesStr = substr($arg, 11);
                $requestedEventTypes = explode(',', $eventTypesStr);
            }
        }
    }
    
    // Get last entry date for each event type this script handles (populate the array)
    $scriptEventTypes = ['solar_flare', 'flare', 'FLR', 'cme', 'CME', 'geomagnetic_storm', 'GST'];
    
    foreach ($scriptEventTypes as $eventType) {
        try {
            $stmt = $db->prepare("SELECT MAX(COALESCE(peak_time, start_time)) as last_date FROM solar_events WHERE event_type = ? AND COALESCE(peak_time, start_time) IS NOT NULL");
            $stmt->execute([$eventType]);
            $result = $stmt->fetch(PDO::FETCH_ASSOC);
            if ($result && $result['last_date']) {
                $eventTypeLastDates[$eventType] = $result['last_date'];
            }
        } catch (Exception $e) {
            // Ignore errors
        }
    }
    
    // If no start date provided, use the earliest last date from event types, or default to 30 days ago
    if (!$startDate) {
        $earliestDate = null;
        foreach ($eventTypeLastDates as $lastDate) {
            $dateObj = new DateTime($lastDate);
            if ($earliestDate === null || $dateObj < $earliestDate) {
                $earliestDate = $dateObj;
            }
        }
        
        if ($earliestDate) {
            $startDate = $earliestDate->format('Y-m-d');
        } else {
            // Default to last 30 days, but ensure we cover Nov 29
            $minStartDate = '2025-11-29';
            $calculatedStart = date('Y-m-d', strtotime('-30 days'));
            $startDate = $calculatedStart < $minStartDate ? $minStartDate : $calculatedStart;
        }
    }
    
    logMessage("Event type last dates: " . json_encode($eventTypeLastDates));
    logMessage("Using date range: $startDate to $endDate");
    
    logMessage("Fetching flares/CMEs/GST from $startDate to $endDate (ensuring Nov 29 coverage)");
    
    $flrUrl = sprintf('%s/FLR?startDate=%s&endDate=%s&api_key=%s', 
        $baseUrl, $startDate, $endDate, urlencode($apiKey));
    
    logMessage("Fetching flares from: $flrUrl");
    $response = httpRequest($flrUrl);
    
    if ($response) {
        $data = parseJSON($response);
        if ($data && is_array($data)) {
            logMessage("NASA DONKI returned " . count($data) . " flares for date range $startDate to $endDate");
            if (count($data) > 0) {
                // Log first and last flare dates
                $firstFlare = $data[0];
                $lastFlare = $data[count($data) - 1];
                logMessage("First flare beginTime: " . ($firstFlare['beginTime'] ?? 'N/A') . ", peakTime: " . ($firstFlare['peakTime'] ?? 'N/A'));
                logMessage("Last flare beginTime: " . ($lastFlare['beginTime'] ?? 'N/A') . ", peakTime: " . ($lastFlare['peakTime'] ?? 'N/A'));
            }
            foreach ($data as $flare) {
                if (!isset($flare['beginTime'], $flare['peakTime'])) {
                    continue;
                }
                
                $startTime = toMySQLDateTime($flare['beginTime']);
                $peakTime = toMySQLDateTime($flare['peakTime']);
                
                // Debug: Log if dates are outside expected range
                if ($startTime && $peakTime) {
                    $startDate = substr($startTime, 0, 10);
                    $peakDate = substr($peakTime, 0, 10);
                    if ($startDate < '2025-11-29' || $peakDate < '2025-11-29') {
                        logMessage("WARNING: Flare date outside range - beginTime: {$flare['beginTime']} -> $startTime, peakTime: {$flare['peakTime']} -> $peakTime", 'WARNING');
                    }
                }
                $endTime = isset($flare['endTime']) ? toMySQLDateTime($flare['endTime']) : null;
                
                $intensity = $flare['classType'] ?? null;
                $location = isset($flare['activeRegionNum']) ? 'AR ' . $flare['activeRegionNum'] : null;
                
                $description = [];
                if (isset($flare['sourceLocation'])) $description[] = "Source: " . $flare['sourceLocation'];
                if (isset($flare['linkedEvents']) && is_array($flare['linkedEvents'])) {
                    $description[] = "Linked Events: " . count($flare['linkedEvents']);
                }
                $description = !empty($description) ? implode(' | ', $description) : json_encode($flare);
                
                $saveEvent([
                    'event_type' => 'solar_flare',
                    'start_time' => $startTime,
                    'peak_time' => $peakTime,
                    'end_time' => $endTime,
                    'intensity' => $intensity,
                    'location' => $location,
                    'description' => $description
                ]);
            }
            logMessage("Processed " . count($data) . " flare events from DONKI");
        } else {
            logMessage("DONKI FLR returned no data or invalid format", 'WARNING');
        }
    } else {
        logMessage("Failed to fetch flares from DONKI", 'WARNING');
    }
    
    // 2. Fetch CMEs - last 30 days for better coverage
    $cmeUrl = sprintf('%s/CME?startDate=%s&endDate=%s&api_key=%s',
        $baseUrl, $startDate, $endDate, urlencode($apiKey));
    
    logMessage("Fetching CMEs from: $cmeUrl");
    $response = httpRequest($cmeUrl);
    
    if ($response) {
        $data = parseJSON($response);
        if ($data && is_array($data)) {
            foreach ($data as $cme) {
                if (!isset($cme['startTime'])) {
                    continue;
                }
                
                $startTime = toMySQLDateTime($cme['startTime']);
                $peakTime = $startTime; // CMEs typically use start time as peak
                
                // Extract speed from various possible locations
                $speed = null;
                if (isset($cme['speed']) && is_numeric($cme['speed'])) {
                    $speed = (float)$cme['speed'];
                } elseif (isset($cme['cmeAnalyses']) && is_array($cme['cmeAnalyses'])) {
                    foreach ($cme['cmeAnalyses'] as $analysis) {
                        if (isset($analysis['speed']) && is_numeric($analysis['speed'])) {
                            $speed = (float)$analysis['speed'];
                            break;
                        }
                    }
                }
                
                // Extract angular width
                $width = null;
                if (isset($cme['halfAngle']) && is_numeric($cme['halfAngle'])) {
                    $width = (float)$cme['halfAngle'] * 2; // Convert half-angle to full width
                } elseif (isset($cme['angularWidth']) && is_numeric($cme['angularWidth'])) {
                    $width = (float)$cme['angularWidth'];
                } elseif (isset($cme['cmeAnalyses']) && is_array($cme['cmeAnalyses'])) {
                    foreach ($cme['cmeAnalyses'] as $analysis) {
                        if (isset($analysis['halfAngle']) && is_numeric($analysis['halfAngle'])) {
                            $width = (float)$analysis['halfAngle'] * 2;
                            break;
                        } elseif (isset($analysis['angularWidth']) && is_numeric($analysis['angularWidth'])) {
                            $width = (float)$analysis['angularWidth'];
                            break;
                        }
                    }
                }
                
                // Earth directed flag
                $earthDirected = null;
                if (isset($cme['cmeAnalyses']) && is_array($cme['cmeAnalyses'])) {
                    foreach ($cme['cmeAnalyses'] as $analysis) {
                        if (isset($analysis['isMostAccurate']) && $analysis['isMostAccurate']) {
                            if (isset($analysis['isEarthGB'])) {
                                $earthDirected = $analysis['isEarthGB'] ? 1 : 0;
                            } elseif (isset($analysis['latitude']) && isset($analysis['longitude'])) {
                                // Estimate based on position (latitude near 0 and longitude near 0 = Earth-directed)
                                $lat = (float)$analysis['latitude'];
                                $lon = (float)$analysis['longitude'];
                                $earthDirected = (abs($lat) < 30 && abs($lon) < 30) ? 1 : 0;
                            }
                            break;
                        }
                    }
                }
                
                // Impact probability
                $impactProb = null;
                if (isset($cme['cmeAnalyses']) && is_array($cme['cmeAnalyses'])) {
                    foreach ($cme['cmeAnalyses'] as $analysis) {
                        if (isset($analysis['impactProbability']) && is_numeric($analysis['impactProbability'])) {
                            $impactProb = (float)$analysis['impactProbability'];
                            break;
                        }
                    }
                }
                
                $description = [];
                if (isset($cme['activityID'])) $description[] = "Activity ID: " . $cme['activityID'];
                if (isset($cme['note'])) $description[] = "Note: " . $cme['note'];
                if (isset($cme['cmeAnalyses']) && is_array($cme['cmeAnalyses'])) {
                    $description[] = "Analyses: " . count($cme['cmeAnalyses']);
                }
                $description = !empty($description) ? implode(' | ', $description) : json_encode($cme);
                
                $saveEvent([
                    'event_type' => 'cme',
                    'start_time' => $startTime,
                    'peak_time' => $peakTime,
                    'cme_speed_kms' => $speed,
                    'cme_width_deg' => $width,
                    'cme_is_earth_directed' => $earthDirected,
                    'earth_impact_probability' => $impactProb,
                    'description' => $description
                ]);
            }
            logMessage("Processed " . count($data) . " CME events from DONKI");
        } else {
            logMessage("DONKI CME returned no data or invalid format", 'WARNING');
        }
    } else {
        logMessage("Failed to fetch CMEs from DONKI", 'WARNING');
    }
    
    // 3. Fetch Geomagnetic Storms (GST) - KEY FOR GME DATA - last 30 days
    $gstUrl = sprintf('%s/GST?startDate=%s&endDate=%s&api_key=%s',
        $baseUrl, $startDate, $endDate, urlencode($apiKey));
    
    logMessage("Fetching geomagnetic storms from: $gstUrl");
    $response = httpRequest($gstUrl);
    
    if ($response) {
        $data = parseJSON($response);
        if ($data && is_array($data)) {
            $gstCount = 0;
            foreach ($data as $storm) {
                if (!isset($storm['startTime'])) {
                    continue;
                }
                
                $startTime = toMySQLDateTime($storm['startTime']);
                if (!$startTime) {
                    logMessage("Skipping GST event with invalid startTime: " . json_encode($storm), 'WARNING');
                    continue;
                }
                
                // Try to find peak time from Kp index data (time of max Kp)
                $peakTime = $startTime;
                $maxKp = null;
                $intensity = null;
                
                if (isset($storm['allKpIndex']) && is_array($storm['allKpIndex'])) {
                    $kpValues = [];
                    $kpTimes = [];
                    foreach ($storm['allKpIndex'] as $kp) {
                        if (isset($kp['kpIndex']) && is_numeric($kp['kpIndex'])) {
                            $kpVal = (float)$kp['kpIndex'];
                            $kpValues[] = $kpVal;
                            if (isset($kp['observedTime'])) {
                                $kpTimes[$kpVal] = toMySQLDateTime($kp['observedTime']);
                            }
                        }
                    }
                    if (!empty($kpValues)) {
                        $maxKp = max($kpValues);
                        // Find peak time (time when max Kp occurred)
                        if (isset($kpTimes[$maxKp])) {
                            $peakTime = $kpTimes[$maxKp];
                        }
                        // Convert Kp to G scale
                        if ($maxKp >= 9.0) $intensity = 'G5';
                        elseif ($maxKp >= 8.0) $intensity = 'G4';
                        elseif ($maxKp >= 7.0) $intensity = 'G3';
                        elseif ($maxKp >= 6.0) $intensity = 'G2';
                        elseif ($maxKp >= 5.0) $intensity = 'G1';
                        else $intensity = 'G0';
                    }
                }
                
                $endTime = isset($storm['endTime']) ? toMySQLDateTime($storm['endTime']) : null;
                
                $description = json_encode($storm);
                
                $saveEvent([
                    'event_type' => 'geomagnetic_storm',
                    'start_time' => $startTime,
                    'peak_time' => $peakTime,
                    'end_time' => $endTime,
                    'intensity' => $intensity,
                    'description' => $description
                ]);
                $gstCount++;
            }
            logMessage("Processed $gstCount geomagnetic storm events from DONKI");
        } else {
            logMessage("DONKI GST returned no data or invalid format", 'WARNING');
        }
    } else {
        logMessage("Failed to fetch geomagnetic storms from DONKI", 'WARNING');
    }
    
    logMessage("NASA DONKI fetch complete: $inserted inserted, $updated updated");
    
} catch (Exception $e) {
    logMessage("Error fetching NASA DONKI data: " . $e->getMessage(), 'ERROR');
    exit(1);
}


<?php
/**
 * API Endpoint: Get Geomagnetic Storm Archive
 * Queries existing database tables to identify and return historical geomagnetic storms
 * NO external API fetching - uses data already in the database
 */

// Suppress any output before JSON
ob_start();

// Set JSON header early
header('Content-Type: application/json');

// Suppress errors from being displayed (we'll catch them)
error_reporting(E_ALL);
ini_set('display_errors', 0);

require_once __DIR__ . '/../includes/functions.php';

try {
    $db = getDB();
} catch (Exception $e) {
    ob_end_clean();
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => 'Database connection failed: ' . $e->getMessage()
    ], JSON_PRETTY_PRINT);
    exit;
}

// Clear any output buffer
ob_end_clean();

try {
    // Get date range parameters
    $startDate = isset($_GET['start_date']) ? $_GET['start_date'] : null;
    $endDate = isset($_GET['end_date']) ? $_GET['end_date'] : null;
    $minStormLevel = isset($_GET['min_storm_level']) ? $_GET['min_storm_level'] : 'G1';
    
    // If months parameter is provided, calculate date range
    if (isset($_GET['months'])) {
        $months = (int)$_GET['months'];
        if ($months > 0) {
            $endDate = date('Y-m-d H:i:s');
            $startDate = date('Y-m-d H:i:s', strtotime("-{$months} months"));
        } else {
            // months=0 means "All" - don't filter by date
            $startDate = null;
            $endDate = null;
        }
    } else if (!$startDate || !$endDate) {
        // Default to last 6 months
        $endDate = date('Y-m-d H:i:s');
        $startDate = date('Y-m-d H:i:s', strtotime('-6 months'));
    }
    
    // Convert dates to DateTime objects for comparison (if date filtering is enabled)
    $startDateTime = $startDate ? new DateTime($startDate) : null;
    $endDateTime = $endDate ? new DateTime($endDate) : null;
    
    // Get all historical Kp index data from swpc_json_data table
    $sql = "
        SELECT json_data, fetched_at, data_date
        FROM swpc_json_data
        WHERE data_type = 'planetary-k-index'
        ORDER BY fetched_at ASC
    ";
    
    $stmt = $db->query($sql);
    $allRecords = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    if (!$allRecords || count($allRecords) === 0) {
        echo json_encode([
            'success' => false,
            'error' => 'No K-index data available in database. Please run the data fetcher cron job.'
        ], JSON_PRETTY_PRINT);
        exit;
    }
    
    // Parse all Kp data and flatten into a single timeline
    $allKpData = [];
    
    foreach ($allRecords as $record) {
        $jsonData = json_decode($record['json_data'], true);
        
        if (!$jsonData || !is_array($jsonData) || count($jsonData) < 2) {
            continue;
        }
        
        // Parse CSV-like format: first row is headers, rest are data
        $headers = $jsonData[0];
        $dataRows = array_slice($jsonData, 1);
        
        // Find column indices
        $timeIndex = array_search('time_tag', $headers);
        $kpIndex = array_search('Kp', $headers);
        $apIndex = array_search('ap', $headers);
        
        if ($timeIndex === false || $kpIndex === false) {
            continue;
        }
        
        // Extract metadata for daily values (Ap, SN, F10.7)
        $metadata = null;
        if (!empty($record['metadata'])) {
            $metadata = json_decode($record['metadata'], true);
        }
        
        // Process each row
        foreach ($dataRows as $row) {
            if (!isset($row[$timeIndex]) || !isset($row[$kpIndex])) {
                continue;
            }
            
            $timestamp = $row[$timeIndex];
            $kp = floatval($row[$kpIndex]);
            $ap = ($apIndex !== false && isset($row[$apIndex])) ? floatval($row[$apIndex]) : null;
            
            // Parse timestamp
            $dateTime = DateTime::createFromFormat('Y-m-d H:i:s.u', $timestamp);
            if (!$dateTime) {
                $dateTime = DateTime::createFromFormat('Y-m-d H:i:s', $timestamp);
            }
            
            if (!$dateTime) {
                continue;
            }
            
            // Filter by date range (if date filtering is enabled)
            if ($startDateTime && $endDateTime && ($dateTime < $startDateTime || $dateTime > $endDateTime)) {
                continue;
            }
            
            // Determine storm level
            $stormLevel = 'none';
            $stormColor = '#90EE90';
            if ($kp >= 9) {
                $stormLevel = 'G5';
                $stormColor = '#8B0000';
            } elseif ($kp >= 8) {
                $stormLevel = 'G4';
                $stormColor = '#FF0000';
            } elseif ($kp >= 7) {
                $stormLevel = 'G3';
                $stormColor = '#FF8C00';
            } elseif ($kp >= 6) {
                $stormLevel = 'G2';
                $stormColor = '#FFA500';
            } elseif ($kp >= 5) {
                $stormLevel = 'G1';
                $stormColor = '#FFFF00';
            }
            
            $kpDataEntry = [
                'timestamp' => $timestamp,
                'datetime' => $dateTime->format('Y-m-d H:i:s'),
                'date' => $dateTime->format('Y-m-d'),
                'time' => $dateTime->format('H:i'),
                'kp' => $kp,
                'storm_level' => $stormLevel,
                'storm_color' => $stormColor
            ];
            
            // Add ap value if available
            if ($ap !== null) {
                $kpDataEntry['ap'] = $ap;
            }
            
            // Add daily values from metadata (same for all 8 rows of the day)
            if ($metadata) {
                if (isset($metadata['daily_ap'])) {
                    $kpDataEntry['daily_ap'] = $metadata['daily_ap'];
                }
                if (isset($metadata['sunspot_number'])) {
                    $kpDataEntry['sunspot_number'] = $metadata['sunspot_number'];
                }
                if (isset($metadata['f107'])) {
                    $kpDataEntry['f107'] = $metadata['f107'];
                }
                if (isset($metadata['f107_adjusted'])) {
                    $kpDataEntry['f107_adjusted'] = $metadata['f107_adjusted'];
                }
            }
            
            $allKpData[] = $kpDataEntry;
        }
    }
    
    // Sort by datetime
    usort($allKpData, function($a, $b) {
        return strcmp($a['datetime'], $b['datetime']);
    });
    
    if (count($allKpData) === 0) {
        echo json_encode([
            'success' => true,
            'data' => [],
            'storms' => [],
            'kp_timeline' => [],
            'total_points' => 0,
            'date_range' => [
                'start' => $startDate,
                'end' => $endDate
            ]
        ], JSON_PRETTY_PRINT);
        exit;
    }
    
    // Identify storm events (continuous periods above threshold)
    $storms = [];
    $currentStorm = null;
    
    // Storm level thresholds for filtering
    $levelThresholds = [
        'G1' => 5,
        'G2' => 6,
        'G3' => 7,
        'G4' => 8,
        'G5' => 9
    ];
    
    $minThreshold = isset($levelThresholds[$minStormLevel]) ? $levelThresholds[$minStormLevel] : 5;
    
    foreach ($allKpData as $index => $dataPoint) {
        $kp = $dataPoint['kp'];
        $stormLevel = $dataPoint['storm_level'];
        
        // Check if this is a storm event (Kp >= threshold)
        if ($kp >= $minThreshold) {
            // Determine actual storm level for this point
            $actualLevel = 'G1';
            if ($kp >= 9) $actualLevel = 'G5';
            elseif ($kp >= 8) $actualLevel = 'G4';
            elseif ($kp >= 7) $actualLevel = 'G3';
            elseif ($kp >= 6) $actualLevel = 'G2';
            elseif ($kp >= 5) $actualLevel = 'G1';
            
            // Check if this continues an existing storm
            if ($currentStorm !== null) {
                // Continue the storm - update end time
                $currentStorm['end_time'] = $dataPoint['datetime'];
                $currentStorm['end_timestamp'] = $dataPoint['timestamp'];
                
                // Update peak if this is higher
                if ($kp > $currentStorm['peak_kp']) {
                    $currentStorm['peak_kp'] = $kp;
                    $currentStorm['peak_time'] = $dataPoint['datetime'];
                    $currentStorm['peak_storm_level'] = $actualLevel;
                }
                
                // Update highest storm level
                $levelOrder = ['G1' => 1, 'G2' => 2, 'G3' => 3, 'G4' => 4, 'G5' => 5];
                $currentMaxLevel = isset($levelOrder[$currentStorm['max_storm_level']]) ? $levelOrder[$currentStorm['max_storm_level']] : 0;
                $actualLevelOrder = isset($levelOrder[$actualLevel]) ? $levelOrder[$actualLevel] : 0;
                
                if ($actualLevelOrder > $currentMaxLevel) {
                    $currentStorm['max_storm_level'] = $actualLevel;
                }
                
                // Add to data points
                $currentStorm['kp_data_points'][] = $dataPoint;
            } else {
                // Start a new storm
                $currentStorm = [
                    'id' => count($storms) + 1,
                    'start_time' => $dataPoint['datetime'],
                    'start_timestamp' => $dataPoint['timestamp'],
                    'end_time' => $dataPoint['datetime'],
                    'end_timestamp' => $dataPoint['timestamp'],
                    'peak_kp' => $kp,
                    'peak_time' => $dataPoint['datetime'],
                    'peak_storm_level' => $actualLevel,
                    'max_storm_level' => $actualLevel,
                    'duration_hours' => 0,
                    'kp_data_points' => [$dataPoint]
                ];
            }
        } else {
            // Storm has ended (Kp < threshold)
            if ($currentStorm !== null) {
                // Finalize the storm
                $currentStorm['duration_hours'] = (strtotime($currentStorm['end_time']) - strtotime($currentStorm['start_time'])) / 3600;
                $currentStorm['duration_display'] = formatDuration($currentStorm['duration_hours']);
                
                // Get associated solar events within ±24 hours of storm peak
                $stormStart = new DateTime($currentStorm['start_time']);
                $stormEnd = new DateTime($currentStorm['end_time']);
                $stormStart->modify('-24 hours');
                $stormEnd->modify('+24 hours');
                
                $associatedEvents = getAssociatedSolarEvents($db, $stormStart->format('Y-m-d H:i:s'), $stormEnd->format('Y-m-d H:i:s'));
                $currentStorm['associated_events'] = $associatedEvents;
                
                $storms[] = $currentStorm;
                $currentStorm = null;
            }
        }
    }
    
    // Don't forget to add the last storm if it's still ongoing
    if ($currentStorm !== null) {
        $currentStorm['duration_hours'] = (strtotime($currentStorm['end_time']) - strtotime($currentStorm['start_time'])) / 3600;
        $currentStorm['duration_display'] = formatDuration($currentStorm['duration_hours']);
        
        $stormStart = new DateTime($currentStorm['start_time']);
        $stormEnd = new DateTime($currentStorm['end_time']);
        $stormStart->modify('-24 hours');
        $stormEnd->modify('+24 hours');
        
        $associatedEvents = getAssociatedSolarEvents($db, $stormStart->format('Y-m-d H:i:s'), $stormEnd->format('Y-m-d H:i:s'));
        $currentStorm['associated_events'] = $associatedEvents;
        
        $storms[] = $currentStorm;
    }
    
    // Filter storms by minimum level if specified
    if ($minStormLevel !== 'all' && isset($levelThresholds[$minStormLevel])) {
        $storms = array_filter($storms, function($storm) use ($minStormLevel) {
            return $storm['max_storm_level'] === $minStormLevel || 
                   ($minStormLevel === 'G1' && in_array($storm['max_storm_level'], ['G1', 'G2', 'G3', 'G4', 'G5'])) ||
                   ($minStormLevel === 'G2' && in_array($storm['max_storm_level'], ['G2', 'G3', 'G4', 'G5'])) ||
                   ($minStormLevel === 'G3' && in_array($storm['max_storm_level'], ['G3', 'G4', 'G5'])) ||
                   ($minStormLevel === 'G4' && in_array($storm['max_storm_level'], ['G4', 'G5'])) ||
                   ($minStormLevel === 'G5' && $storm['max_storm_level'] === 'G5');
        });
        $storms = array_values($storms); // Re-index array
    }
    
    echo json_encode([
        'success' => true,
        'data' => $allKpData,
        'storms' => $storms,
        'kp_timeline' => $allKpData, // Alias for consistency
        'total_points' => count($allKpData),
        'total_storms' => count($storms),
        'date_range' => [
            'start' => $startDate ? $startDate : null,
            'end' => $endDate ? $endDate : null,
            'all_data' => ($startDate === null && $endDate === null)
        ],
        'filters' => [
            'min_storm_level' => $minStormLevel
        ]
    ], JSON_PRETTY_PRINT);
    
} catch (PDOException $e) {
    ob_end_clean();
    http_response_code(500);
    logMessage("Database error in get_geomagnetic_storm_archive.php: " . $e->getMessage(), 'ERROR');
    echo json_encode([
        'success' => false,
        'error' => 'Database error occurred. Please check server logs.'
    ], JSON_PRETTY_PRINT);
} catch (Exception $e) {
    ob_end_clean();
    http_response_code(500);
    logMessage("Error in get_geomagnetic_storm_archive.php: " . $e->getMessage(), 'ERROR');
    echo json_encode([
        'success' => false,
        'error' => 'An error occurred while processing the request: ' . $e->getMessage()
    ], JSON_PRETTY_PRINT);
}

/**
 * Format duration in hours to human-readable string
 */
function formatDuration($hours) {
    if ($hours < 1) {
        return round($hours * 60) . ' min';
    } elseif ($hours < 24) {
        return round($hours, 1) . ' hours';
    } else {
        $days = floor($hours / 24);
        $remainingHours = $hours % 24;
        if ($remainingHours > 0) {
            return $days . ' day' . ($days > 1 ? 's' : '') . ' ' . round($remainingHours, 1) . ' hours';
        }
        return $days . ' day' . ($days > 1 ? 's' : '');
    }
}

/**
 * Get associated solar events for a time period
 */
function getAssociatedSolarEvents($db, $startTime, $endTime) {
    try {
        $sql = "
            SELECT id, event_type, start_time, peak_time, end_time, intensity, location, description, source
            FROM solar_events
            WHERE (start_time BETWEEN ? AND ?) 
               OR (peak_time BETWEEN ? AND ?)
               OR (end_time BETWEEN ? AND ?)
            ORDER BY start_time ASC
            LIMIT 50
        ";
        
        $stmt = $db->prepare($sql);
        $stmt->execute([$startTime, $endTime, $startTime, $endTime, $startTime, $endTime]);
        $events = $stmt->fetchAll(PDO::FETCH_ASSOC);
        
        return $events ?: [];
    } catch (Exception $e) {
        logMessage("Error fetching associated solar events: " . $e->getMessage(), 'ERROR');
        return [];
    }
}


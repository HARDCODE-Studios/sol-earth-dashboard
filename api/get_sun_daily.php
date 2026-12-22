<?php
/**
 * API Endpoint: Get Sun Daily
 * Returns daily synoptic video URL and solar data for a given date
 * Handles current year format difference and fallback to yesterday
 */

header('Content-Type: application/json');
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/solar_calculations.php';

$db = getDB();
$config = getConfig();

try {
    // Get date parameters
    $dateStr = $_GET['date'] ?? null;
    $year = isset($_GET['year']) ? (int)$_GET['year'] : null;
    $month = isset($_GET['month']) ? (int)$_GET['month'] : null;
    $day = isset($_GET['day']) ? (int)$_GET['day'] : null;
    
    // Determine date
    if ($dateStr) {
        $date = new DateTime($dateStr);
    } elseif ($year && $month && $day) {
        $date = new DateTime("$year-$month-$day");
    } else {
        // Default to today
        $date = new DateTime();
    }
    
    $currentYear = (int)date('Y');
    $selectedYear = (int)$date->format('Y');
    $dateFormatted = $date->format('Ymd');
    
    // Function to check if URL exists
    $checkUrlExists = function($url) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_NOBODY => true,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_USERAGENT => 'Solar Damage Report/1.0',
            CURLOPT_SSL_VERIFYPEER => false,
        ]);
        curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        return ($httpCode >= 200 && $httpCode < 400);
    };
    
    // Store original date for data queries (user's selected date)
    $originalDate = clone $date;
    
    // Try multiple URL patterns and dates until we find a working video
    $videoUrl = null;
    $videoExists = false;
    $videoDate = null;
    $testDates = [clone $date];
    
    // Add fallback dates: go back up to 30 days to find available video
    // Videos are typically available with a delay, so we need to check recent dates
    for ($i = 1; $i <= 30; $i++) {
        $fallbackDate = clone $date;
        $fallbackDate->modify("-{$i} days");
        $testDates[] = $fallbackDate;
    }
    
    // Try each date with multiple URL patterns
    foreach ($testDates as $testDate) {
        if ($videoExists) break;
        
        $testDateFormatted = $testDate->format('Ymd');
        $testYear = (int)$testDate->format('Y');
        
        // Pattern 1: Root directory (works for current year and some historical)
        $urls = [
            "https://www.sidc.be/EUI/data/movie/dailySynoptics/{$testDateFormatted}_FSI304_L1.mp4",
        ];
        
        // Pattern 2: Year subdirectory (for historical years)
        if ($testYear < $currentYear || $testYear === $currentYear) {
            $urls[] = "https://www.sidc.be/EUI/data/movie/dailySynoptics/{$testYear}/{$testDateFormatted}_FSI304_L1.mp4";
        }
        
        // Try each URL pattern
        foreach ($urls as $url) {
            if ($checkUrlExists($url)) {
                $videoUrl = $url;
                $videoExists = true;
                $videoDate = clone $testDate;
                break 2; // Break out of both loops
            }
        }
    }
    
    // Helper function to get solar data for a specific date
    $getSolarDataForDate = function($dateObj) use ($db) {
        $startDate = $dateObj->format('Y-m-d 00:00:00');
        $endDate = $dateObj->format('Y-m-d 23:59:59');
        
        $solarData = [
            'flares' => [],
            'cmes' => [],
            'kp_index' => null,
            'solar_wind_speed' => null,
            'bz_component' => null,
        ];
        
        // Get flares - use more flexible query
        $flareSql = "SELECT * FROM solar_events 
                     WHERE (event_type LIKE '%flare%' OR event_type = 'solar_flare')
                     AND ((start_time BETWEEN ? AND ?) OR (peak_time BETWEEN ? AND ?) OR DATE(start_time) = ? OR DATE(peak_time) = ?)
                     ORDER BY peak_time DESC, start_time DESC
                     LIMIT 10";
        $stmt = $db->prepare($flareSql);
        $dateStr = $dateObj->format('Y-m-d');
        $stmt->execute([$startDate, $endDate, $startDate, $endDate, $dateStr, $dateStr]);
        $solarData['flares'] = $stmt->fetchAll(PDO::FETCH_ASSOC);
        
        // Get CMEs - use more flexible query
        $cmeSql = "SELECT * FROM solar_events 
                   WHERE (event_type LIKE '%cme%' OR event_type = 'cme')
                   AND ((start_time BETWEEN ? AND ?) OR (peak_time BETWEEN ? AND ?) OR DATE(start_time) = ? OR DATE(peak_time) = ?)
                   ORDER BY peak_time DESC, start_time DESC
                   LIMIT 10";
        $stmt = $db->prepare($cmeSql);
        $stmt->execute([$startDate, $endDate, $startDate, $endDate, $dateStr, $dateStr]);
        $solarData['cmes'] = $stmt->fetchAll(PDO::FETCH_ASSOC);
        
        // Get space weather data (most recent for the day)
        $swSql = "SELECT kp_index, solar_wind_speed, bz_component 
                  FROM space_weather_conditions 
                  WHERE timestamp BETWEEN ? AND ?
                  ORDER BY timestamp DESC
                  LIMIT 1";
        $stmt = $db->prepare($swSql);
        $stmt->execute([$startDate, $endDate]);
        $swData = $stmt->fetch(PDO::FETCH_ASSOC);
        
        if ($swData) {
            $solarData['kp_index'] = $swData['kp_index'];
            $solarData['solar_wind_speed'] = $swData['solar_wind_speed'];
            $solarData['bz_component'] = $swData['bz_component'];
        }
        
        return $solarData;
    };
    
    // Get solar data for the ORIGINAL requested date (not the video date)
    // This ensures data matches what the user selected
    $solarData = $getSolarDataForDate($originalDate);
    
    // Check if we have any data for the selected date
    $hasData = !empty($solarData['flares']) || !empty($solarData['cmes']) || 
               ($solarData['kp_index'] !== null) || ($solarData['solar_wind_speed'] !== null);
    
    // If no data found, try to fetch from external sources
    if (!$hasData) {
        $dateStr = $originalDate->format('Y-m-d');
        logMessage("No data found for $dateStr, attempting to fetch from external sources", 'INFO');
        
        // Fetch solar events (flares/CMEs) from NASA DONKI
        $fetchSolarEventsFromDONKI = function($targetDate) use ($db, $config) {
            $apiKey = $config['nasa_api_key'] ?? 'DEMO_KEY';
            $baseUrl = $config['nasa_donki_base'] ?? 'https://api.nasa.gov/DONKI';
            $dateStr = $targetDate->format('Y-m-d');
            
            $saveEvent = function(array $event) use ($db) {
                $eventType = $event['event_type'] ?? null;
                $startTime = $event['start_time'] ?? null;
                $peakTime = $event['peak_time'] ?? null;
                
                if (!$eventType || (!$startTime && !$peakTime)) {
                    return false;
                }
                
                $keyTime = $startTime ?? $peakTime;
                $keyDate = substr($keyTime, 0, 10);
                
                // Check if exists
                $stmt = $db->prepare("
                    SELECT id FROM solar_events 
                    WHERE event_type = ? 
                    AND source = 'nasa_donki'
                    AND DATE(COALESCE(peak_time, start_time)) = ?
                    AND ABS(TIMESTAMPDIFF(MINUTE, COALESCE(peak_time, start_time), ?)) <= 60
                    LIMIT 1
                ");
                $stmt->execute([$eventType, $keyDate, $keyTime]);
                $existing = $stmt->fetch(PDO::FETCH_ASSOC);
                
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
                    $setClauses = [];
                    $values = [];
                    foreach ($fields as $col => $val) {
                        if ($val !== null && $val !== '') {
                            $setClauses[] = "{$col} = ?";
                            $values[] = $val;
                        }
                    }
                    if (!empty($setClauses)) {
                        $values[] = $existing['id'];
                        $sql = "UPDATE solar_events SET " . implode(', ', $setClauses) . " WHERE id = ?";
                        $stmt = $db->prepare($sql);
                        $stmt->execute($values);
                        return true;
                    }
                } else {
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
                    
                    $sql = sprintf("INSERT INTO solar_events (%s) VALUES (%s)", implode(', ', $columns), implode(', ', $placeholders));
                    $stmt = $db->prepare($sql);
                    $stmt->execute($values);
                    return true;
                }
                return false;
            };
            
            $inserted = 0;
            
            // Fetch flares
            $flrUrl = sprintf('%s/FLR?startDate=%s&endDate=%s&api_key=%s', $baseUrl, $dateStr, $dateStr, urlencode($apiKey));
            $response = httpRequest($flrUrl);
            if ($response) {
                $data = parseJSON($response);
                if ($data && is_array($data)) {
                    foreach ($data as $flare) {
                        if (!isset($flare['beginTime'], $flare['peakTime'])) continue;
                        
                        $startTime = toMySQLDateTime($flare['beginTime']);
                        $peakTime = toMySQLDateTime($flare['peakTime']);
                        $endTime = isset($flare['endTime']) ? toMySQLDateTime($flare['endTime']) : null;
                        $intensity = $flare['classType'] ?? null;
                        $location = isset($flare['activeRegionNum']) ? 'AR ' . $flare['activeRegionNum'] : null;
                        $description = json_encode($flare);
                        
                        if ($saveEvent([
                            'event_type' => 'solar_flare',
                            'start_time' => $startTime,
                            'peak_time' => $peakTime,
                            'end_time' => $endTime,
                            'intensity' => $intensity,
                            'location' => $location,
                            'description' => $description
                        ])) {
                            $inserted++;
                        }
                    }
                }
            }
            
            // Fetch CMEs
            $cmeUrl = sprintf('%s/CME?startDate=%s&endDate=%s&api_key=%s', $baseUrl, $dateStr, $dateStr, urlencode($apiKey));
            $response = httpRequest($cmeUrl);
            if ($response) {
                $data = parseJSON($response);
                if ($data && is_array($data)) {
                    foreach ($data as $cme) {
                        if (!isset($cme['startTime'])) continue;
                        
                        $startTime = toMySQLDateTime($cme['startTime']);
                        $peakTime = $startTime;
                        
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
                        
                        $width = null;
                        if (isset($cme['halfAngle']) && is_numeric($cme['halfAngle'])) {
                            $width = (float)$cme['halfAngle'] * 2;
                        } elseif (isset($cme['angularWidth']) && is_numeric($cme['angularWidth'])) {
                            $width = (float)$cme['angularWidth'];
                        }
                        
                        $isEarthDirected = null;
                        $impactProb = null;
                        if (isset($cme['cmeAnalyses']) && is_array($cme['cmeAnalyses'])) {
                            foreach ($cme['cmeAnalyses'] as $analysis) {
                                if (isset($analysis['isMostImpulsive'])) {
                                    $isEarthDirected = isset($analysis['note']) && stripos($analysis['note'], 'earth') !== false ? 1 : 0;
                                    if (isset($analysis['impactTime'])) {
                                        $impactProb = 50; // Default if impact time exists
                                    }
                                    break;
                                }
                            }
                        }
                        
                        $description = json_encode($cme);
                        
                        if ($saveEvent([
                            'event_type' => 'cme',
                            'start_time' => $startTime,
                            'peak_time' => $peakTime,
                            'cme_speed_kms' => $speed,
                            'cme_width_deg' => $width,
                            'cme_is_earth_directed' => $isEarthDirected,
                            'earth_impact_probability' => $impactProb,
                            'description' => $description
                        ])) {
                            $inserted++;
                        }
                    }
                }
            }
            
            return $inserted;
        };
        
        // Fetch space weather from NOAA SWPC
        $fetchSpaceWeatherFromNOAA = function($targetDate) use ($db) {
            $dateStr = $targetDate->format('Y-m-d');
            $startDate = $targetDate->format('Y-m-d 00:00:00');
            $endDate = $targetDate->format('Y-m-d 23:59:59');
            
            $saveEntry = function($time, $fields) use ($db) {
                if (empty($fields)) return false;
                
                $fields = array_filter($fields, function($v) { return $v !== null && $v !== ''; });
                if (empty($fields)) return false;
                
                $stmt = $db->prepare("SELECT id FROM space_weather_conditions WHERE timestamp = ?");
                $stmt->execute([$time]);
                $existing = $stmt->fetch(PDO::FETCH_ASSOC);
                
                if ($existing) {
                    $setClauses = [];
                    $values = [];
                    foreach ($fields as $col => $val) {
                        $setClauses[] = "{$col} = ?";
                        $values[] = $val;
                    }
                    if (!empty($setClauses)) {
                        $values[] = $time;
                        $sql = "UPDATE space_weather_conditions SET " . implode(', ', $setClauses) . " WHERE timestamp = ?";
                        $stmt = $db->prepare($sql);
                        $stmt->execute($values);
                        return true;
                    }
                } else {
                    $columns = array_merge(['timestamp'], array_keys($fields));
                    $placeholders = array_fill(0, count($columns), '?');
                    $values = array_merge([$time], array_values($fields));
                    $sql = sprintf("INSERT INTO space_weather_conditions (%s) VALUES (%s)", implode(', ', $columns), implode(', ', $placeholders));
                    $stmt = $db->prepare($sql);
                    $stmt->execute($values);
                    return true;
                }
                return false;
            };
            
            $inserted = 0;
            
            // Fetch Kp index
            $kpUrl = 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json';
            $response = httpRequest($kpUrl);
            if ($response) {
                $data = parseJSON($response);
                if ($data && is_array($data)) {
                    foreach ($data as $row) {
                        if (!is_array($row) || !isset($row[0], $row[1])) continue;
                        if (!preg_match('/\d{4}-\d{2}-\d{2}/', (string)$row[0])) continue;
                        
                        $kpTime = toMySQLDateTime($row[0]);
                        if (!$kpTime || substr($kpTime, 0, 10) !== $dateStr) continue;
                        
                        $kpValue = is_numeric($row[1]) ? (float)$row[1] : null;
                        if ($kpValue !== null && $kpValue >= 0 && $kpValue <= 99.99) {
                            if ($saveEntry($kpTime, ['kp_index' => $kpValue])) {
                                $inserted++;
                            }
                        }
                    }
                }
            }
            
            // Fetch solar wind
            $windUrl = 'https://services.swpc.noaa.gov/products/solar-wind/plasma-1-day.json';
            $response = httpRequest($windUrl);
            if ($response) {
                $data = parseJSON($response);
                if ($data && is_array($data)) {
                    foreach ($data as $row) {
                        if (!is_array($row) || !isset($row[0])) continue;
                        if (!preg_match('/\d{4}-\d{2}-\d{2}/', (string)$row[0])) continue;
                        
                        $windTime = toMySQLDateTime($row[0]);
                        if (!$windTime || substr($windTime, 0, 10) !== $dateStr) continue;
                        
                        $speed = isset($row[2]) && is_numeric($row[2]) ? (float)$row[2] : null;
                        if ($speed !== null) {
                            if ($saveEntry($windTime, ['solar_wind_speed' => $speed])) {
                                $inserted++;
                            }
                        }
                    }
                }
            }
            
            // Fetch Bz component
            $bzUrl = 'https://services.swpc.noaa.gov/products/solar-wind/mag-1-day.json';
            $response = httpRequest($bzUrl);
            if ($response) {
                $data = parseJSON($response);
                if ($data && is_array($data)) {
                    foreach ($data as $row) {
                        if (!is_array($row) || !isset($row[0])) continue;
                        if (!preg_match('/\d{4}-\d{2}-\d{2}/', (string)$row[0])) continue;
                        
                        $bzTime = toMySQLDateTime($row[0]);
                        if (!$bzTime || substr($bzTime, 0, 10) !== $dateStr) continue;
                        
                        $bz = isset($row[3]) && is_numeric($row[3]) ? (float)$row[3] : null;
                        if ($bz !== null) {
                            if ($saveEntry($bzTime, ['bz_component' => $bz])) {
                                $inserted++;
                            }
                        }
                    }
                }
            }
            
            return $inserted;
        };
        
        // Fetch earthquakes from USGS
        $fetchEarthquakesFromUSGS = function($targetDate) use ($db, $config) {
            $dateStr = $targetDate->format('Y-m-d');
            $startTime = $targetDate->format('Y-m-d\T00:00:00');
            $endTime = $targetDate->format('Y-m-d\T23:59:59');
            
            $params = [
                'format' => 'geojson',
                'starttime' => $startTime,
                'endtime' => $endTime,
                'minmagnitude' => 2.5,
                'orderby' => 'time'
            ];
            
            $url = $config['usgs_api_base'] . '?' . http_build_query($params);
            $response = httpRequest($url);
            
            if (!$response) return 0;
            
            $data = parseJSON($response);
            if (!$data || !isset($data['features'])) return 0;
            
            $inserted = 0;
            foreach ($data['features'] as $feature) {
                if (!isset($feature['id'], $feature['properties'], $feature['geometry'])) continue;
                
                $props = $feature['properties'];
                $geometry = $feature['geometry'];
                
                $usgs_event_id = $feature['id'];
                $magnitude = isset($props['mag']) ? (float)$props['mag'] : null;
                $event_time = isset($props['time']) ? toMySQLDateTime(date('Y-m-d H:i:s', $props['time'] / 1000)) : null;
                $place = isset($props['place']) ? $props['place'] : null;
                $coordinates = $geometry['coordinates'];
                $longitude = isset($coordinates[0]) ? (float)$coordinates[0] : null;
                $latitude = isset($coordinates[1]) ? (float)$coordinates[1] : null;
                $depth = isset($coordinates[2]) ? (float)$coordinates[2] : null;
                
                if (!$usgs_event_id || !$event_time || $latitude === null || $longitude === null) continue;
                
                // Check if exists
                $stmt = $db->prepare("SELECT id FROM earthquakes WHERE usgs_event_id = ?");
                $stmt->execute([$usgs_event_id]);
                if ($stmt->fetch()) continue;
                
                // Calculate sun-facing
                $sun_facing_data = calculateSunFacingForEarthquake($latitude, $longitude, $event_time);
                
                // Insert
                $stmt = $db->prepare("
                    INSERT INTO earthquakes (
                        usgs_event_id, magnitude, latitude, longitude, depth,
                        event_time, location_description, place, url, alert,
                        status, tsunami, significance,
                        sun_facing_daylight, sun_facing_subsolar,
                        subsolar_distance, solar_elevation
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ");
                
                $stmt->execute([
                    $usgs_event_id, $magnitude, $latitude, $longitude, $depth,
                    $event_time, $place, $place, $props['url'] ?? null, $props['alert'] ?? null,
                    $props['status'] ?? null, isset($props['tsunami']) ? (int)$props['tsunami'] : 0,
                    isset($props['sig']) ? (int)$props['sig'] : null,
                    $sun_facing_data['sun_facing_daylight'], $sun_facing_data['sun_facing_subsolar'],
                    $sun_facing_data['subsolar_distance'], $sun_facing_data['solar_elevation']
                ]);
                
                $inserted++;
            }
            
            return $inserted;
        };
        
        // Attempt to fetch from all sources
        $solarEventsInserted = $fetchSolarEventsFromDONKI($originalDate);
        $spaceWeatherInserted = $fetchSpaceWeatherFromNOAA($originalDate);
        $earthquakesInserted = $fetchEarthquakesFromUSGS($originalDate);
        
        if ($solarEventsInserted > 0 || $spaceWeatherInserted > 0 || $earthquakesInserted > 0) {
            logMessage("Fetched data for $dateStr: $solarEventsInserted solar events, $spaceWeatherInserted space weather entries, $earthquakesInserted earthquakes", 'INFO');
            
            // Re-query the database to get the newly fetched data
            $solarData = $getSolarDataForDate($originalDate);
        }
    }
    
    // If still no data found for original date and we have a video date, try the video date as fallback
    $hasData = !empty($solarData['flares']) || !empty($solarData['cmes']) || 
               ($solarData['kp_index'] !== null) || ($solarData['solar_wind_speed'] !== null);
    
    if (!$hasData && $videoDate && $videoDate->format('Y-m-d') !== $originalDate->format('Y-m-d')) {
        $fallbackData = $getSolarDataForDate($videoDate);
        // Only use fallback if it has more data
        $fallbackHasData = !empty($fallbackData['flares']) || !empty($fallbackData['cmes']) || 
                          ($fallbackData['kp_index'] !== null) || ($fallbackData['solar_wind_speed'] !== null);
        if ($fallbackHasData) {
            $solarData = $fallbackData;
        }
    }
    
    echo json_encode([
        'success' => true,
        'video_url' => $videoExists ? $videoUrl : null,
        'video_exists' => $videoExists,
        'date' => $originalDate->format('Y-m-d'),
        'video_date' => $videoDate ? $videoDate->format('Y-m-d') : null,
        'solar_data' => $solarData
    ]);
    
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage()
    ]);
}


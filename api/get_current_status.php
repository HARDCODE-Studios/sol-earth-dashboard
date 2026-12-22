<?php
/**
 * API Endpoint: Get Current Space Weather Status
 * Returns real-time KP index and geomagnetic storm data from NOAA SWPC
 */

header('Content-Type: application/json');
require_once __DIR__ . '/../includes/functions.php';

$db = getDB();
$config = getConfig();

try {
    $result = [
        'success' => false,
        'data' => null,
        'error' => null
    ];
    
    // Try to get latest from database first (most recent within last 5 minutes)
    $stmt = $db->prepare("
        SELECT 
            kp_index,
            solar_wind_speed,
            bz_component,
            bt,
            geomagnetic_storm,
            solar_g_scale,
            f107_radio_flux,
            timestamp
        FROM space_weather_conditions 
        WHERE timestamp >= DATE_SUB(NOW(), INTERVAL 5 MINUTE)
        ORDER BY timestamp DESC 
        LIMIT 1
    ");
    $stmt->execute();
    $dbData = $stmt->fetch(PDO::FETCH_ASSOC);
    
    // If we have DB data but missing f107_radio_flux, try to get it from a recent record (within 24 hours)
    if ($dbData && (!isset($dbData['f107_radio_flux']) || $dbData['f107_radio_flux'] === null)) {
        $f107Stmt = $db->prepare("
            SELECT f107_radio_flux 
            FROM space_weather_conditions 
            WHERE f107_radio_flux IS NOT NULL 
            AND timestamp >= DATE_SUB(NOW(), INTERVAL 24 HOUR)
            ORDER BY timestamp DESC 
            LIMIT 1
        ");
        $f107Stmt->execute();
        $f107Row = $f107Stmt->fetch(PDO::FETCH_ASSOC);
        if ($f107Row && isset($f107Row['f107_radio_flux'])) {
            $dbData['f107_radio_flux'] = $f107Row['f107_radio_flux'];
        }
    }
    
    // Check if force refresh is requested
    $forceRefresh = isset($_GET['force']) && $_GET['force'] === '1';
    
    $shouldFetchNew = !$dbData || $forceRefresh; // Fetch if no recent data OR force refresh requested
    
    $kpData = null;
    $stormData = null;
    $f107Data = null;
    $dataTimestamp = null;
    
    // Only fetch new data if we don't have recent data
    if ($shouldFetchNew) {
        // Fetch real-time KP index from NOAA SWPC
        $kpUrl = 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json';
        
        try {
            $kpResponse = httpRequest($kpUrl);
            if ($kpResponse) {
                $kpJson = parseJSON($kpResponse);
                if (is_array($kpJson) && count($kpJson) > 0) {
                    // Get the most recent entry (last in array)
                    $latestKp = end($kpJson);
                    if (isset($latestKp[1]) && is_numeric($latestKp[1])) {
                        $kpData = [
                            'kp_index' => (float)$latestKp[1],
                            'kp_time' => isset($latestKp[0]) ? $latestKp[0] : null
                        ];
                        if ($kpData['kp_time']) {
                            $dataTimestamp = toMySQLDateTime($kpData['kp_time']);
                        }
                    }
                }
            }
        } catch (Exception $e) {
            error_log("Error fetching KP index: " . $e->getMessage());
        }
        
        // Fetch geomagnetic storm forecast from NOAA SWPC
        $stormUrl = 'https://services.swpc.noaa.gov/products/geospace/geospace-forecast.json';
        
        try {
            $stormResponse = httpRequest($stormUrl);
            if ($stormResponse) {
                $stormJson = parseJSON($stormResponse);
                if (is_array($stormJson) && count($stormJson) > 0) {
                    // Find the most recent forecast entry
                    $latestStorm = null;
                    $latestTime = null;
                    
                    foreach ($stormJson as $entry) {
                        if (isset($entry['time_tag']) && isset($entry['kp'])) {
                            $entryTime = strtotime($entry['time_tag']);
                            if (!$latestTime || $entryTime > $latestTime) {
                                $latestTime = $entryTime;
                                $latestStorm = $entry;
                            }
                        }
                    }
                    
                    if ($latestStorm) {
                        // Extract G-scale from forecast if available
                        $gScale = null;
                        if (isset($latestStorm['kp'])) {
                            $kpVal = (float)$latestStorm['kp'];
                            if ($kpVal >= 9) $gScale = 'G5';
                            elseif ($kpVal >= 8) $gScale = 'G4';
                            elseif ($kpVal >= 7) $gScale = 'G3';
                            elseif ($kpVal >= 6) $gScale = 'G2';
                            elseif ($kpVal >= 5) $gScale = 'G1';
                        }
                        
                        $stormData = [
                            'geomagnetic_storm' => $gScale,
                            'solar_g_scale' => $gScale,
                            'kp_forecast' => isset($latestStorm['kp']) ? (float)$latestStorm['kp'] : null,
                            'storm_time' => isset($latestStorm['time_tag']) ? $latestStorm['time_tag'] : null
                        ];
                        
                        if ($stormData['storm_time'] && !$dataTimestamp) {
                            $dataTimestamp = toMySQLDateTime($stormData['storm_time']);
                        }
                    }
                }
            }
        } catch (Exception $e) {
            error_log("Error fetching geomagnetic storm: " . $e->getMessage());
        }
        
        // Fetch real-time solar wind data from NOAA SWPC
        $windUrl = 'https://services.swpc.noaa.gov/products/solar-wind/plasma-1-day.json';
        $windData = null;
        
        try {
            $windResponse = httpRequest($windUrl);
            if ($windResponse) {
                $windJson = parseJSON($windResponse);
                if (is_array($windJson) && count($windJson) > 0) {
                    // Get the most recent entry (last in array)
                    // Format: ['time_tag', 'density', 'speed', 'temperature']
                    $latestWind = end($windJson);
                    if (isset($latestWind[0]) && isset($latestWind[2]) && is_numeric($latestWind[2])) {
                        $windData = [
                            'solar_wind_speed' => (float)$latestWind[2],
                            'solar_wind_density' => isset($latestWind[1]) && is_numeric($latestWind[1]) ? (float)$latestWind[1] : null,
                            'wind_time' => $latestWind[0]
                        ];
                        if ($windData['wind_time'] && !$dataTimestamp) {
                            $dataTimestamp = toMySQLDateTime($windData['wind_time']);
                        }
                    }
                }
            }
        } catch (Exception $e) {
            error_log("Error fetching solar wind: " . $e->getMessage());
        }
        
        // Fetch real-time Bz component from NOAA SWPC
        $bzUrl = 'https://services.swpc.noaa.gov/products/solar-wind/mag-1-day.json';
        $bzData = null;
        
        try {
            $bzResponse = httpRequest($bzUrl);
            if ($bzResponse) {
                $bzJson = parseJSON($bzResponse);
                if (is_array($bzJson) && count($bzJson) > 0) {
                    // Get the most recent entry (last in array)
                    // Format: ['time_tag', 'bx_gsm', 'by_gsm', 'bz_gsm', 'bt']
                    $latestBz = end($bzJson);
                    if (isset($latestBz[0]) && isset($latestBz[3]) && is_numeric($latestBz[3])) {
                        $bzData = [
                            'bz_component' => (float)$latestBz[3],
                            'bt' => isset($latestBz[4]) && is_numeric($latestBz[4]) ? (float)$latestBz[4] : null,
                            'bz_time' => $latestBz[0]
                        ];
                        if ($bzData['bz_time'] && !$dataTimestamp) {
                            $dataTimestamp = toMySQLDateTime($bzData['bz_time']);
                        }
                    }
                }
            }
        } catch (Exception $e) {
            error_log("Error fetching Bz component: " . $e->getMessage());
        }
        
        // Fetch F10.7 cm radio flux from NOAA SWPC
        $f107Url = 'https://services.swpc.noaa.gov/json/f107_cm_flux.json';
        
        try {
            $f107Response = httpRequest($f107Url);
            if ($f107Response) {
                $f107Json = parseJSON($f107Response);
                if (is_array($f107Json) && count($f107Json) > 0) {
                    // Get the most recent entry (last in array)
                    // Format: [{"date": "YYYY-MM-DD", "flux": value, "flux_adj": value}, ...]
                    $latestF107 = end($f107Json);
                    if (is_array($latestF107) && isset($latestF107['flux']) && is_numeric($latestF107['flux'])) {
                        $f107Data = [
                            'f107_radio_flux' => (float)$latestF107['flux'],
                            'f107_time' => isset($latestF107['date']) ? $latestF107['date'] : null
                        ];
                        if ($f107Data['f107_time'] && !$dataTimestamp) {
                            // Convert date to datetime format (add noon time for daily value)
                            $f107Data['f107_time'] = $f107Data['f107_time'] . ' 12:00:00';
                            $dataTimestamp = toMySQLDateTime($f107Data['f107_time']);
                        }
                    }
                }
            }
        } catch (Exception $e) {
            error_log("Error fetching F10.7 flux: " . $e->getMessage());
        }
        
        // Save new data to database
        if ($kpData || $stormData || $windData || $bzData || $f107Data) {
            $saveTimestamp = $dataTimestamp ?: getCurrentUTC();
            
            $fieldsToSave = [];
            if ($kpData && $kpData['kp_index'] !== null) {
                $fieldsToSave['kp_index'] = $kpData['kp_index'];
            }
            if ($stormData) {
                if ($stormData['geomagnetic_storm']) {
                    $fieldsToSave['geomagnetic_storm'] = $stormData['geomagnetic_storm'];
                }
                if ($stormData['solar_g_scale']) {
                    $fieldsToSave['solar_g_scale'] = $stormData['solar_g_scale'];
                }
            }
            if ($windData) {
                if ($windData['solar_wind_speed'] !== null) {
                    $fieldsToSave['solar_wind_speed'] = $windData['solar_wind_speed'];
                }
                if ($windData['solar_wind_density'] !== null) {
                    $fieldsToSave['solar_wind_density'] = $windData['solar_wind_density'];
                }
            }
            if ($bzData) {
                if ($bzData['bz_component'] !== null) {
                    $fieldsToSave['bz_component'] = $bzData['bz_component'];
                }
                if ($bzData['bt'] !== null) {
                    $fieldsToSave['bt'] = $bzData['bt'];
                }
            }
            if ($f107Data) {
                if ($f107Data['f107_radio_flux'] !== null) {
                    $fieldsToSave['f107_radio_flux'] = $f107Data['f107_radio_flux'];
                }
            }
            
            if (!empty($fieldsToSave)) {
                // Use the saveEntry pattern from fetch_space_weather.php
                $stmt = $db->prepare("SELECT id FROM space_weather_conditions WHERE timestamp = ?");
                $stmt->execute([$saveTimestamp]);
                $existing = $stmt->fetch(PDO::FETCH_ASSOC);
                
                if ($existing) {
                    $setClauses = [];
                    $values = [];
                    foreach ($fieldsToSave as $column => $value) {
                        $setClauses[] = "{$column} = ?";
                        $values[] = $value;
                    }
                    $values[] = $saveTimestamp;
                    $sql = "UPDATE space_weather_conditions SET " . implode(', ', $setClauses) . " WHERE timestamp = ?";
                    $updateStmt = $db->prepare($sql);
                    $updateStmt->execute($values);
                } else {
                    $columns = array_merge(['timestamp'], array_keys($fieldsToSave));
                    $placeholders = array_fill(0, count($columns), '?');
                    $values = array_merge([$saveTimestamp], array_values($fieldsToSave));
                    $sql = sprintf(
                        "INSERT INTO space_weather_conditions (%s) VALUES (%s)",
                        implode(', ', $columns),
                        implode(', ', $placeholders)
                    );
                    $insertStmt = $db->prepare($sql);
                    $insertStmt->execute($values);
                }
            }
        }
    }
    
    // Combine data - use database if available, otherwise use fetched data
    $combinedData = [];
    
    if ($dbData) {
        $combinedData = $dbData;
        $dataTimestamp = $dbData['timestamp'];
        // Ensure f107_radio_flux and bt are included if they exist in DB
        if (isset($dbData['f107_radio_flux'])) {
            $combinedData['f107_radio_flux'] = $dbData['f107_radio_flux'];
        }
        if (isset($dbData['bt'])) {
            $combinedData['bt'] = $dbData['bt'];
        }
    } else {
        // Use fetched data
        if ($kpData && $kpData['kp_index'] !== null) {
            $combinedData['kp_index'] = $kpData['kp_index'];
        }
        if ($stormData) {
            if ($stormData['geomagnetic_storm']) {
                $combinedData['geomagnetic_storm'] = $stormData['geomagnetic_storm'];
            }
            if ($stormData['solar_g_scale']) {
                $combinedData['solar_g_scale'] = $stormData['solar_g_scale'];
            }
        }
        if ($windData && $windData['solar_wind_speed'] !== null) {
            $combinedData['solar_wind_speed'] = $windData['solar_wind_speed'];
        }
        if ($bzData && $bzData['bz_component'] !== null) {
            $combinedData['bz_component'] = $bzData['bz_component'];
        }
        if ($bzData && $bzData['bt'] !== null) {
            $combinedData['bt'] = $bzData['bt'];
        }
        if ($f107Data && $f107Data['f107_radio_flux'] !== null) {
            $combinedData['f107_radio_flux'] = $f107Data['f107_radio_flux'];
        }
    }
    
    // If we have KP but no storm level, derive it
    if (isset($combinedData['kp_index']) && !isset($combinedData['geomagnetic_storm']) && !isset($combinedData['solar_g_scale'])) {
        $kpVal = (float)$combinedData['kp_index'];
        if ($kpVal >= 9) $combinedData['geomagnetic_storm'] = 'G5';
        elseif ($kpVal >= 8) $combinedData['geomagnetic_storm'] = 'G4';
        elseif ($kpVal >= 7) $combinedData['geomagnetic_storm'] = 'G3';
        elseif ($kpVal >= 6) $combinedData['geomagnetic_storm'] = 'G2';
        elseif ($kpVal >= 5) $combinedData['geomagnetic_storm'] = 'G1';
    }
    
    // Add timestamp to response
    if ($dataTimestamp) {
        $combinedData['data_timestamp'] = $dataTimestamp;
    } elseif (isset($combinedData['timestamp'])) {
        $combinedData['data_timestamp'] = $combinedData['timestamp'];
    }
    
    if (!empty($combinedData)) {
        $result['success'] = true;
        $result['data'] = $combinedData;
    } else {
        $result['error'] = 'No data available';
    }
    
    echo json_encode($result);
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage(),
        'data' => null
    ]);
}


<?php
/**
 * API Endpoint: Get Visible Comets
 * Returns list of currently visible comets with ephemeris data
 * Fetches real-time data from COBS API if database is stale
 */

header('Content-Type: application/json');
require_once __DIR__ . '/../includes/functions.php';

$db = getDB();

try {
    $limit = isset($_GET['limit']) ? (int)$_GET['limit'] : 20;
    $forceRefresh = isset($_GET['refresh']) && $_GET['refresh'] === 'true';
    
    // First, try to get comets from database
    $comets = [];
    $dbStale = false;
    
    if (!$forceRefresh) {
        // Get visible comets - try recently updated first, expand to 30 days if needed
        // Exclude 3I/ATLAS since it has its own dedicated card
        $stmt = $db->prepare("
            SELECT * FROM comets 
            WHERE updated_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
              AND designation != '3I/ATLAS'
              AND designation NOT LIKE '3I/%'
            ORDER BY updated_at DESC, perihelion_time DESC
            LIMIT ?
        ");
        $stmt->execute([$limit]);
        $comets = $stmt->fetchAll();
        
        // Check if database is stale (no recent updates)
        if (count($comets) === 0) {
            $dbStale = true;
            // Get any comets if database is stale
            $stmt = $db->prepare("
                SELECT * FROM comets 
                ORDER BY updated_at DESC
                LIMIT ?
            ");
            $stmt->execute([$limit]);
            $comets = $stmt->fetchAll();
        } else {
            // Check if we have enough comets
            if (count($comets) < $limit) {
                $remaining = $limit - count($comets);
                $ids = array_map(function($c) { return (int)$c['id']; }, $comets);
                if (count($ids) > 0) {
                    $placeholders = implode(',', array_fill(0, count($ids), '?'));
                    $stmt = $db->prepare("
                        SELECT * FROM comets 
                        WHERE id NOT IN ($placeholders)
                          AND designation != '3I/ATLAS'
                          AND designation NOT LIKE '3I/%'
                        ORDER BY updated_at DESC
                        LIMIT ?
                    ");
                    $params = array_merge($ids, [$remaining]);
                    $stmt->execute($params);
                } else {
                    $stmt = $db->prepare("
                        SELECT * FROM comets 
                        WHERE designation != '3I/ATLAS'
                          AND designation NOT LIKE '3I/%'
                        ORDER BY updated_at DESC 
                        LIMIT ?
                    ");
                    $stmt->execute([$remaining]);
                }
                $moreComets = $stmt->fetchAll();
                $comets = array_merge($comets, $moreComets);
            }
        }
    } else {
        $dbStale = true;
        // Get any comets for force refresh (exclude 3I/ATLAS)
        $stmt = $db->prepare("
            SELECT * FROM comets 
            WHERE designation != '3I/ATLAS'
              AND designation NOT LIKE '3I/%'
            ORDER BY updated_at DESC 
            LIMIT ?
        ");
        $stmt->execute([$limit]);
        $comets = $stmt->fetchAll();
    }
    
    // If database is stale or force refresh, fetch real-time from COBS API
    if ($dbStale || $forceRefresh || count($comets) < 3) {
        $cobsComets = fetchCometsFromCOBS($limit);
        
        // Merge with database comets, prioritizing COBS data
        $cometMap = [];
        foreach ($comets as $comet) {
            $key = strtolower(trim($comet['designation'] ?? $comet['name'] ?? ''));
            if ($key) {
                $cometMap[$key] = $comet;
            }
        }
        
        // Add/update with COBS data
        foreach ($cobsComets as $cobsComet) {
            $key = strtolower(trim($cobsComet['designation'] ?? $cobsComet['name'] ?? ''));
            if ($key) {
                // Update existing or add new
                if (isset($cometMap[$key])) {
                    // Merge COBS data into existing
                    $cometMap[$key] = array_merge($cometMap[$key], $cobsComet);
                } else {
                    $cometMap[$key] = $cobsComet;
                }
            }
        }
        
        $comets = array_values($cometMap);
        
        // Limit to requested number
        $comets = array_slice($comets, 0, $limit);
    }
    
    // For each comet, get recent ephemeris data and current position
    $result = [];
    foreach ($comets as $comet) {
        $cometId = isset($comet['id']) ? $comet['id'] : null;
        
        // Try to get ephemeris from database if we have a comet ID
        $ephemeris = [];
        $currentEphemeris = null;
        
        if ($cometId) {
            $startDate = date('Y-m-d', strtotime('-7 days'));
            $endDate = date('Y-m-d', strtotime('+7 days'));
            
            $ephemerisStmt = $db->prepare("
                SELECT * FROM comet_ephemeris 
                WHERE comet_id = ? AND date_utc >= ? AND date_utc <= ?
                ORDER BY date_utc DESC
                LIMIT 5
            ");
            $ephemerisStmt->execute([$cometId, $startDate, $endDate]);
            $ephemeris = $ephemerisStmt->fetchAll();
            
            // Get most recent ephemeris entry for current position
            $currentEphStmt = $db->prepare("
                SELECT * FROM comet_ephemeris 
                WHERE comet_id = ? AND date_utc <= NOW()
                ORDER BY date_utc DESC
                LIMIT 1
            ");
            $currentEphStmt->execute([$cometId]);
            $currentEphemeris = $currentEphStmt->fetch();
        }
        
        // If no ephemeris from database, try to get from COBS data
        if (empty($ephemeris) && isset($comet['current_ephemeris'])) {
            $currentEphemeris = $comet['current_ephemeris'];
        }
        if (empty($ephemeris) && isset($comet['recent_ephemeris'])) {
            $ephemeris = $comet['recent_ephemeris'];
        }
        
        // If still no ephemeris but we have orbital elements, generate it on-the-fly
        if (empty($ephemeris) && $cometId && 
            isset($comet['perihelion_distance']) && $comet['perihelion_distance'] > 0) {
            require_once __DIR__ . '/../includes/jpl_horizons.php';
            
            $orbital_elements = [
                'perihelion_distance' => $comet['perihelion_distance'] ?? null,
                'eccentricity' => $comet['eccentricity'] ?? 0.99,
                'inclination' => $comet['inclination'] ?? 0,
                'argument_of_perihelion' => $comet['argument_of_perihelion'] ?? 180,
                'longitude_ascending_node' => $comet['longitude_ascending_node'] ?? 90,
                'perihelion_time' => $comet['perihelion_time'] ?? date('Y-m-d H:i:s'),
                'absolute_magnitude' => $comet['absolute_magnitude'] ?? 10,
            ];
            
            if ($orbital_elements['perihelion_distance']) {
                $generated_ephemeris = generateEphemerisFromOrbitalElements($orbital_elements, 7, 7);
                
                if ($generated_ephemeris && !empty($generated_ephemeris)) {
                    // Store in database for future use
                    foreach (array_slice($generated_ephemeris, 0, 14) as $eph) {
                        $stmt = $db->prepare("SELECT id FROM comet_ephemeris WHERE comet_id = ? AND date_utc = ?");
                        $stmt->execute([$cometId, $eph['date_utc']]);
                        if (!$stmt->fetch()) {
                            $stmt = $db->prepare("
                                INSERT INTO comet_ephemeris (comet_id, date_utc, ra, `dec`, magnitude, delta, r)
                                VALUES (?, ?, ?, ?, ?, ?, ?)
                            ");
                            $stmt->execute([
                                $cometId,
                                $eph['date_utc'],
                                $eph['ra'],
                                $eph['dec'],
                                $eph['magnitude'] ?? null,
                                $eph['delta'] ?? null,
                                $eph['r'] ?? null
                            ]);
                        }
                    }
                    
                    // Get current ephemeris
                    $now = time();
                    foreach ($generated_ephemeris as $eph) {
                        if (strtotime($eph['date_utc']) <= $now) {
                            $currentEphemeris = $eph;
                        }
                    }
                    
                    $ephemeris = array_slice($generated_ephemeris, -5); // Last 5 entries
                }
            }
        }
        
        $cometData = $comet;
        $cometData['recent_ephemeris'] = $ephemeris;
        $cometData['current_ephemeris'] = $currentEphemeris;
        $result[] = $cometData;
    }
    
    echo json_encode([
        'success' => true,
        'data' => $result,
        'source' => $dbStale || $forceRefresh ? 'cobs_api' : 'database'
    ]);
    
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage()
    ]);
}

/**
 * Fetch visible comets from COBS API
 */
function fetchCometsFromCOBS($limit = 20) {
    $comets = [];
    
    try {
        // Fetch from COBS Comet List API - get currently observed comets
        // Filter by: currently observed, magnitude limit 20 (visible with telescopes)
        $apiUrl = "https://cobs.si/api/comet_list.api?is-observed=1&cur-mag=20&limit=" . ($limit * 2);
        
        $response = httpRequest($apiUrl, [
            'timeout' => 10,
            'user_agent' => 'Mozilla/5.0 (compatible; SolarDamageReport/1.0)'
        ]);
        
        if ($response) {
            $data = json_decode($response, true);
            
            // COBS API might return data in different formats
            $cometList = null;
            if (isset($data['data']) && is_array($data['data'])) {
                $cometList = $data['data'];
            } elseif (isset($data['comets']) && is_array($data['comets'])) {
                $cometList = $data['comets'];
            } elseif (is_array($data) && count($data) > 0) {
                $cometList = $data;
            }
            
            if ($cometList) {
                foreach ($cometList as $item) {
                    if (count($comets) >= $limit) break;
                    
                    // Try multiple field names for designation
                    $designation = $item['des'] ?? $item['designation'] ?? $item['comet_des'] ?? '';
                    $name = $item['name'] ?? $item['full_name'] ?? $item['comet_name'] ?? $designation;
                    $cobsId = $item['id'] ?? $item['cobs_id'] ?? $item['comet_id'] ?? null;
                    
                    // Skip if no designation
                    if (empty($designation)) continue;
                    
                    // Build COBS URL
                    $sourceUrl = null;
                    if ($cobsId) {
                        $sourceUrl = "https://www.cobs.si/comet/{$cobsId}/";
                    } else {
                        // Try to search for it
                        $sourceUrl = "https://www.cobs.si/search/?q=" . urlencode($designation);
                    }
                    
                    $comet = [
                        'designation' => $designation,
                        'name' => $name,
                        'source_url' => $sourceUrl,
                        'cobs_id' => $cobsId,
                        'updated_at' => date('Y-m-d H:i:s')
                    ];
                    
                    // Add magnitude if available (try multiple field names)
                    $mag = $item['cur-mag'] ?? $item['magnitude'] ?? $item['mag'] ?? $item['H'] ?? null;
                    if ($mag !== null) {
                        $comet['absolute_magnitude'] = floatval($mag);
                    }
                    
                    // Add current ephemeris if available
                    $ra = $item['ra'] ?? $item['RA'] ?? null;
                    $dec = $item['dec'] ?? $item['Dec'] ?? $item['DEC'] ?? null;
                    if ($ra !== null && $dec !== null) {
                        $comet['current_ephemeris'] = [
                            'ra' => floatval($ra),
                            'dec' => floatval($dec),
                            'magnitude' => $mag !== null ? floatval($mag) : null,
                            'delta' => isset($item['delta']) ? floatval($item['delta']) : (isset($item['Delta']) ? floatval($item['Delta']) : null),
                            'date_utc' => date('Y-m-d H:i:s')
                        ];
                    }
                    
                    // Add orbital elements if available (try multiple field names)
                    if (isset($item['q']) || isset($item['perihelion'])) {
                        $comet['perihelion_distance'] = floatval($item['q'] ?? $item['perihelion'] ?? 0);
                    }
                    if (isset($item['e']) || isset($item['eccentricity'])) {
                        $comet['eccentricity'] = floatval($item['e'] ?? $item['eccentricity'] ?? 0);
                    }
                    if (isset($item['i']) || isset($item['inclination'])) {
                        $comet['inclination'] = floatval($item['i'] ?? $item['inclination'] ?? 0);
                    }
                    if (isset($item['period']) || isset($item['orbital_period'])) {
                        $comet['orbital_period'] = floatval($item['period'] ?? $item['orbital_period'] ?? 0);
                    }
                    
                    $comets[] = $comet;
                }
            }
        }
    } catch (Exception $e) {
        error_log("Error fetching from COBS API: " . $e->getMessage());
    }
    
    // If COBS API fails, try to fetch specific known comets from 2025
    if (empty($comets)) {
        $knownComets2025 = [
            'C/2025 T1 (ATLAS)' => 'C/2025 T1',
            'C/2025 R2' => 'C/2025 R2',
            'C/2025 A6' => 'C/2025 A6'
        ];
        
        foreach ($knownComets2025 as $name => $designation) {
            if (count($comets) >= $limit) break;
            
            // Try to fetch individual comet data
            $cometData = fetchCometFromCOBS($designation);
            if ($cometData) {
                $comets[] = $cometData;
            } else {
                // Add placeholder if we can't fetch
                $comets[] = [
                    'designation' => $designation,
                    'name' => $name,
                    'source_url' => "https://www.cobs.si/search/?q=" . urlencode($designation),
                    'updated_at' => date('Y-m-d H:i:s')
                ];
            }
        }
    }
    
    return $comets;
}

/**
 * Fetch individual comet data from COBS
 */
function fetchCometFromCOBS($designation) {
    try {
        // Try COBS comet API
        $apiUrl = "https://cobs.si/api/comet.api?des=" . urlencode($designation);
        $response = httpRequest($apiUrl);
        
        if ($response) {
            $data = json_decode($response, true);
            
            if (isset($data['data']) && is_array($data['data']) && count($data['data']) > 0) {
                $item = $data['data'][0];
                
                $cobsId = $item['id'] ?? null;
                $name = $item['name'] ?? $item['full_name'] ?? $designation;
                
                $comet = [
                    'designation' => $designation,
                    'name' => $name,
                    'source_url' => $cobsId ? "https://www.cobs.si/comet/{$cobsId}/" : "https://www.cobs.si/search/?q=" . urlencode($designation),
                    'cobs_id' => $cobsId,
                    'updated_at' => date('Y-m-d H:i:s')
                ];
                
                // Add orbital elements
                if (isset($item['q'])) $comet['perihelion_distance'] = floatval($item['q']);
                if (isset($item['e'])) $comet['eccentricity'] = floatval($item['e']);
                if (isset($item['i'])) $comet['inclination'] = floatval($item['i']);
                if (isset($item['period'])) $comet['orbital_period'] = floatval($item['period']);
                if (isset($item['H'])) $comet['absolute_magnitude'] = floatval($item['H']);
                
                return $comet;
            }
        }
    } catch (Exception $e) {
        error_log("Error fetching comet {$designation} from COBS: " . $e->getMessage());
    }
    
    return null;
}


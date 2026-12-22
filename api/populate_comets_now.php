<?php
/**
 * Web-accessible endpoint to populate comet data immediately
 * Can be called from browser or via AJAX
 */

header('Content-Type: application/json');
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/jpl_horizons.php';

$db = getDB();
$results = [];

try {
    // Known comets with estimated data
    // Note: C/2025 T1 is NOT the same as 3I/ATLAS (interstellar comet)
    $known_comets = [
        [
            'designation' => 'C/2025 T1',
            'name' => 'Comet C/2025 T1 (ATLAS)',
            'perihelion_distance' => 1.109,
            'eccentricity' => 0.9997,
            'inclination' => 45.0,
            'absolute_magnitude' => 9.5,
            'perihelion_time' => '2025-12-15 00:00:00',
        ],
        [
            'designation' => 'C/2025 R2',
            'name' => 'Comet C/2025 R2',
            'perihelion_distance' => 1.2,
            'eccentricity' => 0.98,
            'inclination' => 30.0,
            'absolute_magnitude' => 10.0,
            'perihelion_time' => '2025-11-20 00:00:00',
        ],
        [
            'designation' => 'C/2025 A6',
            'name' => 'Comet C/2025 A6 (Lemmon)',
            'perihelion_distance' => 0.53,
            'eccentricity' => 0.99,
            'inclination' => 25.0,
            'absolute_magnitude' => 4.0,
            'perihelion_time' => '2025-11-08 00:00:00',
        ],
    ];
    
    $timestamp = date('Y-m-d H:i:s');
    
    foreach ($known_comets as $data) {
        // Find existing comet - match by exact designation first
        // C/2025 T1 is NOT the same as 3I/ATLAS, so we need to be specific
        $stmt = $db->prepare("
            SELECT id FROM comets 
            WHERE designation = ?
            LIMIT 1
        ");
        $stmt->execute([$data['designation']]);
        $existing = $stmt->fetch();
        
        // If not found by exact match, try name match but exclude 3I/ATLAS
        // Only do this if we're NOT looking for 3I/ATLAS itself
        if (!$existing && $data['designation'] !== '3I/ATLAS' && strpos($data['designation'], '3I/') !== 0) {
            $stmt = $db->prepare("
                SELECT id FROM comets 
                WHERE name LIKE ?
                  AND designation != '3I/ATLAS'
                  AND designation NOT LIKE '3I/%'
                LIMIT 1
            ");
            $stmt->execute(['%' . $data['designation'] . '%']);
            $existing = $stmt->fetch();
        }
        
        if ($existing) {
            $comet_id = $existing['id'];
            
            // Update with orbital elements
            $stmt = $db->prepare("
                UPDATE comets SET
                    name = ?,
                    perihelion_distance = ?,
                    eccentricity = ?,
                    inclination = ?,
                    absolute_magnitude = ?,
                    perihelion_time = ?,
                    updated_at = ?
                WHERE id = ?
            ");
            $stmt->execute([
                $data['name'],
                $data['perihelion_distance'],
                $data['eccentricity'],
                $data['inclination'],
                $data['absolute_magnitude'],
                $data['perihelion_time'],
                $timestamp,
                $comet_id
            ]);
            
            // Generate ephemeris
            $orbital_elements = [
                'perihelion_distance' => $data['perihelion_distance'],
                'eccentricity' => $data['eccentricity'],
                'inclination' => $data['inclination'],
                'argument_of_perihelion' => 180.0,
                'longitude_ascending_node' => 90.0,
                'perihelion_time' => $data['perihelion_time'],
                'absolute_magnitude' => $data['absolute_magnitude'],
            ];
            
            $generated_ephemeris = generateEphemerisFromOrbitalElements($orbital_elements, 30, 60);
            
            $stored = 0;
            if ($generated_ephemeris && !empty($generated_ephemeris)) {
                foreach ($generated_ephemeris as $eph) {
                    $stmt = $db->prepare("SELECT id FROM comet_ephemeris WHERE comet_id = ? AND date_utc = ?");
                    $stmt->execute([$comet_id, $eph['date_utc']]);
                    if (!$stmt->fetch()) {
                        $stmt = $db->prepare("
                            INSERT INTO comet_ephemeris (comet_id, date_utc, ra, `dec`, magnitude, delta, r)
                            VALUES (?, ?, ?, ?, ?, ?, ?)
                        ");
                        $stmt->execute([
                            $comet_id,
                            $eph['date_utc'],
                            $eph['ra'],
                            $eph['dec'],
                            $eph['magnitude'] ?? null,
                            $eph['delta'] ?? null,
                            $eph['r'] ?? null
                        ]);
                        $stored++;
                    }
                }
            }
            
            $results[] = [
                'designation' => $data['designation'],
                'status' => 'updated',
                'ephemeris_stored' => $stored
            ];
        } else {
            // Comet not found - create it
            // Only skip if this IS actually 3I/ATLAS
            if ($data['designation'] === '3I/ATLAS' || strpos($data['designation'], '3I/') === 0) {
                $results[] = [
                    'designation' => $data['designation'],
                    'status' => 'skipped_3I_ATLAS',
                    'message' => '3I/ATLAS has its own dedicated card and should not be in visible comets'
                ];
                continue; // Skip to next comet
            }
            
            // Create new comet record for C/2025 T1 or other comets
            $stmt = $db->prepare("
                INSERT INTO comets (
                    designation, name, perihelion_distance, eccentricity, inclination,
                    absolute_magnitude, perihelion_time, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
            ");
            $stmt->execute([
                $data['designation'],
                $data['name'],
                $data['perihelion_distance'],
                $data['eccentricity'],
                $data['inclination'],
                $data['absolute_magnitude'],
                $data['perihelion_time']
            ]);
            
            $comet_id = $db->lastInsertId();
            
            // Generate ephemeris
            $orbital_elements = [
                'perihelion_distance' => $data['perihelion_distance'],
                'eccentricity' => $data['eccentricity'],
                'inclination' => $data['inclination'],
                'argument_of_perihelion' => 180.0,
                'longitude_ascending_node' => 90.0,
                'perihelion_time' => $data['perihelion_time'],
                'absolute_magnitude' => $data['absolute_magnitude'],
            ];
            
            $generated_ephemeris = generateEphemerisFromOrbitalElements($orbital_elements, 30, 60);
            
            $stored = 0;
            if ($generated_ephemeris && !empty($generated_ephemeris)) {
                foreach ($generated_ephemeris as $eph) {
                    $stmt = $db->prepare("SELECT id FROM comet_ephemeris WHERE comet_id = ? AND date_utc = ?");
                    $stmt->execute([$comet_id, $eph['date_utc']]);
                    if (!$stmt->fetch()) {
                        $stmt = $db->prepare("
                            INSERT INTO comet_ephemeris (comet_id, date_utc, ra, `dec`, magnitude, delta, r)
                            VALUES (?, ?, ?, ?, ?, ?, ?)
                        ");
                        $stmt->execute([
                            $comet_id,
                            $eph['date_utc'],
                            $eph['ra'],
                            $eph['dec'],
                            $eph['magnitude'] ?? null,
                            $eph['delta'] ?? null,
                            $eph['r'] ?? null
                        ]);
                        $stored++;
                    }
                }
            }
            
            $results[] = [
                'designation' => $data['designation'],
                'status' => 'created',
                'ephemeris_stored' => $stored
            ];
        }
    }
    
    echo json_encode([
        'success' => true,
        'message' => 'Comet data populated',
        'results' => $results
    ]);
    
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage()
    ]);
}

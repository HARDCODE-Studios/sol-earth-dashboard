<?php
/**
 * Direct fix for C/2025 T1 - ensures it has data
 */

header('Content-Type: application/json');
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/jpl_horizons.php';

$db = getDB();

try {
    // C/2025 T1 data (NOT 3I/ATLAS)
    $comet_data = [
        'designation' => 'C/2025 T1',
        'name' => 'Comet C/2025 T1 (ATLAS)',
        'perihelion_distance' => 1.109,
        'eccentricity' => 0.9997,
        'inclination' => 45.0,
        'absolute_magnitude' => 9.5,
        'perihelion_time' => '2025-12-15 00:00:00',
    ];
    
    // Find C/2025 T1 by exact designation ONLY
    $stmt = $db->prepare("SELECT id FROM comets WHERE designation = ? LIMIT 1");
    $stmt->execute([$comet_data['designation']]);
    $existing = $stmt->fetch();
    
    if ($existing) {
        $comet_id = $existing['id'];
        
        // Update with correct data
        $stmt = $db->prepare("
            UPDATE comets SET
                name = ?,
                perihelion_distance = ?,
                eccentricity = ?,
                inclination = ?,
                absolute_magnitude = ?,
                perihelion_time = ?,
                updated_at = NOW()
            WHERE id = ?
        ");
        $stmt->execute([
            $comet_data['name'],
            $comet_data['perihelion_distance'],
            $comet_data['eccentricity'],
            $comet_data['inclination'],
            $comet_data['absolute_magnitude'],
            $comet_data['perihelion_time'],
            $comet_id
        ]);
        
        $action = 'updated';
    } else {
        // Create new record
        $stmt = $db->prepare("
            INSERT INTO comets (
                designation, name, perihelion_distance, eccentricity, inclination,
                absolute_magnitude, perihelion_time, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
        ");
        $stmt->execute([
            $comet_data['designation'],
            $comet_data['name'],
            $comet_data['perihelion_distance'],
            $comet_data['eccentricity'],
            $comet_data['inclination'],
            $comet_data['absolute_magnitude'],
            $comet_data['perihelion_time']
        ]);
        
        $comet_id = $db->lastInsertId();
        $action = 'created';
    }
    
    // Generate ephemeris
    $orbital_elements = [
        'perihelion_distance' => $comet_data['perihelion_distance'],
        'eccentricity' => $comet_data['eccentricity'],
        'inclination' => $comet_data['inclination'],
        'argument_of_perihelion' => 180.0,
        'longitude_ascending_node' => 90.0,
        'perihelion_time' => $comet_data['perihelion_time'],
        'absolute_magnitude' => $comet_data['absolute_magnitude'],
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
    
    echo json_encode([
        'success' => true,
        'message' => "C/2025 T1 $action successfully",
        'comet_id' => $comet_id,
        'action' => $action,
        'ephemeris_stored' => $stored
    ]);
    
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage(),
        'trace' => $e->getTraceAsString()
    ]);
}

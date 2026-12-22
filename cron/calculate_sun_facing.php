<?php
/**
 * Calculate Sun-Facing Status for Existing Earthquakes
 * Can be run to update sun-facing calculations for earthquakes that don't have them
 */

require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/solar_calculations.php';

$config = getConfig();
$db = getDB();

logMessage("Starting sun-facing calculation update");

try {
    // Find earthquakes without sun-facing calculations
    $stmt = $db->query("
        SELECT id, latitude, longitude, event_time 
        FROM earthquakes 
        WHERE (sun_facing_daylight IS NULL OR sun_facing_subsolar IS NULL)
        AND latitude IS NOT NULL 
        AND longitude IS NOT NULL 
        AND event_time IS NOT NULL
        ORDER BY event_time DESC
        LIMIT 1000
    ");
    
    $earthquakes = $stmt->fetchAll();
    $updated = 0;
    $failed = 0;
    
    logMessage("Found " . count($earthquakes) . " earthquakes to update");
    
    foreach ($earthquakes as $eq) {
        $sun_facing_data = calculateSunFacingForEarthquake(
            $eq['latitude'],
            $eq['longitude'],
            $eq['event_time'],
            $config['subsolar_threshold']
        );
        
        if ($sun_facing_data) {
            $update_stmt = $db->prepare("
                UPDATE earthquakes SET
                    sun_facing_daylight = ?,
                    sun_facing_subsolar = ?,
                    subsolar_distance = ?,
                    solar_elevation = ?
                WHERE id = ?
            ");
            
            $update_stmt->execute([
                $sun_facing_data['sun_facing_daylight'],
                $sun_facing_data['sun_facing_subsolar'],
                $sun_facing_data['subsolar_distance'],
                $sun_facing_data['solar_elevation'],
                $eq['id']
            ]);
            
            $updated++;
        } else {
            $failed++;
        }
    }
    
    logMessage("Sun-facing calculation complete: $updated updated, $failed failed");
    
} catch (Exception $e) {
    logMessage("Error calculating sun-facing: " . $e->getMessage(), 'ERROR');
    exit(1);
}


<?php
/**
 * Fetch Ephemeris Data for Visible Comets
 * Updates ephemeris data for all visible comets using JPL Horizons or local calculation
 */

require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/jpl_horizons.php';

$config = getConfig();
$db = getDB();

logMessage("Starting ephemeris update for visible comets");

try {
    $timestamp = getCurrentUTC();
    $updated = 0;
    $failed = 0;
    
    // Get all comets that have been updated in the last 60 days or have no ephemeris
    $stmt = $db->prepare("
        SELECT c.*, 
               (SELECT COUNT(*) FROM comet_ephemeris ce WHERE ce.comet_id = c.id 
                AND ce.date_utc >= DATE_SUB(NOW(), INTERVAL 14 DAY)) as recent_ephemeris_count
        FROM comets c
        WHERE c.updated_at >= DATE_SUB(NOW(), INTERVAL 60 DAY)
           OR c.id NOT IN (SELECT DISTINCT comet_id FROM comet_ephemeris)
        ORDER BY c.updated_at DESC
        LIMIT 30
    ");
    $stmt->execute();
    $comets = $stmt->fetchAll();
    
    logMessage("Found " . count($comets) . " comets to update ephemeris for");
    
    foreach ($comets as $comet) {
        $comet_id = $comet['id'];
        $designation = $comet['designation'];
        $comet_name = $comet['name'];
        
        logMessage("Updating ephemeris for: $comet_name ($designation)");
        
        // Check if we need ephemeris data
        $needs_ephemeris = true;
        $recent_count = intval($comet['recent_ephemeris_count'] ?? 0);
        
        // If we have recent ephemeris (within 14 days), check if it's up to date
        if ($recent_count > 0) {
            $stmt = $db->prepare("
                SELECT MAX(date_utc) as max_date 
                FROM comet_ephemeris 
                WHERE comet_id = ? AND date_utc > NOW()
            ");
            $stmt->execute([$comet_id]);
            $future_eph = $stmt->fetch();
            
            // If we have ephemeris extending at least 7 days into the future, skip
            if ($future_eph && $future_eph['max_date']) {
                $max_date = strtotime($future_eph['max_date']);
                $days_ahead = ($max_date - time()) / (24 * 60 * 60);
                if ($days_ahead >= 7) {
                    logMessage("Comet $comet_name already has ephemeris extending $days_ahead days ahead, skipping");
                    continue;
                }
            }
        }
        
        // Prepare orbital elements
        $orbital_elements = [
            'perihelion_distance' => $comet['perihelion_distance'],
            'eccentricity' => $comet['eccentricity'],
            'inclination' => $comet['inclination'],
            'argument_of_perihelion' => $comet['argument_of_perihelion'],
            'longitude_ascending_node' => $comet['longitude_ascending_node'],
            'perihelion_time' => $comet['perihelion_time'],
            'orbital_period' => $comet['orbital_period'],
            'absolute_magnitude' => $comet['absolute_magnitude'],
            'semi_major_axis' => $comet['semi_major_axis'],
        ];
        
        // Calculate date range: 30 days back, 60 days forward
        $start_date = date('Y-m-d', strtotime('-30 days'));
        $end_date = date('Y-m-d', strtotime('+60 days'));
        
        $ephemeris_data = [];
        
        // Method 1: Try JPL Horizons API first (most accurate)
        if (!empty($designation) && $designation !== 'N/A' && strlen($designation) > 3) {
            logMessage("Attempting JPL Horizons API for $designation");
            $jpl_ephemeris = fetchJPLHorizonsEphemeris($designation, $start_date, $end_date);
            
            if ($jpl_ephemeris && !empty($jpl_ephemeris)) {
                logMessage("Got " . count($jpl_ephemeris) . " ephemeris points from JPL Horizons");
                $ephemeris_data = $jpl_ephemeris;
            }
        }
        
        // Method 2: Fallback to local calculation from orbital elements
        if (empty($ephemeris_data) && !empty($orbital_elements['perihelion_distance']) && 
            !empty($orbital_elements['eccentricity'])) {
            logMessage("Falling back to local ephemeris calculation");
            $generated_ephemeris = generateEphemerisFromOrbitalElements($orbital_elements, 30, 60);
            
            if ($generated_ephemeris && !empty($generated_ephemeris)) {
                logMessage("Generated " . count($generated_ephemeris) . " ephemeris points locally");
                $ephemeris_data = $generated_ephemeris;
            }
        }
        
        // Store ephemeris data
        if (!empty($ephemeris_data)) {
            $stored = 0;
            foreach ($ephemeris_data as $eph) {
                if (empty($eph['date_utc']) || empty($eph['ra']) || empty($eph['dec'])) {
                    continue;
                }
                
                // Check if this ephemeris entry already exists
                $stmt = $db->prepare("
                    SELECT id FROM comet_ephemeris 
                    WHERE comet_id = ? AND date_utc = ?
                    LIMIT 1
                ");
                $stmt->execute([$comet_id, $eph['date_utc']]);
                $existing = $stmt->fetch();
                
                if ($existing) {
                    // Update existing entry
                    $stmt = $db->prepare("
                        UPDATE comet_ephemeris SET
                            ra = ?,
                            `dec` = ?,
                            magnitude = ?,
                            delta = ?,
                            r = ?
                        WHERE id = ?
                    ");
                    $stmt->execute([
                        $eph['ra'],
                        $eph['dec'],
                        $eph['magnitude'] ?? null,
                        $eph['delta'] ?? null,
                        $eph['r'] ?? null,
                        $existing['id']
                    ]);
                } else {
                    // Insert new entry
                    $stmt = $db->prepare("
                        INSERT INTO comet_ephemeris (
                            comet_id, date_utc, ra, `dec`, magnitude, delta, r
                        ) VALUES (?, ?, ?, ?, ?, ?, ?)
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
                }
                $stored++;
            }
            
            logMessage("Stored $stored ephemeris entries for $comet_name");
            $updated++;
        } else {
            logMessage("Failed to generate ephemeris for $comet_name - missing orbital elements or designation", 'WARNING');
            $failed++;
        }
        
        // Small delay between comets
        usleep(200000); // 0.2 second delay
    }
    
    logMessage("Ephemeris update complete: $updated comets updated, $failed failed");
    exit(0);
    
} catch (Exception $e) {
    logMessage("Error updating comet ephemeris: " . $e->getMessage(), 'ERROR');
    logMessage("Stack trace: " . $e->getTraceAsString(), 'ERROR');
    exit(1);
}

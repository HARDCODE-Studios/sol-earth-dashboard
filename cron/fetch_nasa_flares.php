<?php
/**
 * Fetch Solar Flares from NASA DONKI API (Alternative Source)
 * This provides a backup source for solar flare data
 */

require_once __DIR__ . '/../includes/functions.php';

$db = getDB();

logMessage("Starting NASA DONKI solar flare fetch");

try {
    $inserted = 0;
    
    // NASA DONKI API for flares
    // Note: This requires an API key, but we can try without it first
    $donki_url = 'https://api.nasa.gov/DONKI/FLR?startDate=' . date('Y-m-d', strtotime('-30 days')) . '&endDate=' . date('Y-m-d') . '&api_key=DEMO_KEY';
    
    logMessage("Fetching from NASA DONKI: $donki_url");
    $response = httpRequest($donki_url);
    
    if ($response) {
        $data = parseJSON($response);
        if ($data && is_array($data)) {
            foreach ($data as $flare) {
                if (!isset($flare['beginTime'], $flare['peakTime'])) continue;
                
                $start_time = toMySQLDateTime($flare['beginTime']);
                $peak_time = toMySQLDateTime($flare['peakTime']);
                $end_time = isset($flare['endTime']) ? toMySQLDateTime($flare['endTime']) : null;
                $intensity = $flare['classType'] ?? null;
                $location = isset($flare['activeRegionNum']) ? 'AR ' . $flare['activeRegionNum'] : null;
                
                if ($start_time && $peak_time && $intensity) {
                    // Check if exists
                    $stmt = $db->prepare("
                        SELECT id FROM solar_events 
                        WHERE event_type = 'solar_flare' 
                        AND start_time = ? 
                        AND peak_time = ?
                        LIMIT 1
                    ");
                    $stmt->execute([$start_time, $peak_time]);
                    $existing = $stmt->fetch();
                    
                    if (!$existing) {
                        $description = json_encode($flare);
                        $stmt = $db->prepare("
                            INSERT INTO solar_events (event_type, start_time, peak_time, end_time, intensity, location, description, source)
                            VALUES ('solar_flare', ?, ?, ?, ?, ?, ?, 'nasa_donki')
                        ");
                        $stmt->execute([$start_time, $peak_time, $end_time, $intensity, $location, $description]);
                        $inserted++;
                    }
                }
            }
            logMessage("NASA DONKI fetch complete: $inserted inserted");
        } else {
            logMessage("NASA DONKI returned no data or invalid format", 'WARNING');
        }
    } else {
        logMessage("Failed to fetch from NASA DONKI", 'WARNING');
    }
    
} catch (Exception $e) {
    logMessage("Error fetching NASA DONKI data: " . $e->getMessage(), 'ERROR');
    exit(1);
}


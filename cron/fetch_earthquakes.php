<?php
/**
 * Fetch Earthquake Data from USGS API
 * Runs every 5 minutes via cron
 */

require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/solar_calculations.php';

/**
 * Process earthquake features and insert/update in database
 * Returns array [inserted, updated, skipped]
 */
function processEarthquakeFeatures($features, $db, $config) {
    $inserted = 0;
    $updated = 0;
    $skipped = 0;
    
    foreach ($features as $feature) {
        if (!isset($feature['id'], $feature['properties'], $feature['geometry'])) {
            $skipped++;
            continue;
        }
        
        $props = $feature['properties'];
        $geometry = $feature['geometry'];
        
        // Extract data
        $usgs_event_id = $feature['id'];
        $magnitude = isset($props['mag']) ? (float)$props['mag'] : null;
        $event_time = isset($props['time']) ? toMySQLDateTime(date('Y-m-d H:i:s', $props['time'] / 1000)) : null;
        $place = isset($props['place']) ? $props['place'] : null;
        $url = isset($props['url']) ? $props['url'] : null;
        $alert = isset($props['alert']) ? $props['alert'] : null;
        $status = isset($props['status']) ? $props['status'] : null;
        $tsunami = isset($props['tsunami']) ? (int)$props['tsunami'] : 0;
        $significance = isset($props['sig']) ? (int)$props['sig'] : null;
        
        // Extract coordinates
        $coordinates = $geometry['coordinates'];
        $longitude = isset($coordinates[0]) ? (float)$coordinates[0] : null;
        $latitude = isset($coordinates[1]) ? (float)$coordinates[1] : null;
        $depth = isset($coordinates[2]) ? (float)$coordinates[2] : null;
        
        // Validate required fields
        if (!$usgs_event_id || !$event_time || $latitude === null || $longitude === null) {
            $skipped++;
            continue;
        }
        
        // Calculate sun-facing status
        $sun_facing_data = calculateSunFacingForEarthquake(
            $latitude,
            $longitude,
            $event_time,
            $config['subsolar_threshold']
        );
        
        if (!$sun_facing_data) {
            logMessage("Failed to calculate sun-facing for earthquake $usgs_event_id", 'WARNING');
            $sun_facing_data = [
                'sun_facing_daylight' => 0,
                'sun_facing_subsolar' => 0,
                'solar_elevation' => null,
                'subsolar_distance' => null
            ];
        }
        
        // Check if event already exists
        $stmt = $db->prepare("SELECT id FROM earthquakes WHERE usgs_event_id = ?");
        $stmt->execute([$usgs_event_id]);
        $existing = $stmt->fetch();
        
        if ($existing) {
            // Update existing record
            $stmt = $db->prepare("
                UPDATE earthquakes SET
                    magnitude = ?,
                    latitude = ?,
                    longitude = ?,
                    depth = ?,
                    event_time = ?,
                    location_description = ?,
                    place = ?,
                    url = ?,
                    alert = ?,
                    status = ?,
                    tsunami = ?,
                    significance = ?,
                    sun_facing_daylight = ?,
                    sun_facing_subsolar = ?,
                    subsolar_distance = ?,
                    solar_elevation = ?
                WHERE usgs_event_id = ?
            ");
            
            $stmt->execute([
                $magnitude,
                $latitude,
                $longitude,
                $depth,
                $event_time,
                $place,
                $place,
                $url,
                $alert,
                $status,
                $tsunami,
                $significance,
                $sun_facing_data['sun_facing_daylight'],
                $sun_facing_data['sun_facing_subsolar'],
                $sun_facing_data['subsolar_distance'],
                $sun_facing_data['solar_elevation'],
                $usgs_event_id
            ]);
            
            $updated++;
        } else {
            // Insert new record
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
                $usgs_event_id,
                $magnitude,
                $latitude,
                $longitude,
                $depth,
                $event_time,
                $place,
                $place,
                $url,
                $alert,
                $status,
                $tsunami,
                $significance,
                $sun_facing_data['sun_facing_daylight'],
                $sun_facing_data['sun_facing_subsolar'],
                $sun_facing_data['subsolar_distance'],
                $sun_facing_data['solar_elevation']
            ]);
            
            $inserted++;
        }
    }
    
    return [$inserted, $updated, $skipped];
}

$config = getConfig();
$db = getDB();

logMessage("Starting earthquake data fetch");

try {
    /**
     * Calculate time range: from just before the last stored earthquake up to now.
     *
     * This keeps requests small and avoids repeatedly pulling full 30‑day windows,
     * which can be slow on localhost. On a fresh install (no data yet), we default
     * to a modest recent history window instead of 30 days.
     * 
     * If there's a large gap (>14 days), we process in chunks to avoid API limits.
     */
    $end_time = new DateTime('now', new DateTimeZone('UTC'));

    // Find most recent event_time already in the database
    $latestStmt = $db->query("SELECT MAX(event_time) AS last_event_time FROM earthquakes");
    $latestRow = $latestStmt ? $latestStmt->fetch(PDO::FETCH_ASSOC) : null;
    $lastEventTimeStr = $latestRow && !empty($latestRow['last_event_time']) ? $latestRow['last_event_time'] : null;

    if ($lastEventTimeStr) {
        // Start a little before the last known event to catch any late revisions
        $start_time = new DateTime($lastEventTimeStr, new DateTimeZone('UTC'));
        $start_time->modify('-1 day');
    } else {
        // No existing data – pull a small recent window to keep initial fetch fast
        $start_time = (clone $end_time)->modify('-7 days');
    }

    // Check if gap is larger than 14 days - if so, process in chunks
    $gapDays = $end_time->diff($start_time)->days;
    $chunkDays = 14; // Process in 14-day chunks to avoid API limits
    
    $totalInserted = 0;
    $totalUpdated = 0;
    $totalSkipped = 0;
    
    if ($gapDays > $chunkDays) {
        // Process in chunks
        logMessage("Large gap detected ($gapDays days). Processing in $chunkDays-day chunks.");
        $currentStart = clone $start_time;
        
        while ($currentStart < $end_time) {
            $currentEnd = clone $currentStart;
            $currentEnd->modify("+$chunkDays days");
            
            if ($currentEnd > $end_time) {
                $currentEnd = clone $end_time;
            }
            
            $chunkInserted = 0;
            $chunkUpdated = 0;
            $chunkSkipped = 0;
            
            $start_time_str = $currentStart->format('Y-m-d\TH:i:s');
            $end_time_str = $currentEnd->format('Y-m-d\TH:i:s');
            
            // Build USGS API URL
            $params = [
                'format' => 'geojson',
                'starttime' => $start_time_str,
                'endtime' => $end_time_str,
                'minmagnitude' => 2.5,
                'orderby' => 'time'
            ];
            
            $url = $config['usgs_api_base'] . '?' . http_build_query($params);
            logMessage("Fetching earthquakes chunk: $start_time_str to $end_time_str");
            
            $response = httpRequest($url);
            
            if (!$response) {
                logMessage("Failed to fetch earthquake data for chunk $start_time_str to $end_time_str", 'ERROR');
                $currentStart = $currentEnd;
                continue;
            }
            
            $data = parseJSON($response);
            
            if (!$data || !isset($data['features'])) {
                logMessage("Invalid earthquake data format for chunk $start_time_str to $end_time_str", 'ERROR');
                $currentStart = $currentEnd;
                continue;
            }
            
            $features = $data['features'];
            logMessage("Processing " . count($features) . " earthquake events in chunk");
            
            list($inserted, $updated, $skipped) = processEarthquakeFeatures($features, $db, $config);
            
            $chunkInserted += $inserted;
            $chunkUpdated += $updated;
            $chunkSkipped += $skipped;
            
            $totalInserted += $chunkInserted;
            $totalUpdated += $chunkUpdated;
            $totalSkipped += $chunkSkipped;
            
            logMessage("Chunk complete: $chunkInserted inserted, $chunkUpdated updated, $chunkSkipped skipped");
            
            $currentStart = $currentEnd;
            
            // Small delay to avoid overwhelming the API
            if ($currentStart < $end_time) {
                sleep(1);
            }
        }
        
        logMessage("Earthquake fetch complete: $totalInserted inserted, $totalUpdated updated, $totalSkipped skipped");
        exit(0);
    }
    
    // Normal single request for small gaps
    // Format for USGS API
    $start_time_str = $start_time->format('Y-m-d\TH:i:s');
    $end_time_str = $end_time->format('Y-m-d\TH:i:s');
    
    // Build USGS API URL
    $params = [
        'format' => 'geojson',
        'starttime' => $start_time_str,
        'endtime' => $end_time_str,
        'minmagnitude' => 2.5, // Minimum magnitude to fetch
        'orderby' => 'time'
    ];
    
    $url = $config['usgs_api_base'] . '?' . http_build_query($params);
    
    logMessage("Fetching earthquakes from: $url");
    
    $response = httpRequest($url);
    
    if (!$response) {
        logMessage("Failed to fetch earthquake data", 'ERROR');
        exit(1);
    }
    
    $data = parseJSON($response);
    
    if (!$data || !isset($data['features'])) {
        logMessage("Invalid earthquake data format", 'ERROR');
        exit(1);
    }
    
    $features = $data['features'];
    $inserted = 0;
    $updated = 0;
    $skipped = 0;
    
    logMessage("Processing " . count($features) . " earthquake events");
    
    list($inserted, $updated, $skipped) = processEarthquakeFeatures($features, $db, $config);
    
    logMessage("Earthquake fetch complete: $inserted inserted, $updated updated, $skipped skipped");
    exit(0);
    
} catch (Exception $e) {
    logMessage("Error fetching earthquakes: " . $e->getMessage(), 'ERROR');
    exit(1);
}


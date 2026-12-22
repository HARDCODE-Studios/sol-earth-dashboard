<?php
/**
 * Fetch Solar Flare Events from NOAA SWPC
 * Fetches recent solar flare events for correlation with earthquakes
 * 
 * NOTE: NOAA flare report endpoints (goes-xrs-report.json) are currently returning 404.
 * This script now relies primarily on NASA DONKI and Helioviewer for flare data.
 * NOAA X-ray flux data is attempted but may not contain flare reports.
 */

require_once __DIR__ . '/../includes/functions.php';

// Helper function to parse flare data from X-ray flux measurements
function parseFlareDataFromFlux($fluxData) {
    $flares = [];
    $thresholds = [
        'X' => 1e-4,  // X-class: >= 1e-4 W/m²
        'M' => 1e-5,  // M-class: >= 1e-5 W/m²
        'C' => 1e-6,  // C-class: >= 1e-6 W/m²
        'B' => 1e-7,  // B-class: >= 1e-7 W/m²
        'A' => 1e-8,  // A-class: >= 1e-8 W/m²
    ];
    
    $currentFlare = null;
    $baseline = null;
    
    foreach ($fluxData as $point) {
        $time = $point['time_tag'] ?? $point['time'] ?? $point['timestamp'] ?? null;
        $flux = $point['flux'] ?? $point['xrsb'] ?? $point['xrs_b'] ?? $point['xrsB'] ?? $point['xrs_long'] ?? null;
        
        if (!$time || !$flux || !is_numeric($flux)) {
            continue;
        }
        
        // Establish baseline (median of first 100 points)
        if ($baseline === null && count($fluxData) > 10) {
            $fluxes = [];
            foreach (array_slice($fluxData, 0, 100) as $p) {
                $f = $p['flux'] ?? $p['xrsb'] ?? $p['xrs_b'] ?? $p['xrsB'] ?? $p['xrs_long'] ?? null;
                if (is_numeric($f)) {
                    $fluxes[] = (float)$f;
                }
            }
            if (count($fluxes) > 0) {
                sort($fluxes);
                $baseline = $fluxes[intval(count($fluxes) / 2)];
            }
        }
        
        $baseline = $baseline ?? 1e-9;
        $fluxValue = (float)$flux;
        
        // Detect flare start (flux > 10x baseline and above C-class threshold)
        if ($fluxValue > $baseline * 10 && $fluxValue >= $thresholds['C']) {
            if (!$currentFlare) {
                $currentFlare = [
                    'begin_time' => $time,
                    'max_time' => $time,
                    'max_flux' => $fluxValue,
                    'class' => classifyFlare($fluxValue)
                ];
            } else {
                // Update peak if this is higher
                if ($fluxValue > $currentFlare['max_flux']) {
                    $currentFlare['max_time'] = $time;
                    $currentFlare['max_flux'] = $fluxValue;
                    $currentFlare['class'] = classifyFlare($fluxValue);
                }
            }
        } elseif ($currentFlare && $fluxValue < $baseline * 2) {
            // Flare ended
            $currentFlare['end_time'] = $time;
            $flares[] = $currentFlare;
            $currentFlare = null;
        }
    }
    
    // Close any open flare
    if ($currentFlare) {
        $flares[] = $currentFlare;
    }
    
    return $flares;
}

function classifyFlare($flux) {
    if ($flux >= 1e-4) return 'X' . number_format(($flux / 1e-4), 1, '.', '');
    if ($flux >= 1e-5) return 'M' . number_format(($flux / 1e-5), 1, '.', '');
    if ($flux >= 1e-6) return 'C' . number_format(($flux / 1e-6), 1, '.', '');
    if ($flux >= 1e-7) return 'B' . number_format(($flux / 1e-7), 1, '.', '');
    return 'A' . number_format(($flux / 1e-8), 1, '.', '');
}

try {
    $config = getConfig();
    $db = getDB();
    
    if (!$db) {
        logMessage("ERROR: Failed to get database connection", 'ERROR');
        exit(1);
    }
    
    logMessage("Starting solar flare events fetch");
    // Fetch solar flare data from NOAA SWPC
    // Priority: edited_events.json (official event reports) > xrays flux data > old endpoints
    $xrs_urls = [
        // Primary: Edited events (official NOAA event reports with flares/CMEs)
        'https://services.swpc.noaa.gov/json/edited_events.json',
        // Secondary: X-ray flux data - parse to detect flares
        'https://services.swpc.noaa.gov/json/goes/primary/xrays-7-day.json',
        'https://services.swpc.noaa.gov/json/goes/primary/xrays-1-day.json',
        'https://services.swpc.noaa.gov/json/goes/secondary/xrays-7-day.json',
        // Old flare report endpoints (likely 404, but try anyway)
        'https://services.swpc.noaa.gov/json/goes/goes-xrs-report_30d.json',
        'https://services.swpc.noaa.gov/json/goes/goes-xrs-report_7d.json',
        'https://services.swpc.noaa.gov/json/goes/goes-xrs-report_1d.json',
        'https://services.swpc.noaa.gov/json/goes/goes-xrs-report.json',
    ];
    
    $flareData = null;
    foreach ($xrs_urls as $xrs_url) {
        logMessage("Trying GOES XRS data from: $xrs_url");
        $response = httpRequest($xrs_url);
        if ($response) {
            $data = parseJSON($response);
            if ($data && is_array($data) && count($data) > 0) {
                $firstItem = $data[0] ?? null;
                
                // Check for edited_events.json format (official NOAA event reports)
                if ($firstItem && (isset($firstItem['event_type']) || isset($firstItem['eventType']))) {
                    logMessage("Detected edited_events.json format from: $xrs_url");
                    $flareData = [];
                    foreach ($data as $event) {
                        $eventType = strtolower($event['event_type'] ?? $event['eventType'] ?? '');
                        // Look for flare events
                        if (stripos($eventType, 'flare') !== false || 
                            (isset($event['class']) || isset($event['classType']))) {
                            // Convert to our format
                            $flareData[] = [
                                'begin_time' => $event['begin_time'] ?? $event['beginTime'] ?? $event['start_time'] ?? $event['startTime'] ?? null,
                                'max_time' => $event['peak_time'] ?? $event['peakTime'] ?? $event['max_time'] ?? $event['maxTime'] ?? null,
                                'end_time' => $event['end_time'] ?? $event['endTime'] ?? null,
                                'class' => $event['class'] ?? $event['classType'] ?? $event['intensity'] ?? null,
                                'active_region' => $event['active_region'] ?? $event['activeRegionNum'] ?? $event['location'] ?? null,
                                'description' => json_encode($event)
                            ];
                        }
                    }
                    if (count($flareData) > 0) {
                        logMessage("Found " . count($flareData) . " flares from edited_events.json");
                        break;
                    }
                }
                // Check if this is flux data (has time, flux_* fields)
                elseif ($firstItem && (isset($firstItem['flux']) || isset($firstItem['xrsa']) || isset($firstItem['xrsb']) || isset($firstItem['xrs_long']))) {
                    // This is flux data - parse it to detect flares
                    logMessage("Detected flux data format, parsing for flares...");
                    $flareData = parseFlareDataFromFlux($data);
                    if ($flareData && count($flareData) > 0) {
                        logMessage("Detected " . count($flareData) . " flares from flux data");
                        break;
                    }
                }
                // Check for standard flare report format
                elseif ($firstItem && (isset($firstItem['begin_time']) || isset($firstItem['start_time']) || isset($firstItem['beginTime']))) {
                    // This is flare report data
                    logMessage("Found flare report data from: $xrs_url (" . count($data) . " entries)");
                    $flareData = $data;
                    break;
                }
            }
        }
    }
    
    // If no JSON data, try text format as fallback
    if (!$flareData) {
        $text_urls = [
            'https://services.swpc.noaa.gov/text/goes-xrs-report.txt',
            'https://services.swpc.noaa.gov/text/goes/goes-xrs-report.txt',
        ];
        
        foreach ($text_urls as $text_url) {
            logMessage("Trying GOES XRS text format from: $text_url");
            $text_response = httpRequest($text_url);
            if ($text_response && strlen($text_response) > 100) {
                // Parse text format
                $lines = explode("\n", $text_response);
                $flareData = [];
                foreach ($lines as $line) {
                    // Try multiple patterns
                    if (preg_match('/(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2})\s+(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2})\s+([A-Z]\d+\.\d+)/', $line, $matches)) {
                        $flareData[] = [
                            'begin_time' => $matches[1],
                            'max_time' => $matches[2],
                            'class' => $matches[3]
                        ];
                    } elseif (preg_match('/(\d{4}\/\d{2}\/\d{2}\s+\d{2}:\d{2}:\d{2})\s+(\d{4}\/\d{2}\/\d{2}\s+\d{2}:\d{2}:\d{2})\s+([A-Z]\d+\.\d+)/', $line, $matches)) {
                        // Alternative date format
                        $flareData[] = [
                            'begin_time' => str_replace('/', '-', $matches[1]),
                            'max_time' => str_replace('/', '-', $matches[2]),
                            'class' => $matches[3]
                        ];
                    }
                }
                if (count($flareData) > 0) {
                    logMessage("Found " . count($flareData) . " flares in text format");
                    break;
                }
            }
        }
    }
    
    if ($flareData && is_array($flareData)) {
            $inserted = 0;
            $updated = 0;
            
            foreach ($flareData as $flare) {
                if (!isset($flare['begin_time'], $flare['max_time']) && 
                    !isset($flare['begin_time'], $flare['peak_time'])) {
                    continue;
                }
                
                $start_time = isset($flare['begin_time']) ? toMySQLDateTime($flare['begin_time']) : null;
                $peak_time = isset($flare['max_time']) ? toMySQLDateTime($flare['max_time']) : 
                            (isset($flare['peak_time']) ? toMySQLDateTime($flare['peak_time']) : null);
                $end_time = isset($flare['end_time']) ? toMySQLDateTime($flare['end_time']) : null;
                
                if (!$start_time || !$peak_time) {
                    continue;
                }
                
                $event_type = 'solar_flare';
                $intensity = isset($flare['class']) ? $flare['class'] : 
                            (isset($flare['intensity']) ? $flare['intensity'] : null);
                $location = isset($flare['active_region']) ? 'AR ' . $flare['active_region'] : 
                           (isset($flare['location']) ? $flare['location'] : null);
                
                // Check if event already exists
                $stmt = $db->prepare("
                    SELECT id FROM solar_events 
                    WHERE event_type = ? 
                    AND start_time = ? 
                    AND peak_time = ?
                    LIMIT 1
                ");
                $stmt->execute([$event_type, $start_time, $peak_time]);
                $existing = $stmt->fetch();
                
                if ($existing) {
                    // Update existing
                    $stmt = $db->prepare("
                        UPDATE solar_events SET
                            end_time = ?,
                            intensity = ?,
                            location = ?,
                            description = ?,
                            source = ?
                        WHERE id = ?
                    ");
                    $description = json_encode($flare);
                    $stmt->execute([$end_time, $intensity, $location, $description, 'noaa_goes', $existing['id']]);
                    $updated++;
                } else {
                    // Insert new
                    $description = json_encode($flare);
                    $stmt = $db->prepare("
                        INSERT INTO solar_events (event_type, start_time, peak_time, end_time, intensity, location, description, source)
                        VALUES (?, ?, ?, ?, ?, ?, ?, 'noaa_goes')
                    ");
                    $stmt->execute([$event_type, $start_time, $peak_time, $end_time, $intensity, $location, $description]);
                    $inserted++;
                }
            }
            
            logMessage("Solar flare events fetch complete: $inserted inserted, $updated updated");
    } else {
        logMessage("Failed to fetch GOES XRS data from all endpoints. NOTE: NOAA flare report endpoints are currently returning 404. Use NASA DONKI or Helioviewer for reliable flare data.", 'WARNING');
    }
    
} catch (Exception $e) {
    logMessage("Error fetching solar flare events: " . $e->getMessage(), 'ERROR');
    exit(1);
}

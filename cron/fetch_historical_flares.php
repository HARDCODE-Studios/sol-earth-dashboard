<?php
/**
 * Fetch Historical Solar Flares and CMEs
 * This script fetches historical data to populate the database
 * Accepts startDate and endDate parameters from command line
 */

require_once __DIR__ . '/../includes/functions.php';

try {
    $db = getDB();
    
    if (!$db) {
        logMessage("ERROR: Failed to get database connection", 'ERROR');
        exit(1);
    }
    
    // Accept startDate and endDate from command line arguments
    $startDate = null;
    $endDate = date('Y-m-d'); // Default to today
    
    if (php_sapi_name() === 'cli' && isset($argv)) {
        foreach ($argv as $arg) {
            if (strpos($arg, 'startDate=') === 0) {
                $startDate = substr($arg, 10);
            } elseif (strpos($arg, 'endDate=') === 0) {
                $endDate = substr($arg, 8);
            }
        }
    }
    
    // If no startDate provided, default to 30 days ago
    if (!$startDate) {
        $startDate = date('Y-m-d', strtotime('-30 days'));
    }
    
    // Convert to DateTime objects for comparison
    $startDateTime = new DateTime($startDate . ' 00:00:00', new DateTimeZone('UTC'));
    $endDateTime = new DateTime($endDate . ' 23:59:59', new DateTimeZone('UTC'));
    
    logMessage("Starting historical solar flare/CME fetch from $startDate to $endDate");
    $inserted = 0;
    $updated = 0;
    
    // Fetch historical flares from multiple sources
    // Priority: edited_events.json (official reports) > flux data > old endpoints
    $historical_urls = [
        // Primary: Edited events (official NOAA event reports)
        'https://services.swpc.noaa.gov/json/edited_events.json',
        // Secondary: X-ray flux data (7 days)
        'https://services.swpc.noaa.gov/json/goes/primary/xrays-7-day.json',
        'https://services.swpc.noaa.gov/json/goes/secondary/xrays-7-day.json',
        // Old endpoints (fallback - likely 404)
        'https://services.swpc.noaa.gov/json/goes/goes-xrs-report_30d.json',
        'https://services.swpc.noaa.gov/json/goes/goes-xrs-report_7d.json',
        'https://services.swpc.noaa.gov/json/goes/goes-xrs-report_1d.json',
    ];
    
    foreach ($historical_urls as $url) {
        logMessage("Fetching historical flares from: $url");
        $response = httpRequest($url);
        if ($response) {
            $data = parseJSON($response);
            if ($data && is_array($data)) {
                foreach ($data as $flare) {
                    if (!isset($flare['begin_time']) || !isset($flare['max_time'])) continue;
                    
                    $start_time = toMySQLDateTime($flare['begin_time']);
                    $peak_time = toMySQLDateTime($flare['max_time']);
                    $end_time = isset($flare['end_time']) ? toMySQLDateTime($flare['end_time']) : null;
                    $intensity = $flare['class'] ?? $flare['intensity'] ?? null;
                    $location = isset($flare['active_region']) ? 'AR ' . $flare['active_region'] : 
                               (isset($flare['location']) ? $flare['location'] : null);
                    
                    // Filter by date range - check if event falls within requested range
                    if ($start_time && $peak_time && $intensity) {
                        $eventDateTime = new DateTime($peak_time, new DateTimeZone('UTC'));
                        if ($eventDateTime < $startDateTime || $eventDateTime > $endDateTime) {
                            continue; // Skip events outside the requested date range
                        }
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
                                VALUES ('solar_flare', ?, ?, ?, ?, ?, ?, 'noaa_goes_historical')
                            ");
                            $stmt->execute([$start_time, $peak_time, $end_time, $intensity, $location, $description]);
                            $inserted++;
                        } else {
                            // Update existing
                            $description = json_encode($flare);
                            $stmt = $db->prepare("
                                UPDATE solar_events SET
                                    end_time = ?,
                                    intensity = ?,
                                    location = ?,
                                    description = ?
                                WHERE id = ?
                            ");
                            $stmt->execute([$end_time, $intensity, $location, $description, $existing['id']]);
                            $updated++;
                        }
                    }
                }
            }
        }
    }
    
    // Fetch CME data from NOAA SWPC
    // Try to get CME reports from text format
    $cme_text_url = 'https://services.swpc.noaa.gov/text/cme-list.txt';
    logMessage("Fetching CME data from: $cme_text_url");
    $cme_response = httpRequest($cme_text_url);
    
    if ($cme_response) {
        // Check if it's JSON or text format
        $cmeData = null;
        if (strpos(trim($cme_response), '{') === 0 || strpos(trim($cme_response), '[') === 0) {
            $cmeData = parseJSON($cme_response);
            if ($cmeData && is_array($cmeData)) {
                foreach ($cmeData as $cme) {
                    if (!is_array($cme)) continue;
                    $cme_time = toMySQLDateTime($cme['time'] ?? $cme['startTime'] ?? $cme['analysisTime'] ?? null);
                    if ($cme_time) {
                        // Filter by date range
                        $eventDateTime = new DateTime($cme_time, new DateTimeZone('UTC'));
                        if ($eventDateTime < $startDateTime || $eventDateTime > $endDateTime) {
                            continue; // Skip events outside the requested date range
                        }
                        
                        // Save CME event
                        $stmt = $db->prepare("SELECT id FROM solar_events WHERE event_type = 'cme' AND COALESCE(start_time, peak_time) = ? LIMIT 1");
                        $stmt->execute([$cme_time]);
                        $existing = $stmt->fetch();
                        if (!$existing) {
                            $stmt = $db->prepare("INSERT INTO solar_events (event_type, start_time, peak_time, description, source) VALUES ('cme', ?, ?, ?, 'noaa_cme_json')");
                            $stmt->execute([$cme_time, $cme_time, json_encode($cme)]);
                            $inserted++;
                        }
                    }
                }
            }
        } else {
            // Text format
            $lines = explode("\n", $cme_response);
            foreach ($lines as $line) {
                // Parse CME data - format varies, try common patterns
                if (preg_match('/(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2})/i', $line, $timeMatch)) {
                    $cme_time = toMySQLDateTime($timeMatch[1]);
                    if ($cme_time && strpos(strtolower($line), 'cme') !== false) {
                        // Filter by date range
                        $eventDateTime = new DateTime($cme_time, new DateTimeZone('UTC'));
                        if ($eventDateTime < $startDateTime || $eventDateTime > $endDateTime) {
                            continue; // Skip events outside the requested date range
                        }
                        
                        // Check if exists
                        $stmt = $db->prepare("
                            SELECT id FROM solar_events 
                            WHERE event_type = 'cme' 
                            AND start_time = ?
                            LIMIT 1
                        ");
                        $stmt->execute([$cme_time]);
                        $existing = $stmt->fetch();
                        
                        if (!$existing) {
                            $stmt = $db->prepare("
                                INSERT INTO solar_events (event_type, start_time, peak_time, description, source)
                                VALUES ('cme', ?, ?, ?, 'noaa_swpc')
                            ");
                            $stmt->execute([$cme_time, $cme_time, $line]);
                            $inserted++;
                        }
                    }
                }
            }
        }
    }
    
    // Also try JSON format if available
    $cme_json_urls = [
        'https://services.swpc.noaa.gov/json/rtsw/rtsw_mag_1m.json',
        'https://services.swpc.noaa.gov/json/rtsw/rtsw_mag_1h.json',
    ];
    
    foreach ($cme_json_urls as $url) {
        logMessage("Fetching CME JSON data from: $url");
        $response = httpRequest($url);
        if ($response) {
            $data = parseJSON($response);
            if ($data && is_array($data)) {
                // Process CME indicators in the data
                // This depends on the actual JSON structure
                foreach ($data as $entry) {
                    if (is_array($entry) && isset($entry[0])) {
                        $cme_time = toMySQLDateTime($entry[0]);
                        if ($cme_time) {
                            // Filter by date range
                            $eventDateTime = new DateTime($cme_time, new DateTimeZone('UTC'));
                            if ($eventDateTime < $startDateTime || $eventDateTime > $endDateTime) {
                                continue; // Skip events outside the requested date range
                            }
                            
                            // Check for CME indicators in the data
                            $description = json_encode($entry);
                            if (strpos(strtolower($description), 'cme') !== false || 
                                (isset($entry[1]) && abs($entry[1]) > 10)) { // Large Bz change might indicate CME
                                
                                $stmt = $db->prepare("
                                    SELECT id FROM solar_events 
                                    WHERE event_type = 'cme' 
                                    AND start_time = ?
                                    LIMIT 1
                                ");
                                $stmt->execute([$cme_time]);
                                $existing = $stmt->fetch();
                                
                                if (!$existing) {
                                    $stmt = $db->prepare("
                                        INSERT INTO solar_events (event_type, start_time, peak_time, description, source)
                                        VALUES ('cme', ?, ?, ?, 'noaa_rtsw')
                                    ");
                                    $stmt->execute([$cme_time, $cme_time, $description]);
                                    $inserted++;
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    
    logMessage("Historical solar flare/CME fetch complete: $inserted inserted, $updated updated");
    
} catch (Exception $e) {
    logMessage("Error fetching historical solar flare/CME data: " . $e->getMessage(), 'ERROR');
    exit(1);
}


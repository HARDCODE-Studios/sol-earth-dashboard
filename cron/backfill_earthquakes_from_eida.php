<?php
/**
 * Backfill Earthquake Data from EIDA GFZ WebDC3 API
 * Fetches historical earthquake data from 1990 onwards
 * 
 * Usage: php cron/backfill_earthquakes_from_eida.php [start_year] [end_year] [start_month] [min_magnitude]
 * Example: php cron/backfill_earthquakes_from_eida.php 1990 2024
 * Example from May 2003: php cron/backfill_earthquakes_from_eida.php 2003 2024 5
 * Example with custom magnitude: php cron/backfill_earthquakes_from_eida.php 1990 2024 1 4.0
 */

require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/solar_calculations.php';

$config = getConfig();
$db = getDB();

// Parse command line arguments
$start_year = isset($argv[1]) ? (int)$argv[1] : 1990;
$end_year = isset($argv[2]) ? (int)$argv[2] : (int)date('Y');
$start_month = isset($argv[3]) ? (int)$argv[3] : 1; // Default to January
$min_magnitude = isset($argv[4]) ? (float)$argv[4] : 4.4; // Default to 4.4 to avoid API result limits (802 max)

// Validate arguments
if ($start_year < 1900 || $start_year > date('Y')) {
    die("Error: Invalid start year. Must be between 1900 and " . date('Y') . "\n");
}

if ($end_year < $start_year || $end_year > date('Y')) {
    die("Error: Invalid end year. Must be between $start_year and " . date('Y') . "\n");
}

$start_month_str = $start_month > 1 ? " (from month $start_month)" : "";
logMessage("Starting EIDA GFZ earthquake backfill from $start_year$start_month_str to $end_year (min magnitude: " . ($min_magnitude > 0 ? $min_magnitude : "all") . ")");

// EIDA GFZ WebDC3 API endpoint
$eida_base_url = 'http://eida.gfz.de/webdc3/wsgi/event/sp';

$total_inserted = 0;
$total_updated = 0;
$total_skipped = 0;
$total_errors = 0;

try {
    // Process year by year to avoid overwhelming the API or hitting response size limits
    for ($year = $start_year; $year <= $end_year; $year++) {
        logMessage("Processing year: $year");
        
        // Process each month of the year
        $month_start = ($year == $start_year) ? $start_month : 1;
        for ($month = $month_start; $month <= 12; $month++) {
            // Skip future months
            if ($year == date('Y') && $month > (int)date('m')) {
                break 2;
            }
            
            // Calculate date range for this month
            $start_date = new DateTime("$year-$month-01", new DateTimeZone('UTC'));
            $end_date = clone $start_date;
            $end_date->modify('last day of this month');
            $end_date->setTime(23, 59, 59);
            
            // Skip if end date is in the future
            if ($end_date > new DateTime('now', new DateTimeZone('UTC'))) {
                $end_date = new DateTime('now', new DateTimeZone('UTC'));
            }
            
            $start_str = $start_date->format('Y-m-d');
            $end_str = $end_date->format('Y-m-d');
            
            logMessage("  Fetching month: $year-$month ($start_str to $end_str)");
            
            // Build API URL
            $params = [
                'start' => $start_str,
                'end' => $end_str,
                'maxmag' => 10,
                'mindepth' => 0,
                'maxdepth' => 999,
                'minlat' => -90,
                'maxlat' => 90,
                'minlon' => -180,
                'maxlon' => 180,
                'format' => 'json'
            ];
            
            // Always add minmag parameter (default is 2.0, but can be overridden)
            $params['minmag'] = $min_magnitude;
            
            $url = $eida_base_url . '?' . http_build_query($params);
            
            // Fetch data with retry logic (handle HTTP 204 as "no data")
            $response = null;
            $http_code = null;
            $retries = 3;
            $retry_delay = 5; // seconds
            
            for ($attempt = 1; $attempt <= $retries; $attempt++) {
                // Custom request to handle HTTP 204 (No Content = no earthquakes)
                $ch = curl_init($url);
                curl_setopt_array($ch, [
                    CURLOPT_RETURNTRANSFER => true,
                    CURLOPT_TIMEOUT => 120,
                    CURLOPT_USERAGENT => 'Solar Damage Report Bot/1.0',
                    CURLOPT_FOLLOWLOCATION => true,
                ]);
                
                $response = curl_exec($ch);
                $http_code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
                $error = curl_error($ch);
                curl_close($ch);
                
                // HTTP 204 means "No Content" - valid response meaning no earthquakes
                if ($http_code == 204) {
                    logMessage("    No earthquakes found for $year-$month (HTTP 204)", 'INFO');
                    $response = '[]'; // Empty array for JSON parsing
                    break;
                }
                
                // HTTP 200 means success
                if ($http_code == 200 && $response !== false) {
                    break;
                }
                
                // For HTTP 502/503 (server errors), wait longer before retry
                if (($http_code == 502 || $http_code == 503) && $attempt < $retries) {
                    $server_error_delay = 30; // Wait 30 seconds for server errors
                    logMessage("    Server error (HTTP $http_code), waiting $server_error_delay seconds before retry... (attempt $attempt/$retries)", 'WARNING');
                    sleep($server_error_delay);
                    continue;
                }
                
                // For other errors, retry with exponential backoff
                if ($attempt < $retries) {
                    logMessage("    Request failed (HTTP $http_code), retrying in $retry_delay seconds... (attempt $attempt/$retries)", 'WARNING');
                    sleep($retry_delay);
                    $retry_delay *= 2; // Exponential backoff
                }
            }
            
            // If still no valid response after retries (except 502/503 which we'll skip and retry later)
            if ($http_code !== 200 && $http_code !== 204) {
                if ($http_code == 502 || $http_code == 503) {
                    // Server errors - log but don't count as error, we'll retry these months later
                    logMessage("    Server error (HTTP $http_code) for $year-$month - will need to retry later", 'WARNING');
                    // Add to retry list (could implement a queue, but for now just continue)
                } else {
                    logMessage("    Failed to fetch data for $year-$month after $retries attempts (HTTP $http_code)", 'ERROR');
                    $total_errors++;
                }
                continue;
            }
            
            // Parse JSON response (it's actually a JavaScript array literal)
            // Remove any leading/trailing whitespace and parse
            $response = trim($response);
            
            // Handle empty response (HTTP 204)
            if (empty($response) || $response === '[]') {
                logMessage("    No earthquakes found for $year-$month");
                continue; // Skip to next month
            }
            
            // Handle JSON array format
            $events = json_decode($response, true);
            
            if (!is_array($events)) {
                logMessage("    Invalid response format for $year-$month", 'ERROR');
                $total_errors++;
                continue;
            }
            
            logMessage("    Found " . count($events) . " events for $year-$month");
            
            // Process each event
            foreach ($events as $event) {
                if (!is_array($event) || count($event) < 8) {
                    $total_skipped++;
                    continue;
                }
                
                // Skip header row if present (first element is "datetime" string)
                $time_str = $event[0] ?? null;
                
                // Check if this is a header row
                if ($time_str === 'datetime' || $time_str === 'Time') {
                    // This is a header row, skip it
                    continue;
                }
                
                // Validate time string format (must be ISO 8601: YYYY-MM-DDTHH:MM:SS)
                if (!is_string($time_str) || !preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/', $time_str)) {
                    // Invalid time format, skip this row
                    $total_skipped++;
                    continue;
                }
                
                // Parse event data
                // Format: [Time, Magnitude, MagnitudeType, Latitude, Longitude, Depth, EventID, LocationName]
                $magnitude = isset($event[1]) ? (float)$event[1] : null;
                $magnitude_type = $event[2] ?? null;
                $latitude = isset($event[3]) ? (float)$event[3] : null;
                $longitude = isset($event[4]) ? (float)$event[4] : null;
                $depth = isset($event[5]) ? (float)$event[5] : null;
                $event_id = $event[6] ?? null;
                $location_name = $event[7] ?? null;
                
                // Validate required fields
                if (!$time_str || $magnitude === null || $latitude === null || $longitude === null || !$event_id) {
                    $total_skipped++;
                    continue;
                }
                
                // Parse time string (format: YYYY-MM-DDTHH:MM:SS)
                try {
                    $event_time = new DateTime($time_str, new DateTimeZone('UTC'));
                } catch (Exception $e) {
                    logMessage("    Invalid time format: $time_str", 'WARNING');
                    $total_skipped++;
                    continue;
                }
                
                $event_time_str = $event_time->format('Y-m-d H:i:s');
                
                // Check if event already exists
                $stmt = $db->prepare("SELECT id FROM earthquakes WHERE source = 'eida_gfz' AND usgs_event_id = ?");
                $stmt->execute([$event_id]);
                $existing = $stmt->fetch();
                
                // Calculate sun-facing status
                $sun_facing_data = calculateSunFacingForEarthquake(
                    $latitude,
                    $longitude,
                    $event_time_str,
                    $config['subsolar_threshold'] ?? 20
                );
                
                if (!$sun_facing_data) {
                    $sun_facing_data = [
                        'sun_facing_daylight' => 0,
                        'sun_facing_subsolar' => 0,
                        'solar_elevation' => null,
                        'subsolar_distance' => null
                    ];
                }
                
                if ($existing) {
                    // Update existing record
                    $stmt = $db->prepare("
                        UPDATE earthquakes SET
                            magnitude = ?,
                            magnitude_type = ?,
                            latitude = ?,
                            longitude = ?,
                            depth = ?,
                            event_time = ?,
                            location_description = ?,
                            place = ?,
                            sun_facing_daylight = ?,
                            sun_facing_subsolar = ?,
                            subsolar_distance = ?,
                            solar_elevation = ?
                        WHERE source = 'eida_gfz' AND usgs_event_id = ?
                    ");
                    
                    $stmt->execute([
                        $magnitude,
                        $magnitude_type,
                        $latitude,
                        $longitude,
                        $depth,
                        $event_time_str,
                        $location_name,
                        $location_name,
                        $sun_facing_data['sun_facing_daylight'],
                        $sun_facing_data['sun_facing_subsolar'],
                        $sun_facing_data['subsolar_distance'],
                        $sun_facing_data['solar_elevation'],
                        $event_id
                    ]);
                    
                    $total_updated++;
                } else {
                    // Insert new record (with duplicate key handling)
                    try {
                        $stmt = $db->prepare("
                            INSERT INTO earthquakes (
                                source, usgs_event_id, magnitude, magnitude_type,
                                latitude, longitude, depth, event_time,
                                location_description, place,
                                sun_facing_daylight, sun_facing_subsolar,
                                subsolar_distance, solar_elevation
                            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        ");
                        
                        $stmt->execute([
                            'eida_gfz',
                            $event_id,
                            $magnitude,
                            $magnitude_type,
                            $latitude,
                            $longitude,
                            $depth,
                            $event_time_str,
                            $location_name,
                            $location_name,
                            $sun_facing_data['sun_facing_daylight'],
                            $sun_facing_data['sun_facing_subsolar'],
                            $sun_facing_data['subsolar_distance'],
                            $sun_facing_data['solar_elevation']
                        ]);
                        
                        $total_inserted++;
                    } catch (PDOException $e) {
                        // Handle duplicate key error (race condition - another process may have inserted it)
                        if ($e->getCode() == 23000 || strpos($e->getMessage(), 'Duplicate') !== false) {
                            // Record already exists, update it instead
                            $stmt = $db->prepare("
                                UPDATE earthquakes SET
                                    magnitude = ?,
                                    magnitude_type = ?,
                                    latitude = ?,
                                    longitude = ?,
                                    depth = ?,
                                    event_time = ?,
                                    location_description = ?,
                                    place = ?,
                                    sun_facing_daylight = ?,
                                    sun_facing_subsolar = ?,
                                    subsolar_distance = ?,
                                    solar_elevation = ?
                                WHERE source = 'eida_gfz' AND usgs_event_id = ?
                            ");
                            
                            $stmt->execute([
                                $magnitude,
                                $magnitude_type,
                                $latitude,
                                $longitude,
                                $depth,
                                $event_time_str,
                                $location_name,
                                $location_name,
                                $sun_facing_data['sun_facing_daylight'],
                                $sun_facing_data['sun_facing_subsolar'],
                                $sun_facing_data['subsolar_distance'],
                                $sun_facing_data['solar_elevation'],
                                $event_id
                            ]);
                            
                            $total_updated++;
                        } else {
                            // Other database error
                            logMessage("    Database error for event $event_id: " . $e->getMessage(), 'ERROR');
                            $total_skipped++;
                        }
                    }
                }
                
                // Progress indicator every 100 events
                if (($total_inserted + $total_updated) % 100 == 0) {
                    echo "  Progress: $total_inserted inserted, $total_updated updated, $total_skipped skipped\n";
                }
            }
            
            // Rate limiting - wait 1 second between months to be respectful to the API
            sleep(1);
        }
        
        // Progress summary for each year
        logMessage("Completed year $year: $total_inserted inserted, $total_updated updated, $total_skipped skipped, $total_errors errors");
    }
    
    logMessage("=== Backfill Complete ===");
    logMessage("Total: $total_inserted inserted, $total_updated updated, $total_skipped skipped, $total_errors errors");
    echo "\n=== Backfill Complete ===\n";
    echo "Total: $total_inserted inserted, $total_updated updated, $total_skipped skipped, $total_errors errors\n";
    
} catch (Exception $e) {
    logMessage("Fatal error during backfill: " . $e->getMessage(), 'ERROR');
    logMessage("Stack trace: " . $e->getTraceAsString(), 'ERROR');
    echo "\n=== FATAL ERROR ===\n";
    echo "Error: " . $e->getMessage() . "\n";
    exit(1);
}


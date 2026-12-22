<?php
/**
 * Fetch Visible Comets from COBS
 * Scrapes list of currently visible comets and fetches detailed orbital data
 */

require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/jpl_horizons.php';
require_once __DIR__ . '/../includes/image_cache.php';

$config = getConfig();
$db = getDB();

logMessage("Starting COBS visible comets fetch");

try {
    $timestamp = getCurrentUTC();
    $inserted = 0;
    $updated = 0;
    $processed = 0;
    
    // Try multiple sources for visible comets
    $comets = [];
    
    // Method 1: Try COBS statistics page for current year
    $current_year = date('Y');
    $stats_url = "https://www.cobs.si/statistic/year/{$current_year}/";
    logMessage("Fetching COBS statistics page: $stats_url");
    $stats_html = httpRequest($stats_url);
    
    if ($stats_html) {
        // Find comet links in statistics table
        if (preg_match_all('/<a[^>]+href=["\']\/comet\/(\d+)["\'][^>]*>(?:<[^>]+>)*([^<]+)(?:<[^>]+>)*<\/a>/i', $stats_html, $matches, PREG_SET_ORDER)) {
            foreach ($matches as $match) {
                $comet_id = $match[1];
                $comet_name = trim(strip_tags($match[2]));
                
                if (!empty($comet_name) && strlen($comet_name) > 2) {
                    // Extract designation from name if possible
                    $designation = $comet_name;
                    if (preg_match('/([CXI]\/\d{4}\s+[A-Z0-9]+)/i', $comet_name, $desMatch)) {
                        $designation = $desMatch[1];
                    }
                    
                    $comets[$comet_id] = [
                        'cobs_id' => $comet_id,
                        'designation' => $designation,
                        'name' => $comet_name,
                        'url' => "https://www.cobs.si/comet/{$comet_id}/"
                    ];
                }
            }
        }
    }
    
    // Method 2: Try COBS homepage for recently visible comets
    $cobs_url = 'https://www.cobs.si/';
    logMessage("Fetching COBS homepage: $cobs_url");
    $html = httpRequest($cobs_url);
    
    if ($html) {
        // Find comet links
        if (preg_match_all('/<a[^>]+href=["\']\/comet\/(\d+)["\'][^>]*>([^<]+)<\/a>/i', $html, $matches, PREG_SET_ORDER)) {
            foreach ($matches as $match) {
                $comet_id = $match[1];
                $comet_name = trim(strip_tags($match[2]));
                
                if (!empty($comet_name) && !isset($comets[$comet_id])) {
                    $designation = $comet_name;
                    if (preg_match('/([CXI]\/\d{4}\s+[A-Z0-9]+)/i', $comet_name, $desMatch)) {
                        $designation = $desMatch[1];
                    }
                    
                    $comets[$comet_id] = [
                        'cobs_id' => $comet_id,
                        'designation' => $designation,
                        'name' => $comet_name,
                        'url' => "https://www.cobs.si/comet/{$comet_id}/"
                    ];
                }
            }
        }
    }
    
    // Limit to top 25 most visible comets
    $comets = array_slice($comets, 0, 25);
    logMessage("Found " . count($comets) . " visible comets to process");
    
    // Now fetch detailed data for each comet
    foreach ($comets as $comet) {
        $processed++;
        $comet_url = $comet['url'];
        $designation = $comet['designation'];
        $comet_name = $comet['name'];
        
        logMessage("Processing comet: $comet_name ($designation) from $comet_url");
        
        // Fetch individual comet page
        $comet_html = httpRequest($comet_url);
        
        if (!$comet_html) {
            logMessage("Failed to fetch comet page: $comet_url", 'WARNING');
            continue;
        }
        
        // Parse orbital elements from HTML table (similar to fetch_comet_atlas.php)
        $orbital_elements = [];
        
        // Try multiple patterns to find orbital elements table
        if (preg_match('/<table[^>]*>.*?(?:q \(perihelion distance\)|Perihelion distance|perihelion)[^<]*<\/td>[^<]*<td[^>]*>([^<]+)<\/td>.*?<\/table>/is', $comet_html, $tableMatch)) {
            $table_html = $tableMatch[0];
            
            // Extract orbital parameters
            $patterns = [
                'perihelion_distance' => '/(?:q \(perihelion distance\)|Perihelion distance|perihelion distance|q)[^<]*<\/td>[^<]*<td[^>]*>([^<]+)<\/td>/i',
                'semi_major_axis' => '/(?:a \(semi-major axes?\)|Semi-major axis|semi-major axis|a)[^<]*<\/td>[^<]*<td[^>]*>([^<]+)<\/td>/i',
                'eccentricity' => '/(?:e \(eccentricity\)|Eccentricity|eccentricity|e)[^<]*<\/td>[^<]*<td[^>]*>([^<]+)<\/td>/i',
                'argument_of_perihelion' => '/(?:ω|omega|argument of perihelion|Argument of perihelion)[^<]*<\/td>[^<]*<td[^>]*>([^<]+)<\/td>/i',
                'longitude_ascending_node' => '/(?:Ω|Omega|Longitude of ascending node|Longitude)[^<]*<\/td>[^<]*<td[^>]*>([^<]+)<\/td>/i',
                'inclination' => '/(?:i \(inclination\)|Inclination|inclination|i)[^<]*<\/td>[^<]*<td[^>]*>([^<]+)<\/td>/i',
                'orbital_period' => '/(?:P \(Orbital period|Orbital period|Period)[^<]*<\/td>[^<]*<td[^>]*>([^<]+)<\/td>/i',
                'perihelion_time' => '/(?:T \(time of perihelion|Perihelion time|perihelion passage|Perihelion)[^<]*<\/td>[^<]*<td[^>]*>([^<]+)<\/td>/i',
                'absolute_magnitude' => '/(?:Absolute magnitude|H0|absolute magnitude)[^<]*<\/td>[^<]*<td[^>]*>([^<]+)<\/td>/i',
                'slope_parameter' => '/(?:Slope parameter|n|slope)[^<]*<\/td>[^<]*<td[^>]*>([^<]+)<\/td>/i',
                'epoch' => '/Epoch[^<]*<\/td>[^<]*<td[^>]*>([^<]+)<\/td>/i',
            ];
            
            foreach ($patterns as $key => $pattern) {
                if (preg_match($pattern, $comet_html, $m)) {
                    $value = trim(strip_tags($m[1]));
                    
                    if ($key === 'perihelion_time') {
                        // Parse various date formats
                        if (preg_match('/(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2})/', $value, $dateMatch)) {
                            $orbital_elements[$key] = toMySQLDateTime($dateMatch[1]);
                        } elseif (preg_match('/(\d{4}\.\d{2}\.\d{2})/', $value, $dateMatch)) {
                            $dateStr = str_replace('.', '-', $dateMatch[1]) . ' 00:00:00';
                            $orbital_elements[$key] = toMySQLDateTime($dateStr);
                        }
                    } else {
                        // Clean numeric values
                        $cleaned = preg_replace('/[^\d\.\-\+eE]/', '', $value);
                        if ($cleaned !== '' && is_numeric($cleaned)) {
                            $orbital_elements[$key] = floatval($cleaned);
                        } elseif ($value !== '' && $value !== 'N/A' && $value !== '-') {
                            $orbital_elements[$key] = $value;
                        }
                    }
                }
            }
        }
        
        // Try to extract image from comet page
        $image_url = null;
        if (preg_match('/<img[^>]+src=["\']([^"\']*comet[^"\']*\.(?:jpg|jpeg|png|gif))["\'][^>]*>/i', $comet_html, $imgMatch)) {
            $img_src = $imgMatch[1];
            if (!preg_match('/^https?:\/\//', $img_src)) {
                $img_src = 'https://www.cobs.si' . $img_src;
            }
            $image_url = $img_src;
        }
        
        // Cache image if found
        if ($image_url) {
            $cached_info = cacheImageFromUrl($image_url, 'comet_' . $comet['cobs_id']);
            if ($cached_info && isset($cached_info['local_url'])) {
                $image_url = $cached_info['local_url'];
            }
        }
        
        // Check if comet exists
        $stmt = $db->prepare("SELECT id, designation FROM comets WHERE designation = ? OR name = ? OR source_url = ? LIMIT 1");
        $stmt->execute([$designation, $comet_name, $comet_url]);
        $existing = $stmt->fetch();
        
        $raw_data = json_encode([
            'source_url' => $comet_url,
            'fetched_at' => $timestamp,
            'image_url' => $image_url,
            'cobs_id' => $comet['cobs_id'],
            'html_snippet' => substr($comet_html, 0, 3000)
        ]);
        
        if ($existing) {
            // Update existing comet with new data
            $update_fields = [
                'name = ?',
                'source_url = ?',
                'raw_data = ?',
                'updated_at = ?'
            ];
            $update_values = [
                $comet_name,
                $comet_url,
                $raw_data,
                $timestamp
            ];
            
            // Add orbital elements if available
            if (!empty($orbital_elements)) {
                foreach (['perihelion_distance', 'semi_major_axis', 'eccentricity', 'argument_of_perihelion',
                          'longitude_ascending_node', 'inclination', 'orbital_period', 'perihelion_time',
                          'absolute_magnitude', 'slope_parameter', 'epoch'] as $field) {
                    if (isset($orbital_elements[$field])) {
                        $update_fields[] = "$field = ?";
                        $update_values[] = $orbital_elements[$field];
                    }
                }
            }
            
            if ($image_url) {
                $update_fields[] = 'image_url = ?';
                $update_values[] = $image_url;
            }
            
            $update_values[] = $existing['id'];
            
            $sql = "UPDATE comets SET " . implode(', ', $update_fields) . " WHERE id = ?";
            $stmt = $db->prepare($sql);
            $stmt->execute($update_values);
            
            $comet_id = $existing['id'];
            $updated++;
            logMessage("Updated comet: $comet_name (ID: $comet_id)");
        } else {
            // Insert new comet
            $fields = ['designation', 'name', 'source_url', 'raw_data', 'created_at', 'updated_at'];
            $placeholders = ['?', '?', '?', '?', '?', '?'];
            $values = [$designation, $comet_name, $comet_url, $raw_data, $timestamp, $timestamp];
            
            if (!empty($orbital_elements)) {
                foreach (['perihelion_distance', 'semi_major_axis', 'eccentricity', 'argument_of_perihelion',
                          'longitude_ascending_node', 'inclination', 'orbital_period', 'perihelion_time',
                          'absolute_magnitude', 'slope_parameter', 'epoch'] as $field) {
                    if (isset($orbital_elements[$field])) {
                        $fields[] = $field;
                        $placeholders[] = '?';
                        $values[] = $orbital_elements[$field];
                    }
                }
            }
            
            if ($image_url) {
                $fields[] = 'image_url';
                $placeholders[] = '?';
                $values[] = $image_url;
            }
            
            $sql = "INSERT INTO comets (" . implode(', ', $fields) . ") VALUES (" . implode(', ', $placeholders) . ")";
            $stmt = $db->prepare($sql);
            $stmt->execute($values);
            
            $comet_id = $db->lastInsertId();
            $inserted++;
            logMessage("Inserted new comet: $comet_name (ID: $comet_id)");
        }
        
        // Small delay to avoid overwhelming COBS server
        usleep(500000); // 0.5 second delay
    }
    
    logMessage("COBS visible comets fetch complete: $inserted inserted, $updated updated, $processed processed");
    
} catch (Exception $e) {
    logMessage("Error fetching COBS visible comets: " . $e->getMessage(), 'ERROR');
    logMessage("Stack trace: " . $e->getTraceAsString(), 'ERROR');
    exit(1);
}


<?php
/**
 * Fetch Comet 3I/Atlas Data from COBS
 * Scrapes orbital elements and ephemeris data
 */

require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/jpl_horizons.php';
require_once __DIR__ . '/../includes/image_cache.php';

$config = getConfig();
$db = getDB();

logMessage("Starting Comet 3I/Atlas data fetch");

try {
    $cobs_url = 'https://www.cobs.si/comet/2667/';
    $timestamp = getCurrentUTC();
    
    logMessage("Fetching COBS page: $cobs_url");
    $html = httpRequest($cobs_url);
    
    if (!$html) {
        logMessage("Failed to fetch COBS page", 'WARNING');
        exit(0);
    }
    
    // Parse orbital elements from HTML table
    $orbital_elements = [];
    
    // Extract orbital elements table
    if (preg_match('/<table[^>]*>.*?q \(perihelion distance\)[^<]*<\/td>[^<]*<td[^>]*>([^<]+)<\/td>.*?<\/table>/is', $html, $matches)) {
        // Try to extract all orbital parameters
        $patterns = [
            'perihelion_distance' => '/q \(perihelion distance\)[^<]*<\/td>[^<]*<td[^>]*>([^<]+)<\/td>/i',
            'semi_major_axis' => '/a \(semi-major axes\)[^<]*<\/td>[^<]*<td[^>]*>([^<]+)<\/td>/i',
            'eccentricity' => '/e \(eccentricity\)[^<]*<\/td>[^<]*<td[^>]*>([^<]+)<\/td>/i',
            'argument_of_perihelion' => '/ω \(argument of perihelion\)[^<]*<\/td>[^<]*<td[^>]*>([^<]+)<\/td>/i',
            'longitude_ascending_node' => '/Ω \(Longitude of ascending node\)[^<]*<\/td>[^<]*<td[^>]*>([^<]+)<\/td>/i',
            'inclination' => '/i \(inclination\)[^<]*<\/td>[^<]*<td[^>]*>([^<]+)<\/td>/i',
            'orbital_period' => '/P \(Orbital period in years\)[^<]*<\/td>[^<]*<td[^>]*>([^<]+)<\/td>/i',
            'perihelion_time' => '/T \(time of perihelion passage\)[^<]*<\/td>[^<]*<td[^>]*>([^<]+)<\/td>/i',
            'absolute_magnitude' => '/Absolute magnitude[^<]*<\/td>[^<]*<td[^>]*>([^<]+)<\/td>/i',
            'slope_parameter' => '/Slope parameter[^<]*<\/td>[^<]*<td[^>]*>([^<]+)<\/td>/i',
            'epoch' => '/Epoch[^<]*<\/td>[^<]*<td[^>]*>([^<]+)<\/td>/i',
        ];
        
        foreach ($patterns as $key => $pattern) {
            if (preg_match($pattern, $html, $m)) {
                $value = trim($m[1]);
                if ($key === 'perihelion_time') {
                    // Parse date format: 2025-12-02 09:08:21 JD2461011.8816
                    if (preg_match('/(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2})/', $value, $dateMatch)) {
                        $orbital_elements[$key] = toMySQLDateTime($dateMatch[1]);
                    }
                } else {
                    // Clean numeric values - remove units and extra text
                    $cleaned = preg_replace('/[^\d\.\-\+eE]/', '', $value); // Keep only numbers, decimal point, minus, plus, and scientific notation
                    if ($cleaned !== '' && is_numeric($cleaned)) {
                        $orbital_elements[$key] = floatval($cleaned);
                    } elseif ($value !== '' && $value !== 'N/A' && $value !== '-') {
                        // Store as string for non-numeric values (like epoch)
                        $orbital_elements[$key] = $value;
                    }
                }
            }
        }
    }
    
    // Store comet data
    $designation = '3I/ATLAS';
    $name = 'Comet C/2025 T1 (ATLAS)';
    
    // Use specific NASA image URLs (curated list)
    $nasa_image_urls = [
        'https://assets.science.nasa.gov/dynamicimage/assets/science/psd/planetary-defense/3I_interstellar%20comet%20orbit_NEW.png',
        'https://assets.science.nasa.gov/content/dam/science/psd/solar-system/comets/images/3I-ATLAS%20in%20NASA%20Eyes-demo.gif',
        'https://assets.science.nasa.gov/dynamicimage/assets/science/psd/solar-system/comets/images/Comet3I-ATLAS.jpg',
        'https://assets.science.nasa.gov/content/dam/science/psd/solar-system/comets/multimedia/Comet%203I-ATLAS.gif',
        'https://assets.science.nasa.gov/dynamicimage/assets/science/missions/hubble/releases/2025/08/STScI-01K1X6XDR76ZD4FYJ9VTWN1ERB.tif',
        'https://assets.science.nasa.gov/dynamicimage/assets/science/missions/webb/science/Webb%20Image%201_IFU%20IR.jpg',
        'https://assets.science.nasa.gov/dynamicimage/assets/science/missions/spherex/SPHEREx%20Image%202%20CO2.png',
        'https://assets.science.nasa.gov/content/dam/science/missions/spherex/SPHEREx%20Image%201.gif'
    ];
    
    // Cache images locally
    require_once __DIR__ . '/../includes/image_cache.php';
    $image_urls = [];
    $cached_image_urls = [];
    
    foreach ($nasa_image_urls as $image_url) {
        logMessage("Caching image: $image_url", 'INFO');
        $cached_info = cacheCometImage($image_url, $designation);
        if ($cached_info && isset($cached_info['local_url'])) {
            $cached_image_urls[] = [
                'original_url' => $image_url,
                'local_url' => $cached_info['local_url'],
                'title' => basename(urldecode($image_url))
            ];
            $image_urls[] = $cached_info['local_url'];
        } else {
            // Fallback to original URL if caching fails
            $image_urls[] = $image_url;
            logMessage("Failed to cache image, using original URL: $image_url", 'WARNING');
        }
    }
    
    // Get the first image as primary image_url (for backward compatibility)
    $image_url = !empty($image_urls) ? $image_urls[0] : null;
    
    if (!empty($image_urls)) {
        logMessage("Cached " . count($image_urls) . " comet images from NASA", 'INFO');
    } else {
        logMessage("No comet images cached", 'WARNING');
    }
    
    // Extract ephemeris data from COBS page
    // Look for ephemeris table or data
    $ephemeris_data = [];
    // Try to find ephemeris table
    if (preg_match('/<table[^>]*ephemeris[^>]*>.*?<\/table>/is', $html, $ephTableMatch)) {
        // Parse table rows
        if (preg_match_all('/<tr[^>]*>(.*?)<\/tr>/is', $ephTableMatch[0], $rows)) {
            foreach ($rows[1] as $row) {
                if (preg_match_all('/<t[dh][^>]*>(.*?)<\/t[dh]>/is', $row, $cells)) {
                    $cells = $cells[1];
                    if (count($cells) >= 5) {
                        // Try to parse date and coordinates
                        $dateStr = strip_tags(trim($cells[0]));
                        $ra = strip_tags(trim($cells[1] ?? ''));
                        $dec = strip_tags(trim($cells[2] ?? ''));
                        $mag = strip_tags(trim($cells[3] ?? ''));
                        $delta = strip_tags(trim($cells[4] ?? ''));
                        
                        if ($dateStr && (preg_match('/\d{4}-\d{2}-\d{2}/', $dateStr) || preg_match('/\d{4}\.\d{2}\.\d{2}/', $dateStr))) {
                            // Parse date
                            $dateStr = str_replace('.', '-', $dateStr);
                            if (preg_match('/(\d{4}-\d{2}-\d{2})/', $dateStr, $dateMatch)) {
                                $date = $dateMatch[1] . ' 00:00:00';
                                $ephemeris_data[] = [
                                    'date_utc' => toMySQLDateTime($date),
                                    'ra' => is_numeric($ra) ? floatval($ra) : null,
                                    'dec' => is_numeric($dec) ? floatval($dec) : null,
                                    'magnitude' => is_numeric($mag) ? floatval($mag) : null,
                                    'delta' => is_numeric($delta) ? floatval($delta) : null,
                                ];
                            }
                        }
                    }
                }
            }
        }
    }
    
    // Check if comet exists
    $stmt = $db->prepare("SELECT id FROM comets WHERE designation = ? LIMIT 1");
    $stmt->execute([$designation]);
    $existing = $stmt->fetch();
    
    // Store additional source URLs
    $source_urls = [
        'cobs' => $cobs_url,
        'nasa' => 'https://eyes.nasa.gov/apps/solar-system/#/c_2025_n1',
        'nasa_multimedia' => 'https://science.nasa.gov/solar-system/comets/3i-atlas/comet-3i-atlas-multimedia/',
        'theskylive' => 'https://theskylive.com/c2025n1-info'
    ];
    
    $raw_data = json_encode([
        'source_url' => $cobs_url,
        'source_urls' => $source_urls,
        'fetched_at' => $timestamp,
        'image_url' => $image_url,
        'image_urls' => $image_urls,
        'cached_images' => $cached_image_urls, // Store cached image info
        'html_snippet' => substr($html, 0, 5000) // Store first 5KB for debugging
    ]);
    
    if ($existing) {
        // Update existing
        $stmt = $db->prepare("
            UPDATE comets SET
                name = ?,
                perihelion_distance = ?,
                semi_major_axis = ?,
                eccentricity = ?,
                argument_of_perihelion = ?,
                longitude_ascending_node = ?,
                inclination = ?,
                orbital_period = ?,
                perihelion_time = ?,
                absolute_magnitude = ?,
                slope_parameter = ?,
                epoch = ?,
                source_url = ?,
                raw_data = ?,
                updated_at = ?
            WHERE id = ?
        ");
        
        $stmt->execute([
            $name,
            $orbital_elements['perihelion_distance'] ?? null,
            $orbital_elements['semi_major_axis'] ?? null,
            $orbital_elements['eccentricity'] ?? null,
            $orbital_elements['argument_of_perihelion'] ?? null,
            $orbital_elements['longitude_ascending_node'] ?? null,
            $orbital_elements['inclination'] ?? null,
            $orbital_elements['orbital_period'] ?? null,
            $orbital_elements['perihelion_time'] ?? null,
            $orbital_elements['absolute_magnitude'] ?? null,
            $orbital_elements['slope_parameter'] ?? null,
            $orbital_elements['epoch'] ?? null,
            $cobs_url,
            $raw_data,
            $timestamp,
            $existing['id']
        ]);
        
        $comet_id = $existing['id'];
        logMessage("Updated Comet 3I/Atlas data");
    } else {
        // Insert new
        $stmt = $db->prepare("
            INSERT INTO comets (
                designation, name, perihelion_distance, semi_major_axis, eccentricity,
                argument_of_perihelion, longitude_ascending_node, inclination,
                orbital_period, perihelion_time, absolute_magnitude, slope_parameter,
                epoch, source_url, raw_data
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");
        
        $stmt->execute([
            $designation,
            $name,
            $orbital_elements['perihelion_distance'] ?? null,
            $orbital_elements['semi_major_axis'] ?? null,
            $orbital_elements['eccentricity'] ?? null,
            $orbital_elements['argument_of_perihelion'] ?? null,
            $orbital_elements['longitude_ascending_node'] ?? null,
            $orbital_elements['inclination'] ?? null,
            $orbital_elements['orbital_period'] ?? null,
            $orbital_elements['perihelion_time'] ?? null,
            $orbital_elements['absolute_magnitude'] ?? null,
            $orbital_elements['slope_parameter'] ?? null,
            $orbital_elements['epoch'] ?? null,
            $cobs_url,
            $raw_data
        ]);
        
        $comet_id = $db->lastInsertId();
        logMessage("Inserted Comet 3I/Atlas data");
    }
    
    // If no ephemeris data extracted from HTML, try to generate from orbital elements
    if (empty($ephemeris_data) && !empty($orbital_elements) && $comet_id) {
        logMessage("No ephemeris found in HTML, attempting to generate from orbital elements", 'INFO');
        
        // Check if we have the comet in the database and get orbital elements from there
        $stmt = $db->prepare("SELECT * FROM comets WHERE id = ? LIMIT 1");
        $stmt->execute([$comet_id]);
        $comet_data = $stmt->fetch();
        
        if ($comet_data) {
            // Use orbital elements from database (already parsed and cleaned)
            $db_orbital_elements = [
                'perihelion_distance' => $comet_data['perihelion_distance'] ?? null,
                'eccentricity' => $comet_data['eccentricity'] ?? null,
                'inclination' => $comet_data['inclination'] ?? null,
                'argument_of_perihelion' => $comet_data['argument_of_perihelion'] ?? null,
                'longitude_ascending_node' => $comet_data['longitude_ascending_node'] ?? null,
                'perihelion_time' => $comet_data['perihelion_time'] ?? null,
                'orbital_period' => $comet_data['orbital_period'] ?? null,
                'absolute_magnitude' => $comet_data['absolute_magnitude'] ?? null,
                'semi_major_axis' => $comet_data['semi_major_axis'] ?? null,
            ];
            
            // First try JPL Horizons API (skip SSL verification for now)
            $start_date = date('Y-m-d', strtotime('-30 days'));
            $end_date = date('Y-m-d', strtotime('+30 days'));
            $jpl_ephemeris = fetchJPLHorizonsEphemeris($designation, $start_date, $end_date);
            
            if ($jpl_ephemeris && !empty($jpl_ephemeris)) {
                logMessage("Generated " . count($jpl_ephemeris) . " ephemeris points from JPL Horizons", 'INFO');
                $ephemeris_data = $jpl_ephemeris;
            } else {
                // Fallback to local calculation from orbital elements
                logMessage("JPL Horizons failed, using local calculation", 'INFO');
                $generated_ephemeris = generateEphemerisFromOrbitalElements($db_orbital_elements, 30, 30);
                if ($generated_ephemeris && !empty($generated_ephemeris)) {
                    logMessage("Generated " . count($generated_ephemeris) . " ephemeris points from orbital elements", 'INFO');
                    $ephemeris_data = $generated_ephemeris;
                } else {
                    logMessage("Failed to generate ephemeris - missing required orbital elements", 'WARNING');
                }
            }
        }
    }
    
    // Store ephemeris data if found
    if (!empty($ephemeris_data) && $comet_id) {
        $ephInserted = 0;
        $ephUpdated = 0;
        
        foreach ($ephemeris_data as $eph) {
            // Check if ephemeris entry already exists
            $checkStmt = $db->prepare("
                SELECT id FROM comet_ephemeris 
                WHERE comet_id = ? AND date_utc = ?
                LIMIT 1
            ");
            $checkStmt->execute([$comet_id, $eph['date_utc']]);
            $existingEph = $checkStmt->fetch();
            
            if ($existingEph) {
                // Update existing
                $updateStmt = $db->prepare("
                    UPDATE comet_ephemeris SET
                        ra = ?, `dec` = ?, magnitude = ?, delta = ?
                    WHERE id = ?
                ");
                $updateStmt->execute([
                    $eph['ra'],
                    $eph['dec'],
                    $eph['magnitude'],
                    $eph['delta'],
                    $existingEph['id']
                ]);
                $ephUpdated++;
            } else {
                // Insert new
                $insertStmt = $db->prepare("
                    INSERT INTO comet_ephemeris (
                        comet_id, date_utc, ra, `dec`, magnitude, delta
                    ) VALUES (?, ?, ?, ?, ?, ?)
                ");
                $insertStmt->execute([
                    $comet_id,
                    $eph['date_utc'],
                    $eph['ra'],
                    $eph['dec'],
                    $eph['magnitude'],
                    $eph['delta']
                ]);
                $ephInserted++;
            }
        }
        
        if ($ephInserted > 0 || $ephUpdated > 0) {
            logMessage("Ephemeris data: $ephInserted inserted, $ephUpdated updated");
        }
    }
    
    logMessage("Comet 3I/Atlas fetch complete");
    exit(0);
    
} catch (Exception $e) {
    logMessage("Error fetching Comet 3I/Atlas data: " . $e->getMessage(), 'ERROR');
    exit(1);
}


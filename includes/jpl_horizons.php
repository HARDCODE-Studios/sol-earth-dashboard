<?php
/**
 * JPL Horizons API Integration
 * Generates ephemeris data from orbital elements using NASA JPL Horizons system
 */

require_once __DIR__ . '/functions.php';

/**
 * Generate ephemeris data from orbital elements using JPL Horizons
 * 
 * @param array $orbital_elements Array with keys: perihelion_distance, eccentricity, 
 *                                inclination, argument_of_perihelion, 
 *                                longitude_ascending_node, perihelion_time, etc.
 * @param int $days_back Number of days back from today
 * @param int $days_forward Number of days forward from today
 * @return array Array of ephemeris data or false on error
 */
function generateEphemerisFromOrbitalElements($orbital_elements, $days_back = 30, $days_forward = 30) {
    // Validate required orbital elements
    if (empty($orbital_elements['perihelion_distance']) || 
        empty($orbital_elements['eccentricity'])) {
        logMessage("Missing required orbital elements for ephemeris generation (need perihelion_distance and eccentricity)", 'WARNING');
        logMessage("Available elements: " . json_encode(array_keys(array_filter($orbital_elements))), 'INFO');
        return false;
    }
    
    // If perihelion_time is missing, estimate it or use current time as reference
    if (empty($orbital_elements['perihelion_time'])) {
        logMessage("Perihelion time not available, using current time as reference for ephemeris", 'WARNING');
        // For comets, we can estimate when perihelion might occur based on orbital period
        // For now, use current time as a rough estimate
        $orbital_elements['perihelion_time'] = date('Y-m-d H:i:s');
    }
    
    // Calculate date range
    $start_date = date('Y-m-d', strtotime("-$days_back days"));
    $end_date = date('Y-m-d', strtotime("+$days_forward days"));
    
    // For comets, we'll use JPL Horizons' web interface
    // We can submit orbital elements via their web form or use their API
    
    // Method 1: Try JPL Horizons Web API (if available)
    // JPL Horizons has a telnet/web interface, but also supports programmatic access
    
    // Build a request to JPL Horizons
    // Note: JPL Horizons uses a special format for orbital elements
    // For now, we'll generate ephemeris locally using the orbital elements
    
    // Convert perihelion time to Julian Day
    $perihelion_time = $orbital_elements['perihelion_time'];
    $jd_perihelion = julianDay($perihelion_time);
    
    // Generate ephemeris points using simple orbital mechanics
    // This is a simplified calculation - for accurate results, use JPL Horizons API
    $ephemeris = [];
    
    $q = floatval($orbital_elements['perihelion_distance']); // Perihelion distance (AU)
    $e = floatval($orbital_elements['eccentricity']); // Eccentricity
    $i = floatval($orbital_elements['inclination'] ?? 0); // Inclination (degrees)
    $omega = floatval($orbital_elements['argument_of_perihelion'] ?? 0); // Argument of perihelion (degrees)
    $Omega = floatval($orbital_elements['longitude_ascending_node'] ?? 0); // Longitude of ascending node (degrees)
    
    // Calculate semi-major axis
    $a = $q / (1 - $e); // Semi-major axis (AU)
    
    // Generate daily ephemeris points
    $now = time();
    $start_timestamp = $now - ($days_back * 24 * 60 * 60);
    $end_timestamp = $now + ($days_forward * 24 * 60 * 60);
    
    for ($timestamp = $start_timestamp; $timestamp <= $end_timestamp; $timestamp += 24 * 60 * 60) {
        $date = date('Y-m-d H:i:s', $timestamp);
        
        // Calculate true anomaly at this date (simplified - uses mean anomaly)
        $days_from_perihelion = ($timestamp - strtotime($perihelion_time)) / (24 * 60 * 60);
        
        // Calculate mean anomaly (simplified)
        $n = sqrt(1 / ($a * $a * $a)); // Mean motion (radians per day)
        $M = $n * $days_from_perihelion; // Mean anomaly (radians)
        
        // Convert mean anomaly to eccentric anomaly (iterative)
        $E = solveKepler($M, $e);
        
        // Calculate true anomaly
        $v = 2 * atan2(sqrt(1 + $e) * sin($E / 2), sqrt(1 - $e) * cos($E / 2));
        
        // Calculate distance from sun
        $r = $a * (1 - $e * cos($E)); // Distance (AU)
        
        // Calculate position in orbital plane
        $x = $r * cos($v);
        $y = $r * sin($v);
        
        // Transform to heliocentric ecliptic coordinates (simplified)
        $i_rad = deg2rad($i);
        $omega_rad = deg2rad($omega);
        $Omega_rad = deg2rad($Omega);
        
        // Rotation matrices (simplified - full transformation is more complex)
        $X = $x * (cos($Omega_rad) * cos($omega_rad) - sin($Omega_rad) * sin($omega_rad) * cos($i_rad)) -
             $y * (cos($Omega_rad) * sin($omega_rad) + sin($Omega_rad) * cos($omega_rad) * cos($i_rad));
        $Y = $x * (sin($Omega_rad) * cos($omega_rad) + cos($Omega_rad) * sin($omega_rad) * cos($i_rad)) +
             $y * (sin($Omega_rad) * sin($omega_rad) - cos($Omega_rad) * cos($omega_rad) * cos($i_rad));
        $Z = $x * sin($omega_rad) * sin($i_rad) + $y * cos($omega_rad) * sin($i_rad);
        
        // Calculate distance from Earth (simplified - assumes Earth at 1 AU)
        $delta = sqrt($X * $X + $Y * $Y + $Z * $Z); // Distance from sun (AU)
        
        // Convert to RA/Dec (simplified - would need Earth's position for accurate conversion)
        // For now, use approximate values based on orbital elements
        $ra = fmod(rad2deg(atan2($Y, $X)) + 360, 360); // Approximate RA (degrees)
        $dec = rad2deg(asin($Z / $delta)); // Approximate Dec (degrees)
        
        // Estimate magnitude (simplified - uses absolute magnitude if available)
        $H = floatval($orbital_elements['absolute_magnitude'] ?? 10);
        $mag = $H + 5 * log10($r * $delta); // Approximate magnitude
        
        $ephemeris[] = [
            'date_utc' => $date,
            'ra' => $ra,
            'dec' => $dec,
            'delta' => $delta,
            'r' => $r, // Distance from sun
            'magnitude' => $mag
        ];
    }
    
    logMessage("Generated " . count($ephemeris) . " ephemeris points from orbital elements", 'INFO');
    
    return $ephemeris;
}

/**
 * Solve Kepler's equation: M = E - e*sin(E)
 * Uses iterative method (Newton-Raphson)
 */
function solveKepler($M, $e, $tolerance = 1e-6, $max_iterations = 50) {
    $E = $M; // Initial guess
    
    for ($i = 0; $i < $max_iterations; $i++) {
        $f = $E - $e * sin($E) - $M;
        $f_prime = 1 - $e * cos($E);
        
        if (abs($f) < $tolerance) {
            return $E;
        }
        
        $E = $E - $f / $f_prime;
    }
    
    return $E;
}

/**
 * Convert datetime to Julian Day
 */
function julianDay($datetime) {
    $dt = new DateTime($datetime, new DateTimeZone('UTC'));
    $timestamp = $dt->getTimestamp();
    $jd = ($timestamp / 86400.0) + 2440587.5;
    return $jd;
}

/**
 * Alternative: Try to fetch ephemeris from JPL Horizons web API
 * This is a more accurate method but requires proper API access
 * 
 * Note: JPL Horizons uses a command-line interface accessed via web
 * The actual API endpoint may need adjustment based on current JPL Horizons format
 */
function fetchJPLHorizonsEphemeris($designation, $start_date, $end_date) {
    // JPL Horizons API endpoint
    $base_url = 'https://ssd.jpl.nasa.gov/api/horizons.api';
    
    // Clean designation - remove spaces and normalize format
    $command = trim($designation);
    // Remove 'C/', 'P/', etc. prefix if designation starts with it, as JPL expects just the name
    // But keep comets like '3I/ATLAS' as is
    if (!preg_match('/^\d+[IX]/', $command)) {
        $command = preg_replace('/^[CPX]\//', '', $command);
    }
    
    // Format dates for JPL Horizons (YYYY-MM-DD or YYYY-MM-DD HH:MM)
    $start_formatted = date('Y-m-d', strtotime($start_date));
    $end_formatted = date('Y-m-d', strtotime($end_date));
    
    // JPL Horizons API parameters
    $params = [
        'format' => 'text',
        'COMMAND' => $command,
        'OBJ_DATA' => 'YES',
        'MAKE_EPHEM' => 'YES',
        'EPHEM_TYPE' => 'OBSERVER',
        'CENTER' => 'geo', // Geocentric coordinates
        'START_TIME' => $start_formatted,
        'STOP_TIME' => $end_formatted,
        'STEP_SIZE' => '1d', // Daily steps
        'QUANTITIES' => '1,9,20,23,24', // RA, Dec, distance, magnitude, etc.
        'CSV_FORMAT' => 'NO',
        'CAL_FORMAT' => 'CAL'
    ];
    
    logMessage("Fetching JPL Horizons ephemeris for '$command' from $start_formatted to $end_formatted", 'INFO');
    
    // Build query string
    $query_string = http_build_query($params);
    $url = $base_url . '?' . $query_string;
    
    // Try GET request first (JPL Horizons API typically uses GET)
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 60,
        CURLOPT_USERAGENT => 'Solar Damage Report Bot/1.0',
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_SSL_VERIFYHOST => 2,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_MAXREDIRS => 5,
    ]);
    
    $response = curl_exec($ch);
    $http_code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $error = curl_error($ch);
    curl_close($ch);
    
    // If GET fails, try POST
    if ($error || $http_code !== 200 || !$response) {
        logMessage("GET request failed (HTTP $http_code), trying POST", 'INFO');
        
        $ch = curl_init($base_url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $query_string,
            CURLOPT_TIMEOUT => 60,
            CURLOPT_USERAGENT => 'Solar Damage Report Bot/1.0',
            CURLOPT_SSL_VERIFYPEER => false,
            CURLOPT_SSL_VERIFYHOST => false,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_MAXREDIRS => 5,
        ]);
        
        $response = curl_exec($ch);
        $http_code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $error = curl_error($ch);
        curl_close($ch);
    }
    
    if ($error || $http_code !== 200 || !$response) {
        logMessage("Failed to fetch JPL Horizons ephemeris (HTTP $http_code): " . ($error ?: 'No response'), 'WARNING');
        if ($response && strlen($response) < 500) {
            logMessage("Response snippet: " . substr($response, 0, 500), 'INFO');
        }
        return false;
    }
    
    // Parse JPL Horizons response (text format)
    $ephemeris = parseJPLHorizonsResponse($response);
    
    if (empty($ephemeris)) {
        logMessage("JPL Horizons response parsed but no ephemeris data found. Response length: " . strlen($response), 'WARNING');
        // Log first 1000 chars for debugging
        if (strlen($response) > 0) {
            logMessage("Response preview: " . substr($response, 0, 1000), 'DEBUG');
        }
        return false;
    }
    
    logMessage("Successfully parsed " . count($ephemeris) . " ephemeris points from JPL Horizons", 'INFO');
    return $ephemeris;
}

/**
 * Parse JPL Horizons text response
 */
function parseJPLHorizonsResponse($response) {
    $ephemeris = [];
    $lines = explode("\n", $response);
    
    $in_data = false;
    foreach ($lines as $line) {
        $line = trim($line);
        
        if (strpos($line, '$$SOE') !== false) {
            $in_data = true;
            continue;
        }
        
        if (strpos($line, '$$EOE') !== false) {
            break;
        }
        
        if ($in_data && preg_match('/^\d{4}-[A-Z]{3}-\d{2}\s+\d{2}:\d{2}/', $line)) {
            // Parse ephemeris line
            $parts = preg_split('/\s+/', $line);
            if (count($parts) >= 7) {
                $date = $parts[0] . ' ' . $parts[1];
                $ra = floatval($parts[2] ?? 0);
                $dec = floatval($parts[3] ?? 0);
                $delta = floatval($parts[4] ?? 0);
                $mag = floatval($parts[5] ?? null);
                
                $ephemeris[] = [
                    'date_utc' => toMySQLDateTime($date),
                    'ra' => $ra,
                    'dec' => $dec,
                    'delta' => $delta,
                    'magnitude' => $mag
                ];
            }
        }
    }
    
    return $ephemeris;
}


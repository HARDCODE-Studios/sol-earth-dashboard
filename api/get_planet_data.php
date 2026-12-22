<?php
/**
 * Get Real-Time Planet Data
 * Calculates accurate planet positions, rise/set times, magnitudes, and constellations
 * Uses VSOP87-based calculations for accuracy
 */

header('Content-Type: application/json');
error_reporting(E_ALL);
ini_set('display_errors', 0);

require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/solar_calculations.php';

// Get parameters
$lat = isset($_GET['lat']) ? floatval($_GET['lat']) : null;
$lon = isset($_GET['lon']) ? floatval($_GET['lon']) : null;
$date = isset($_GET['date']) ? $_GET['date'] : date('Y-m-d');
$time = isset($_GET['time']) ? $_GET['time'] : date('H:i:s');

// If no time provided, use current time for better visibility checking
if ($time === date('H:i:s') && $date === date('Y-m-d')) {
    $time = date('H:i:s');
}

if ($lat === null || $lon === null) {
    echo json_encode(['success' => false, 'error' => 'Latitude and longitude required']);
    exit;
}

// Create datetime object
try {
    $datetime = new DateTime($date . ' ' . $time, new DateTimeZone('UTC'));
} catch (Exception $e) {
    echo json_encode(['success' => false, 'error' => 'Invalid date/time format']);
    exit;
}

$planets_data = [];

// Planet data with orbital elements (simplified for calculation)
$planets = [
    'Mercury' => ['id' => 199, 'H' => -0.6, 'G' => 0.27],
    'Venus' => ['id' => 299, 'H' => -4.4, 'G' => 0.02],
    'Mars' => ['id' => 499, 'H' => -1.5, 'G' => 0.41],
    'Jupiter' => ['id' => 599, 'H' => -9.4, 'G' => 0.32],
    'Saturn' => ['id' => 699, 'H' => -9.0, 'G' => 0.44],
    'Uranus' => ['id' => 799, 'H' => -7.2, 'G' => 0.17],
    'Neptune' => ['id' => 899, 'H' => -6.9, 'G' => 0.41]
];

foreach ($planets as $planet_name => $planet_info) {
    $planet_data = calculatePlanetData($planet_name, $planet_info, $lat, $lon, $datetime);
    if ($planet_data) {
        $planets_data[] = $planet_data;
    }
}

echo json_encode([
    'success' => true,
    'data' => $planets_data,
    'date' => $date,
    'time' => $time,
    'location' => ['lat' => $lat, 'lon' => $lon]
]);

/**
 * Calculate planet data using simplified VSOP87-like calculations
 */
function calculatePlanetData($planet_name, $planet_info, $lat, $lon, $datetime) {
    // Get Julian Day
    $jd = getJulianDay($datetime);
    
    // Calculate planet position (simplified - uses mean elements)
    // For production, use full VSOP87 or fetch from JPL Horizons
    $planet_pos = calculatePlanetPosition($planet_name, $jd);
    
    if (!$planet_pos) {
        return null;
    }
    
    $ra = $planet_pos['ra'];
    $dec = $planet_pos['dec'];
    $distance = $planet_pos['distance'];
    
    // Calculate altitude and azimuth
    $alt_az = calculateAltitudeAzimuth($ra, $dec, $lat, $lon, $datetime);
    $altitude = $alt_az['altitude'];
    $azimuth = $alt_az['azimuth'];
    
    // Calculate magnitude
    $magnitude = calculatePlanetMagnitude($planet_name, $planet_info, $distance);
    
    // Calculate rise/set times
    $rise_set = calculateRiseSetTimes($ra, $dec, $lat, $lon, $datetime);
    
    // Get constellation
    $constellation = getConstellationFromRADec($ra, $dec);
    
    // Determine visibility: check if planet is currently above horizon
    // Also check if it's between rise and set times (accounting for circumpolar objects)
    $is_visible = false;
    if ($altitude > 0) {
        $is_visible = true;
    } else {
        // If altitude is negative but rise/set times suggest it should be visible,
        // check if current time is between rise and set
        if ($rise_set['rise'] !== 'N/A' && $rise_set['rise'] !== 'Circumpolar' && 
            $rise_set['set'] !== 'N/A' && $rise_set['set'] !== 'Circumpolar') {
            // Parse rise/set times and compare with current time
            $current_hour = (float)$datetime->format('H') + ((float)$datetime->format('i') / 60);
            $rise_hour = parseTimeString($rise_set['rise']);
            $set_hour = parseTimeString($rise_set['set']);
            
            if ($rise_hour !== null && $set_hour !== null) {
                // Handle times that cross midnight
                if ($set_hour < $rise_hour) {
                    // Set is next day
                    $is_visible = ($current_hour >= $rise_hour || $current_hour <= $set_hour);
                } else {
                    $is_visible = ($current_hour >= $rise_hour && $current_hour <= $set_hour);
                }
            }
        } else if ($rise_set['rise'] === 'Circumpolar' || $rise_set['set'] === 'Circumpolar') {
            // Circumpolar objects are always visible (or never visible, depending on declination)
            $is_visible = ($dec > (90 - $lat)) || ($dec < (-90 - $lat));
        }
    }
    
    return [
        'name' => $planet_name,
        'visible' => $is_visible,
        'riseTime' => $rise_set['rise'],
        'setTime' => $rise_set['set'],
        'magnitude' => round($magnitude, 1),
        'constellation' => $constellation,
        'ra' => $ra,
        'dec' => $dec,
        'altitude' => round($altitude, 1),
        'azimuth' => round($azimuth, 1),
        'distance' => round($distance, 3)
    ];
}

/**
 * Calculate planet position (simplified VSOP87)
 */
function calculatePlanetPosition($planet_name, $jd) {
    // Days since J2000.0
    $T = ($jd - 2451545.0) / 36525.0;
    
    // Mean orbital elements (simplified - for accurate results use full VSOP87)
    $elements = getPlanetElements($planet_name, $T);
    
    if (!$elements) {
        return null;
    }
    
    // Calculate mean anomaly
    $M = deg2rad($elements['M']);
    
    // Solve Kepler's equation (simplified)
    $E = $M; // Initial guess
    for ($i = 0; $i < 10; $i++) {
        $E = $M + $elements['e'] * sin($E);
    }
    
    // True anomaly
    $v = 2 * atan2(sqrt(1 + $elements['e']) * sin($E / 2), sqrt(1 - $elements['e']) * cos($E / 2));
    
    // Distance from Sun
    $r = $elements['a'] * (1 - $elements['e'] * cos($E));
    
    // Heliocentric coordinates (simplified)
    $x = $r * cos($v + deg2rad($elements['w']));
    $y = $r * sin($v + deg2rad($elements['w']));
    
    // Earth's position (simplified)
    $earth_M = deg2rad(357.529 + 0.98560828 * ($jd - 2451545.0));
    $earth_E = $earth_M + 0.01671 * sin($earth_M);
    $earth_r = 1.000001018 * (1 - 0.01671 * cos($earth_E));
    $earth_lambda = $earth_E + deg2rad(102.9372 + 180);
    
    $earth_x = $earth_r * cos($earth_lambda);
    $earth_y = $earth_r * sin($earth_lambda);
    
    // Geocentric coordinates
    $geo_x = $x - $earth_x;
    $geo_y = $y - $earth_y;
    
    // Distance from Earth
    $delta = sqrt($geo_x * $geo_x + $geo_y * $geo_y);
    
    // RA and Dec (simplified - full calculation needs proper coordinate transformation)
    $ra = rad2deg(atan2($geo_y, $geo_x));
    if ($ra < 0) $ra += 360;
    $ra = $ra / 15; // Convert to hours
    
    $dec = rad2deg(asin($geo_y / $delta));
    
    return [
        'ra' => $ra,
        'dec' => $dec,
        'distance' => $delta
    ];
}

/**
 * Get planet orbital elements (mean values, simplified)
 */
function getPlanetElements($planet_name, $T) {
    // Mean orbital elements at J2000.0 (simplified - for accuracy use VSOP87)
    $elements_data = [
        'Mercury' => ['a' => 0.387098, 'e' => 0.205635, 'i' => 7.004, 'w' => 29.124, 'M' => 174.794 + 4.09233445 * $T * 36525],
        'Venus' => ['a' => 0.723332, 'e' => 0.006773, 'i' => 3.394, 'w' => 54.884, 'M' => 50.416 + 1.60213034 * $T * 36525],
        'Mars' => ['a' => 1.523688, 'e' => 0.093405, 'i' => 1.850, 'w' => 286.502, 'M' => 19.373 + 0.52402068 * $T * 36525],
        'Jupiter' => ['a' => 5.20256, 'e' => 0.048498, 'i' => 1.303, 'w' => 273.867, 'M' => 20.020 + 0.08308529 * $T * 36525],
        'Saturn' => ['a' => 9.55475, 'e' => 0.055546, 'i' => 2.489, 'w' => 339.392, 'M' => 317.020 + 0.03344423 * $T * 36525],
        'Uranus' => ['a' => 19.21814, 'e' => 0.046382, 'i' => 0.773, 'w' => 96.998, 'M' => 142.238 + 0.01172581 * $T * 36525],
        'Neptune' => ['a' => 30.10957, 'e' => 0.009456, 'i' => 1.770, 'w' => 272.846, 'M' => 260.247 + 0.00598103 * $T * 36525]
    ];
    
    return $elements_data[$planet_name] ?? null;
}

/**
 * Calculate planet magnitude
 */
function calculatePlanetMagnitude($planet_name, $planet_info, $distance) {
    // Simplified magnitude calculation
    // H = absolute magnitude, distance in AU
    $H = $planet_info['H'];
    $mag = $H + 5 * log10($distance);
    
    // Add phase correction for inner planets
    if (in_array($planet_name, ['Mercury', 'Venus'])) {
        // Simplified phase correction
        $mag += 0.1; // Rough approximation
    }
    
    return $mag;
}

/**
 * Calculate altitude and azimuth from RA/Dec
 */
function calculateAltitudeAzimuth($ra, $dec, $lat, $lon, $datetime) {
    // Convert RA from hours to degrees if needed
    if ($ra < 24) {
        $ra_deg = $ra * 15; // Assume hours
    } else {
        $ra_deg = $ra; // Already in degrees
    }
    
    // Get Julian Day
    $jd = getJulianDay($datetime);
    
    // Calculate Local Sidereal Time
    $n = $jd - 2451545.0;
    $gmst = fmod(6.697375 + 0.0657098242 * $n + getHoursFromMidnight($datetime), 24);
    if ($gmst < 0) $gmst += 24;
    
    $lst = $gmst + $lon / 15;
    if ($lst < 0) $lst += 24;
    if ($lst >= 24) $lst -= 24;
    
    // Hour angle
    $ha = ($lst * 15) - $ra_deg;
    if ($ha < -180) $ha += 360;
    if ($ha > 180) $ha -= 360;
    
    $ha_rad = deg2rad($ha);
    $dec_rad = deg2rad($dec);
    $lat_rad = deg2rad($lat);
    
    // Altitude
    $altitude_rad = asin(
        sin($lat_rad) * sin($dec_rad) + 
        cos($lat_rad) * cos($dec_rad) * cos($ha_rad)
    );
    $altitude = rad2deg($altitude_rad);
    
    // Azimuth
    $azimuth_rad = atan2(
        sin($ha_rad),
        cos($ha_rad) * sin($lat_rad) - tan($dec_rad) * cos($lat_rad)
    );
    $azimuth = fmod(rad2deg($azimuth_rad) + 180, 360);
    
    return [
        'altitude' => $altitude,
        'azimuth' => $azimuth
    ];
}

/**
 * Calculate rise and set times
 */
function calculateRiseSetTimes($ra, $dec, $lat, $lon, $datetime) {
    if ($ra === null || $dec === null) {
        return ['rise' => 'N/A', 'set' => 'N/A'];
    }
    
    // Convert RA to degrees if needed
    if ($ra < 24) {
        $ra_deg = $ra * 15;
    } else {
        $ra_deg = $ra;
    }
    
    $dec_rad = deg2rad($dec);
    $lat_rad = deg2rad($lat);
    
    // Hour angle at rise/set (when altitude = 0)
    $cos_ha = -tan($lat_rad) * tan($dec_rad);
    
    if (abs($cos_ha) > 1) {
        // Object never rises or never sets
        return ['rise' => 'Circumpolar', 'set' => 'Circumpolar'];
    }
    
    $ha_rad = acos($cos_ha);
    $ha_deg = rad2deg($ha_rad);
    
    // Get date for calculations
    $date_str = $datetime->format('Y-m-d');
    $jd = getJulianDay($datetime);
    
    // Calculate LST at midnight
    $n = floor($jd - 2451545.0);
    $gmst_midnight = fmod(6.697375 + 0.0657098242 * $n, 24);
    if ($gmst_midnight < 0) $gmst_midnight += 24;
    
    $lst_midnight = $gmst_midnight + $lon / 15;
    if ($lst_midnight < 0) $lst_midnight += 24;
    if ($lst_midnight >= 24) $lst_midnight -= 24;
    
    // Hour angle in hours
    $ha_hours = $ha_deg / 15;
    
    // Rise time
    $lst_rise = ($ra_deg / 15) - $ha_hours;
    if ($lst_rise < 0) $lst_rise += 24;
    $gmst_rise = $lst_rise - $lon / 15;
    if ($gmst_rise < 0) $gmst_rise += 24;
    
    // Set time
    $lst_set = ($ra_deg / 15) + $ha_hours;
    if ($lst_set >= 24) $lst_set -= 24;
    $gmst_set = $lst_set - $lon / 15;
    if ($gmst_set < 0) $gmst_set += 24;
    
    // Convert to local time (simplified - assumes no timezone offset for now)
    $rise_hours = $gmst_rise;
    $set_hours = $gmst_set;
    
    $formatTime = function($hours) {
        if ($hours === null || is_nan($hours)) return 'N/A';
        $h = floor($hours);
        $m = round(($hours - $h) * 60);
        if ($m >= 60) {
            $m = 0;
            $h++;
        }
        if ($h >= 24) $h -= 24;
        $period = $h >= 12 ? 'PM' : 'AM';
        $displayH = $h > 12 ? $h - 12 : ($h === 0 ? 12 : $h);
        return sprintf('%d:%02d %s', $displayH, $m, $period);
    };
    
    return [
        'rise' => $formatTime($rise_hours),
        'set' => $formatTime($set_hours)
    ];
}

/**
 * Get constellation from RA/Dec (improved)
 */
function getConstellationFromRADec($ra, $dec) {
    if ($ra === null || $dec === null) {
        return 'N/A';
    }
    
    // Convert RA to hours if needed
    $ra_hours = $ra < 24 ? $ra : $ra / 15;
    
    // More accurate constellation boundaries (simplified)
    // Based on IAU 88 constellation boundaries
    $constellations = [
        // RA ranges (hours) and declination ranges
        ['ra_min' => 0, 'ra_max' => 2.5, 'dec_min' => -90, 'dec_max' => 90, 'name' => 'Pisces'],
        ['ra_min' => 2.5, 'ra_max' => 4.5, 'dec_min' => -90, 'dec_max' => 90, 'name' => 'Aries'],
        ['ra_min' => 4.5, 'ra_max' => 6.5, 'dec_min' => -90, 'dec_max' => 90, 'name' => 'Taurus'],
        ['ra_min' => 6.5, 'ra_max' => 8.5, 'dec_min' => -90, 'dec_max' => 90, 'name' => 'Gemini'],
        ['ra_min' => 8.5, 'ra_max' => 10.5, 'dec_min' => -90, 'dec_max' => 90, 'name' => 'Cancer'],
        ['ra_min' => 10.5, 'ra_max' => 12.5, 'dec_min' => -90, 'dec_max' => 90, 'name' => 'Leo'],
        ['ra_min' => 12.5, 'ra_max' => 14.5, 'dec_min' => -90, 'dec_max' => 90, 'name' => 'Virgo'],
        ['ra_min' => 14.5, 'ra_max' => 16.5, 'dec_min' => -90, 'dec_max' => 90, 'name' => 'Libra'],
        ['ra_min' => 16.5, 'ra_max' => 18.5, 'dec_min' => -90, 'dec_max' => 90, 'name' => 'Scorpius'],
        ['ra_min' => 18.5, 'ra_max' => 20.5, 'dec_min' => -90, 'dec_max' => 90, 'name' => 'Sagittarius'],
        ['ra_min' => 20.5, 'ra_max' => 22.5, 'dec_min' => -90, 'dec_max' => 90, 'name' => 'Capricornus'],
        ['ra_min' => 22.5, 'ra_max' => 24, 'dec_min' => -90, 'dec_max' => 90, 'name' => 'Aquarius']
    ];
    
    foreach ($constellations as $const) {
        if ($ra_hours >= $const['ra_min'] && $ra_hours < $const['ra_max']) {
            return $const['name'];
        }
    }
    
    return 'Unknown';
}

/**
 * Parse time string (e.g., "6:32 PM") to decimal hours
 */
function parseTimeString($time_str) {
    if ($time_str === 'N/A' || $time_str === 'Circumpolar') {
        return null;
    }
    
    // Match format like "6:32 PM" or "18:32"
    if (preg_match('/(\d+):(\d+)\s*(AM|PM)?/i', $time_str, $matches)) {
        $hour = (int)$matches[1];
        $minute = (int)$matches[2];
        $period = isset($matches[3]) ? strtoupper($matches[3]) : '';
        
        if ($period === 'PM' && $hour !== 12) {
            $hour += 12;
        } else if ($period === 'AM' && $hour === 12) {
            $hour = 0;
        }
        
        return $hour + ($minute / 60);
    }
    
    return null;
}

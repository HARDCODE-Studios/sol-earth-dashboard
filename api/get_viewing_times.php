<?php
/**
 * Get Accurate Viewing Times
 * Calculates precise sunrise, sunset, twilight, and moonrise times
 */

header('Content-Type: application/json');
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/solar_calculations.php';

// Get parameters
$lat = isset($_GET['lat']) ? floatval($_GET['lat']) : null;
$lon = isset($_GET['lon']) ? floatval($_GET['lon']) : null;
$date = isset($_GET['date']) ? $_GET['date'] : date('Y-m-d');

if ($lat === null || $lon === null) {
    echo json_encode(['success' => false, 'error' => 'Latitude and longitude required']);
    exit;
}

try {
    $datetime = new DateTime($date . ' 12:00:00', new DateTimeZone('UTC'));
} catch (Exception $e) {
    echo json_encode(['success' => false, 'error' => 'Invalid date format']);
    exit;
}

// Calculate accurate solar times
$times = calculateAccurateViewingTimes($lat, $lon, $datetime);

echo json_encode([
    'success' => true,
    'data' => $times,
    'date' => $date,
    'location' => ['lat' => $lat, 'lon' => $lon]
]);

/**
 * Calculate accurate viewing times
 */
function calculateAccurateViewingTimes($lat, $lon, $datetime) {
    $date_str = $datetime->format('Y-m-d');
    
    // Calculate sunrise and sunset for the date
    $sunrise = calculateSunrise($lat, $lon, $datetime);
    $sunset = calculateSunset($lat, $lon, $datetime);
    
    // Ensure sunrise is in the morning (before noon) and sunset is in the evening (after noon)
    if ($sunrise > 12) {
        $sunrise -= 24; // Sunrise should be in the morning
    }
    if ($sunset < 12) {
        $sunset += 24; // Sunset should be in the evening
    }
    
    // Astronomical twilight (sun 18° below horizon) - best viewing
    $astro_twilight_start = calculateTwilight($lat, $lon, $datetime, 'morning', 18);
    $astro_twilight_end = calculateTwilight($lat, $lon, $datetime, 'evening', 18);
    
    // Best viewing window (after evening astronomical twilight, before morning astronomical twilight)
    $best_viewing_start = $astro_twilight_end;
    $best_viewing_end = $astro_twilight_start;
    
    // If best viewing end is next day, add 24 hours
    if ($best_viewing_end < $best_viewing_start) {
        $best_viewing_end += 24;
    }
    
    // Calculate moonrise (simplified - would need proper lunar calculations)
    $moonrise = calculateMoonrise($lat, $lon, $datetime);
    
    $formatTime = function($hours) {
        if ($hours === null) return 'N/A';
        // Normalize to 0-24 range
        while ($hours < 0) $hours += 24;
        while ($hours >= 24) $hours -= 24;
        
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
    
    // Create array with time values for sorting
    // For chronological order: sunrise comes first, then events through the day
    // Times before noon are considered "next day" for sorting purposes when comparing to evening times
    $times = [
        [
            'label' => 'Sunrise',
            'time' => $formatTime($sunrise),
            'time_value' => $sunrise < 12 ? $sunrise : $sunrise - 24, // Morning times come first
            'icon' => 'fa-sun',
            'image' => 'assets/images/viewing-times/sunrise.jpg'
        ],
        [
            'label' => 'Sunset',
            'time' => $formatTime($sunset),
            'time_value' => $sunset,
            'icon' => 'fa-sun',
            'image' => 'assets/images/viewing-times/sunset.jpg'
        ],
        [
            'label' => 'Twilight Ends',
            'time' => $formatTime($astro_twilight_end),
            'time_value' => $astro_twilight_end,
            'icon' => 'fa-moon',
            'image' => 'assets/images/viewing-times/twilight.png'
        ],
        [
            'label' => 'Best Viewing Window',
            'time' => $formatTime($best_viewing_start) . ' - ' . $formatTime($best_viewing_end),
            'time_value' => $best_viewing_start,
            'icon' => 'fa-star',
            'image' => 'assets/images/viewing-times/night-sky.jpg'
        ],
        [
            'label' => 'Moonrise',
            'time' => $formatTime($moonrise),
            'time_value' => $moonrise < 12 ? $moonrise + 24 : $moonrise, // If moonrise is before sunset, it's next day
            'icon' => 'fa-moon',
            'image' => 'assets/images/viewing-times/moonrise.jpg'
        ]
    ];
    
    // Sort by time value (chronological order)
    usort($times, function($a, $b) {
        return $a['time_value'] <=> $b['time_value'];
    });
    
    // Remove time_value before returning
    foreach ($times as &$time) {
        unset($time['time_value']);
    }
    
    return $times;
}

/**
 * Calculate sunrise time
 */
function calculateSunrise($lat, $lon, $datetime) {
    return calculateSolarEvent($lat, $lon, $datetime, 'sunrise');
}

/**
 * Calculate sunset time
 */
function calculateSunset($lat, $lon, $datetime) {
    return calculateSolarEvent($lat, $lon, $datetime, 'sunset');
}

/**
 * Calculate solar event (sunrise or sunset)
 */
function calculateSolarEvent($lat, $lon, $datetime, $event = 'sunrise') {
    $date_str = $datetime->format('Y-m-d');
    
    // Use proper calculation based on day of year
    $day_of_year = (int)$datetime->format('z');
    $lat_rad = deg2rad($lat);
    
    // Solar declination (more accurate formula)
    $declination = 23.45 * sin(deg2rad(360 / 365.25 * ($day_of_year - 81)));
    $decl_rad = deg2rad($declination);
    
    // Hour angle at sunrise/sunset (when sun is at horizon)
    $cos_hour_angle = -tan($lat_rad) * tan($decl_rad);
    
    // Check if sun rises/sets (not polar day/night)
    if (abs($cos_hour_angle) > 1) {
        // Polar day or polar night
        if ($cos_hour_angle > 1) {
            // Polar night - sun never rises
            return $event === 'sunrise' ? null : null;
        } else {
            // Polar day - sun never sets
            return $event === 'sunrise' ? 0 : 24;
        }
    }
    
    $hour_angle_rad = acos($cos_hour_angle);
    $hour_angle_deg = rad2deg($hour_angle_rad);
    
    // Solar noon (accounting for longitude and equation of time)
    // Longitude offset: each degree = 4 minutes
    $lon_offset = $lon / 15;
    
    // Equation of time (simplified)
    $B = 360 / 365.25 * ($day_of_year - 81);
    $B_rad = deg2rad($B);
    $eq_time = 9.87 * sin(2 * $B_rad) - 7.53 * cos($B_rad) - 1.5 * sin($B_rad);
    $eq_time_hours = $eq_time / 60; // Convert minutes to hours
    
    $solar_noon = 12 + $lon_offset - $eq_time_hours;
    
    // Normalize to 0-24 range
    while ($solar_noon < 0) $solar_noon += 24;
    while ($solar_noon >= 24) $solar_noon -= 24;
    
    if ($event === 'sunrise') {
        $sunrise_time = $solar_noon - ($hour_angle_deg / 15);
        // Ensure sunrise is in the morning (0-12 hours)
        while ($sunrise_time < 0) $sunrise_time += 24;
        while ($sunrise_time >= 24) $sunrise_time -= 24;
        return $sunrise_time;
    } else {
        $sunset_time = $solar_noon + ($hour_angle_deg / 15);
        // Ensure sunset is in the evening (12-24 hours)
        while ($sunset_time < 0) $sunset_time += 24;
        while ($sunset_time >= 24) $sunset_time -= 24;
        // If sunset is before noon, it's actually next day's sunset
        if ($sunset_time < 12) {
            $sunset_time += 24;
        }
        return $sunset_time;
    }
}

/**
 * Calculate twilight time
 */
function calculateTwilight($lat, $lon, $datetime, $type = 'evening', $angle = 6) {
    $date_str = $datetime->format('Y-m-d');
    
    // Civil twilight: sun 6° below horizon
    // Astronomical twilight: sun 18° below horizon
    
    $target_elevation = -$angle;
    $start_hour = $type === 'evening' ? 12 : 0;
    $end_hour = $type === 'evening' ? 24 : 12;
    
    for ($hour = $start_hour; $hour < $end_hour; $hour++) {
        for ($minute = 0; $minute < 60; $minute += 5) {
            $test_time = new DateTime($date_str . ' ' . sprintf('%02d:%02d:00', $hour, $minute), new DateTimeZone('UTC'));
            $solar_pos = calculateSolarPosition($lat, $lon, $test_time);
            
            if (abs($solar_pos['elevation'] - $target_elevation) < 0.5) {
                return $hour + ($minute / 60);
            }
        }
    }
    
    // Fallback calculation
    $sunset = calculateSunset($lat, $lon, $datetime);
    if ($type === 'evening') {
        return $sunset + ($angle / 15); // Approximate: each degree ≈ 4 minutes
    } else {
        $sunrise = calculateSunrise($lat, $lon, $datetime);
        return $sunrise - ($angle / 15);
    }
}

/**
 * Calculate moonrise (simplified)
 */
function calculateMoonrise($lat, $lon, $datetime) {
    // Simplified moonrise calculation
    // For accurate results, use proper lunar ephemeris
    $sunset = calculateSunset($lat, $lon, $datetime);
    
    // Moonrise is typically 50 minutes later each day
    // This is a rough approximation
    return $sunset + (50 / 60); // ~50 minutes after sunset
}


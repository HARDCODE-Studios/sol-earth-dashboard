<?php
/**
 * Get Moon Events for a specific date
 * Detects special moon events like supermoons, full moon names, blue moons, etc.
 */

header('Content-Type: application/json');
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/solar_calculations.php';

// Get parameters
$date = isset($_GET['date']) ? $_GET['date'] : date('Y-m-d');

try {
    $datetime = new DateTime($date . ' 12:00:00', new DateTimeZone('UTC'));
} catch (Exception $e) {
    echo json_encode(['success' => false, 'error' => 'Invalid date format']);
    exit;
}

$events = detectMoonEvents($datetime);

echo json_encode([
    'success' => true,
    'data' => $events,
    'date' => $date
]);

/**
 * Detect moon events for a given date
 */
function detectMoonEvents($datetime) {
    $events = [];
    $date_str = $datetime->format('Y-m-d');
    $month = (int)$datetime->format('n');
    $day = (int)$datetime->format('j');
    
    // Calculate moon phase and distance
    $moon_data = calculateMoonData($datetime);
    $phase = $moon_data['phase'];
    $illumination = $moon_data['illumination'];
    $distance = $moon_data['distance']; // in km
    $distance_au = $moon_data['distance_au'];
    
    // Check for full moon names (traditional names)
    if ($illumination >= 95) {
        $full_moon_name = getFullMoonName($month);
        if ($full_moon_name) {
            $next_date = calculateNextFullMoon($datetime);
            $prev_date = calculatePreviousFullMoon($datetime);
            
            $events[] = [
                'type' => 'full_moon_name',
                'name' => $full_moon_name['name'],
                'description' => $full_moon_name['description'],
                'wiki' => $full_moon_name['wiki'],
                'image' => 'assets/images/moon-phases/full.jpg',
                'current_date' => $date_str,
                'next_date' => $next_date ? $next_date->format('Y-m-d') : null,
                'previous_date' => $prev_date ? $prev_date->format('Y-m-d') : null,
                'frequency' => 'Monthly',
                'duration' => 'Peak illumination occurs at exact full moon time'
            ];
        }
    }
    
    // Check for Supermoon (full or new moon at perigee)
    // Supermoon: moon within 90% of perigee during full/new moon
    // Average perigee: ~363,300 km, average apogee: ~405,500 km
    $perigee_avg = 363300; // km
    $apogee_avg = 405500; // km
    $supermoon_threshold = $perigee_avg + (($apogee_avg - $perigee_avg) * 0.1); // 90% of range
    
    if (($illumination >= 95 || $illumination <= 5) && $distance <= $supermoon_threshold) {
        $next_date = calculateNextSupermoon($datetime, $illumination >= 95);
        $prev_date = calculatePreviousSupermoon($datetime, $illumination >= 95);
        $size_increase = round((($apogee_avg - $distance) / ($apogee_avg - $perigee_avg)) * 14, 1); // Up to 14% larger
        
        $events[] = [
            'type' => 'supermoon',
            'name' => $illumination >= 95 ? 'Supermoon' : 'New Supermoon',
            'description' => 'A ' . ($illumination >= 95 ? 'full' : 'new') . ' moon occurring at or near perigee (closest approach to Earth), making it appear ' . $size_increase . '% larger and brighter than usual.',
            'wiki' => 'Supermoon',
            'image' => 'assets/images/moon-phases/full.jpg',
            'current_date' => $date_str,
            'next_date' => $next_date ? $next_date->format('Y-m-d') : null,
            'previous_date' => $prev_date ? $prev_date->format('Y-m-d') : null,
            'frequency' => '3-4 times per year',
            'duration' => 'Visible for 1-2 days around peak',
            'distance_km' => round($distance),
            'size_increase' => $size_increase . '%'
        ];
    }
    
    // Check for Micromoon (full or new moon at apogee)
    $micromoon_threshold = $apogee_avg - (($apogee_avg - $perigee_avg) * 0.1); // 90% of range from other end
    
    if (($illumination >= 95 || $illumination <= 5) && $distance >= $micromoon_threshold) {
        $next_date = calculateNextMicromoon($datetime, $illumination >= 95);
        $prev_date = calculatePreviousMicromoon($datetime, $illumination >= 95);
        $size_decrease = round((($distance - $perigee_avg) / ($apogee_avg - $perigee_avg)) * 14, 1); // Up to 14% smaller
        
        $events[] = [
            'type' => 'micromoon',
            'name' => $illumination >= 95 ? 'Micromoon' : 'New Micromoon',
            'description' => 'A ' . ($illumination >= 95 ? 'full' : 'new') . ' moon occurring at or near apogee (farthest distance from Earth), making it appear ' . $size_decrease . '% smaller than usual.',
            'wiki' => 'Apogee',
            'image' => 'assets/images/moon-phases/full.jpg',
            'current_date' => $date_str,
            'next_date' => $next_date ? $next_date->format('Y-m-d') : null,
            'previous_date' => $prev_date ? $prev_date->format('Y-m-d') : null,
            'frequency' => '3-4 times per year',
            'duration' => 'Visible for 1-2 days around peak',
            'distance_km' => round($distance),
            'size_decrease' => $size_decrease . '%'
        ];
    }
    
    // Check for Blue Moon (second full moon in a calendar month)
    // This requires checking if there was another full moon earlier in the month
    if ($illumination >= 95) {
        $first_of_month = new DateTime($datetime->format('Y-m-01'), new DateTimeZone('UTC'));
        $has_earlier_full_moon = false;
        
        // Check first 15 days of month for another full moon
        for ($d = 1; $d < $day && $d <= 15; $d++) {
            $check_date = new DateTime($datetime->format("Y-m-{$d}"), new DateTimeZone('UTC'));
            $check_moon = calculateMoonData($check_date);
            if ($check_moon['illumination'] >= 95) {
                $has_earlier_full_moon = true;
                break;
            }
        }
        
        if ($has_earlier_full_moon) {
            $next_date = calculateNextBlueMoon($datetime);
            $prev_date = calculatePreviousBlueMoon($datetime);
            
            $events[] = [
                'type' => 'blue_moon',
                'name' => 'Blue Moon',
                'description' => 'The second full moon occurring within the same calendar month. Despite the name, the moon does not actually appear blue.',
                'wiki' => 'Blue_moon',
                'image' => 'assets/images/moon-phases/full.jpg',
                'current_date' => $date_str,
                'next_date' => $next_date ? $next_date->format('Y-m-d') : null,
                'previous_date' => $prev_date ? $prev_date->format('Y-m-d') : null,
                'frequency' => 'Every 2-3 years',
                'duration' => 'Occurs on the second full moon of the month'
            ];
        }
    }
    
    // Check for Harvest Moon (full moon nearest to autumnal equinox)
    // Typically occurs in September or October
    if ($illumination >= 95 && ($month == 9 || $month == 10)) {
        $equinox_date = $month == 9 ? 22 : 23; // Approximate equinox dates
        if (abs($day - $equinox_date) <= 7) { // Within a week
            $next_date = calculateNextHarvestMoon($datetime);
            $prev_date = calculatePreviousHarvestMoon($datetime);
            
            $events[] = [
                'type' => 'harvest_moon',
                'name' => 'Harvest Moon',
                'description' => 'The full moon occurring nearest to the autumnal equinox, traditionally providing extra light for farmers harvesting crops.',
                'wiki' => 'Harvest_moon',
                'image' => 'assets/images/moon-phases/full.jpg',
                'current_date' => $date_str,
                'next_date' => $next_date ? $next_date->format('Y-m-d') : null,
                'previous_date' => $prev_date ? $prev_date->format('Y-m-d') : null,
                'frequency' => 'Once per year (September or October)',
                'duration' => 'Occurs on the full moon closest to the autumnal equinox'
            ];
        }
    }
    
    // Check for Blood Moon (lunar eclipse during full moon)
    // Simplified check - would need proper eclipse calculations for accuracy
    // For now, we'll note that this requires more complex calculations
    
    return $events;
}

/**
 * Calculate moon data (phase, illumination, distance)
 */
function calculateMoonData($datetime) {
    $jd = getJulianDay($datetime);
    
    // Days since J2000.0
    $days_since_j2000 = $jd - 2451545.0;
    
    // Mean elongation of the Moon
    $D = fmod(297.8501921 + 445267.1114034 * $days_since_j2000 / 36525.0, 360);
    if ($D < 0) $D += 360;
    
    // Mean anomaly of the Sun
    $M = fmod(357.5291092 + 35999.0502909 * $days_since_j2000 / 36525.0, 360);
    if ($M < 0) $M += 360;
    
    // Mean anomaly of the Moon
    $F = fmod(134.9633964 + 477198.8675055 * $days_since_j2000 / 36525.0, 360);
    if ($F < 0) $F += 360;
    
    // Moon's age (days since new moon)
    $age = fmod($D - $M, 360);
    if ($age < 0) $age += 360;
    $age_days = ($age / 360.0) * 29.53058867;
    
    // Illumination percentage
    $illumination = abs(cos(deg2rad($age * 360 / 29.53058867))) * 100;
    
    // Moon phase (0 = new, 0.25 = first quarter, 0.5 = full, 0.75 = last quarter)
    $phase = $age_days / 29.53058867;
    
    // Simplified distance calculation (varies between perigee and apogee)
    // More accurate would require proper lunar ephemeris
    $mean_distance = 384400; // km (average)
    $distance_variation = 21000; // km (variation)
    $distance = $mean_distance + $distance_variation * cos(deg2rad($F));
    $distance_au = $distance / 149597870.7; // Convert to AU
    
    return [
        'phase' => $phase,
        'illumination' => $illumination,
        'distance' => $distance,
        'distance_au' => $distance_au,
        'age_days' => $age_days
    ];
}

/**
 * Get traditional full moon name for the month
 */
function getFullMoonName($month) {
    $names = [
        1 => [
            'name' => 'Wolf Moon',
            'description' => 'Named after wolves howling in hunger during the deep winter months.',
            'wiki' => 'Full_moon#Traditional_names'
        ],
        2 => [
            'name' => 'Snow Moon',
            'description' => 'Named for the typically heavy snowfall during February in North America.',
            'wiki' => 'Full_moon#Traditional_names'
        ],
        3 => [
            'name' => 'Worm Moon',
            'description' => 'Named for earthworms appearing as the ground thaws in spring.',
            'wiki' => 'Full_moon#Traditional_names'
        ],
        4 => [
            'name' => 'Pink Moon',
            'description' => 'Named after pink wildflowers (phlox) that bloom in early spring.',
            'wiki' => 'Full_moon#Traditional_names'
        ],
        5 => [
            'name' => 'Flower Moon',
            'description' => 'Named for the abundance of flowers blooming in May.',
            'wiki' => 'Full_moon#Traditional_names'
        ],
        6 => [
            'name' => 'Strawberry Moon',
            'description' => 'Named for the strawberry harvest season in North America.',
            'wiki' => 'Full_moon#Traditional_names'
        ],
        7 => [
            'name' => 'Buck Moon',
            'description' => 'Named for the time when male deer (bucks) grow new antlers.',
            'wiki' => 'Full_moon#Traditional_names'
        ],
        8 => [
            'name' => 'Sturgeon Moon',
            'description' => 'Named for the sturgeon fish that were easily caught during this time.',
            'wiki' => 'Full_moon#Traditional_names'
        ],
        9 => [
            'name' => 'Corn Moon',
            'description' => 'Named for the corn harvest. Also called the Harvest Moon if closest to equinox.',
            'wiki' => 'Full_moon#Traditional_names'
        ],
        10 => [
            'name' => 'Hunter\'s Moon',
            'description' => 'Named for the time when game was hunted for winter stores. Also called the Harvest Moon if closest to equinox.',
            'wiki' => 'Full_moon#Traditional_names'
        ],
        11 => [
            'name' => 'Beaver Moon',
            'description' => 'Named for beavers building their winter dams, and the time to set beaver traps.',
            'wiki' => 'Full_moon#Traditional_names'
        ],
        12 => [
            'name' => 'Cold Moon',
            'description' => 'Named for the long, cold nights of December in the Northern Hemisphere.',
            'wiki' => 'Full_moon#Traditional_names'
        ]
    ];
    
    return $names[$month] ?? null;
}

/**
 * Calculate next full moon date
 */
function calculateNextFullMoon($datetime) {
    $jd = getJulianDay($datetime);
    $moon_data = calculateMoonData($datetime);
    $age_days = $moon_data['age_days'];
    
    // Days until next full moon
    $days_to_full = 29.53058867 - $age_days;
    if ($days_to_full < 0) $days_to_full += 29.53058867;
    
    $next = clone $datetime;
    $next->modify('+' . round($days_to_full) . ' days');
    return $next;
}

/**
 * Calculate previous full moon date
 */
function calculatePreviousFullMoon($datetime) {
    $jd = getJulianDay($datetime);
    $moon_data = calculateMoonData($datetime);
    $age_days = $moon_data['age_days'];
    
    // Days since last full moon
    $days_since_full = $age_days;
    
    $prev = clone $datetime;
    $prev->modify('-' . round($days_since_full) . ' days');
    return $prev;
}

/**
 * Calculate next supermoon date
 */
function calculateNextSupermoon($datetime, $is_full = true) {
    // Check next 6 months for supermoons
    $check = clone $datetime;
    $check->modify('+1 day');
    
    for ($i = 0; $i < 180; $i++) {
        $moon_data = calculateMoonData($check);
        $perigee_avg = 363300;
        $apogee_avg = 405500;
        $supermoon_threshold = $perigee_avg + (($apogee_avg - $perigee_avg) * 0.1);
        
        if (($moon_data['illumination'] >= 95 || $moon_data['illumination'] <= 5) && 
            $moon_data['distance'] <= $supermoon_threshold) {
            if (($is_full && $moon_data['illumination'] >= 95) || (!$is_full && $moon_data['illumination'] <= 5)) {
                return $check;
            }
        }
        $check->modify('+1 day');
    }
    return null;
}

/**
 * Calculate previous supermoon date
 */
function calculatePreviousSupermoon($datetime, $is_full = true) {
    $check = clone $datetime;
    $check->modify('-1 day');
    
    for ($i = 0; $i < 180; $i++) {
        $moon_data = calculateMoonData($check);
        $perigee_avg = 363300;
        $apogee_avg = 405500;
        $supermoon_threshold = $perigee_avg + (($apogee_avg - $perigee_avg) * 0.1);
        
        if (($moon_data['illumination'] >= 95 || $moon_data['illumination'] <= 5) && 
            $moon_data['distance'] <= $supermoon_threshold) {
            if (($is_full && $moon_data['illumination'] >= 95) || (!$is_full && $moon_data['illumination'] <= 5)) {
                return $check;
            }
        }
        $check->modify('-1 day');
    }
    return null;
}

/**
 * Calculate next micromoon date
 */
function calculateNextMicromoon($datetime, $is_full = true) {
    $check = clone $datetime;
    $check->modify('+1 day');
    
    for ($i = 0; $i < 180; $i++) {
        $moon_data = calculateMoonData($check);
        $perigee_avg = 363300;
        $apogee_avg = 405500;
        $micromoon_threshold = $apogee_avg - (($apogee_avg - $perigee_avg) * 0.1);
        
        if (($moon_data['illumination'] >= 95 || $moon_data['illumination'] <= 5) && 
            $moon_data['distance'] >= $micromoon_threshold) {
            if (($is_full && $moon_data['illumination'] >= 95) || (!$is_full && $moon_data['illumination'] <= 5)) {
                return $check;
            }
        }
        $check->modify('+1 day');
    }
    return null;
}

/**
 * Calculate previous micromoon date
 */
function calculatePreviousMicromoon($datetime, $is_full = true) {
    $check = clone $datetime;
    $check->modify('-1 day');
    
    for ($i = 0; $i < 180; $i++) {
        $moon_data = calculateMoonData($check);
        $perigee_avg = 363300;
        $apogee_avg = 405500;
        $micromoon_threshold = $apogee_avg - (($apogee_avg - $perigee_avg) * 0.1);
        
        if (($moon_data['illumination'] >= 95 || $moon_data['illumination'] <= 5) && 
            $moon_data['distance'] >= $micromoon_threshold) {
            if (($is_full && $moon_data['illumination'] >= 95) || (!$is_full && $moon_data['illumination'] <= 5)) {
                return $check;
            }
        }
        $check->modify('-1 day');
    }
    return null;
}

/**
 * Calculate next blue moon date
 */
function calculateNextBlueMoon($datetime) {
    $check = clone $datetime;
    $check->modify('+1 month');
    $check->modify('first day of this month');
    
    // Check next 36 months
    for ($m = 0; $m < 36; $m++) {
        $full_moons = [];
        
        // Check all days in the month
        $days_in_month = (int)$check->format('t');
        for ($d = 1; $d <= $days_in_month; $d++) {
            $test_date = new DateTime($check->format("Y-m-{$d}"), new DateTimeZone('UTC'));
            $moon_data = calculateMoonData($test_date);
            if ($moon_data['illumination'] >= 95) {
                $full_moons[] = $test_date;
            }
        }
        
        if (count($full_moons) >= 2) {
            return $full_moons[1]; // Second full moon
        }
        
        $check->modify('+1 month');
    }
    return null;
}

/**
 * Calculate previous blue moon date
 */
function calculatePreviousBlueMoon($datetime) {
    $check = clone $datetime;
    $check->modify('-1 month');
    $check->modify('first day of this month');
    
    // Check previous 36 months
    for ($m = 0; $m < 36; $m++) {
        $full_moons = [];
        
        $days_in_month = (int)$check->format('t');
        for ($d = 1; $d <= $days_in_month; $d++) {
            $test_date = new DateTime($check->format("Y-m-{$d}"), new DateTimeZone('UTC'));
            $moon_data = calculateMoonData($test_date);
            if ($moon_data['illumination'] >= 95) {
                $full_moons[] = $test_date;
            }
        }
        
        if (count($full_moons) >= 2) {
            return $full_moons[1]; // Second full moon
        }
        
        $check->modify('-1 month');
    }
    return null;
}

/**
 * Calculate next harvest moon date
 */
function calculateNextHarvestMoon($datetime) {
    $check = clone $datetime;
    $check->modify('+1 month');
    
    // Check next 12 months (September and October)
    for ($m = 0; $m < 12; $m++) {
        $month = (int)$check->format('n');
        if ($month == 9 || $month == 10) {
            $equinox_date = $month == 9 ? 22 : 23;
            $days_in_month = (int)$check->format('t');
            
            $closest_full_moon = null;
            $closest_distance = 999;
            
            for ($d = 1; $d <= $days_in_month; $d++) {
                $test_date = new DateTime($check->format("Y-m-{$d}"), new DateTimeZone('UTC'));
                $moon_data = calculateMoonData($test_date);
                if ($moon_data['illumination'] >= 95) {
                    $distance = abs($d - $equinox_date);
                    if ($distance < $closest_distance) {
                        $closest_distance = $distance;
                        $closest_full_moon = $test_date;
                    }
                }
            }
            
            if ($closest_full_moon && $closest_distance <= 7) {
                return $closest_full_moon;
            }
        }
        $check->modify('+1 month');
    }
    return null;
}

/**
 * Calculate previous harvest moon date
 */
function calculatePreviousHarvestMoon($datetime) {
    $check = clone $datetime;
    $check->modify('-1 month');
    
    for ($m = 0; $m < 12; $m++) {
        $month = (int)$check->format('n');
        if ($month == 9 || $month == 10) {
            $equinox_date = $month == 9 ? 22 : 23;
            $days_in_month = (int)$check->format('t');
            
            $closest_full_moon = null;
            $closest_distance = 999;
            
            for ($d = 1; $d <= $days_in_month; $d++) {
                $test_date = new DateTime($check->format("Y-m-{$d}"), new DateTimeZone('UTC'));
                $moon_data = calculateMoonData($test_date);
                if ($moon_data['illumination'] >= 95) {
                    $distance = abs($d - $equinox_date);
                    if ($distance < $closest_distance) {
                        $closest_distance = $distance;
                        $closest_full_moon = $test_date;
                    }
                }
            }
            
            if ($closest_full_moon && $closest_distance <= 7) {
                return $closest_full_moon;
            }
        }
        $check->modify('-1 month');
    }
    return null;
}


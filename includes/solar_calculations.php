<?php
/**
 * Solar Position Calculations
 * Functions to calculate sun position and determine sun-facing status
 */

/**
 * Calculate solar elevation and azimuth for a given location and time
 * Based on NOAA Solar Position Calculator algorithm
 * 
 * @param float $latitude Latitude in decimal degrees
 * @param float $longitude Longitude in decimal degrees
 * @param DateTime $datetime DateTime object (assumed UTC)
 * @return array ['elevation' => degrees, 'azimuth' => degrees]
 */
function calculateSolarPosition($latitude, $longitude, $datetime) {
    // Convert to radians
    $lat_rad = deg2rad($latitude);
    $lon_rad = deg2rad($longitude);
    
    // Get Julian day
    $jd = getJulianDay($datetime);
    
    // Calculate number of days since Jan 1, 2000 12:00 UTC
    $n = $jd - 2451545.0;
    
    // Mean longitude of the sun
    $L = fmod(280.460 + 0.9856474 * $n, 360);
    if ($L < 0) $L += 360;
    
    // Mean anomaly
    $g = fmod(357.528 + 0.9856003 * $n, 360);
    if ($g < 0) $g += 360;
    $g_rad = deg2rad($g);
    
    // Ecliptic longitude
    $lambda = $L + 1.915 * sin($g_rad) + 0.020 * sin(2 * $g_rad);
    $lambda_rad = deg2rad($lambda);
    
    // Obliquity of the ecliptic
    $epsilon = 23.439 - 0.0000004 * $n;
    $epsilon_rad = deg2rad($epsilon);
    
    // Right ascension
    $alpha = rad2deg(atan2(cos($epsilon_rad) * sin($lambda_rad), cos($lambda_rad)));
    if ($alpha < 0) $alpha += 360;
    
    // Declination
    $delta = rad2deg(asin(sin($epsilon_rad) * sin($lambda_rad)));
    
    // Greenwich mean sidereal time
    $gmst = fmod(6.697375 + 0.0657098242 * $n + getHoursFromMidnight($datetime), 24);
    if ($gmst < 0) $gmst += 24;
    
    // Local sidereal time
    $lst = $gmst + $longitude / 15;
    if ($lst < 0) $lst += 24;
    if ($lst >= 24) $lst -= 24;
    
    // Hour angle
    $ha = ($lst * 15) - $alpha;
    if ($ha < -180) $ha += 360;
    if ($ha > 180) $ha -= 360;
    $ha_rad = deg2rad($ha);
    
    // Solar elevation (altitude)
    $delta_rad = deg2rad($delta);
    $elevation_rad = asin(
        sin($lat_rad) * sin($delta_rad) + 
        cos($lat_rad) * cos($delta_rad) * cos($ha_rad)
    );
    $elevation = rad2deg($elevation_rad);
    
    // Solar azimuth
    $azimuth_rad = atan2(
        sin($ha_rad),
        cos($ha_rad) * sin($lat_rad) - tan($delta_rad) * cos($lat_rad)
    );
    $azimuth = fmod(rad2deg($azimuth_rad) + 180, 360);
    
    return [
        'elevation' => $elevation,
        'azimuth' => $azimuth
    ];
}

/**
 * Calculate Julian Day from DateTime
 */
function getJulianDay($datetime) {
    $timestamp = $datetime->getTimestamp();
    $jd = ($timestamp / 86400) + 2440587.5;
    return $jd;
}

/**
 * Get hours from midnight UTC
 */
function getHoursFromMidnight($datetime) {
    $hours = (int)$datetime->format('H');
    $minutes = (int)$datetime->format('i');
    $seconds = (int)$datetime->format('s');
    return $hours + ($minutes / 60) + ($seconds / 3600);
}

/**
 * Calculate subsolar point (point on Earth directly under the sun)
 * 
 * @param DateTime $datetime DateTime object (assumed UTC)
 * @return array ['latitude' => degrees, 'longitude' => degrees]
 */
function calculateSubsolarPoint($datetime) {
    $jd = getJulianDay($datetime);
    $n = $jd - 2451545.0;
    
    // Mean longitude of the sun
    $L = fmod(280.460 + 0.9856474 * $n, 360);
    if ($L < 0) $L += 360;
    
    // Mean anomaly
    $g = fmod(357.528 + 0.9856003 * $n, 360);
    if ($g < 0) $g += 360;
    $g_rad = deg2rad($g);
    
    // Ecliptic longitude
    $lambda = $L + 1.915 * sin($g_rad) + 0.020 * sin(2 * $g_rad);
    $lambda_rad = deg2rad($lambda);
    
    // Obliquity of the ecliptic
    $epsilon = 23.439 - 0.0000004 * $n;
    $epsilon_rad = deg2rad($epsilon);
    
    // Declination (solar declination)
    $delta = rad2deg(asin(sin($epsilon_rad) * sin($lambda_rad)));
    
    // Subsolar latitude equals solar declination
    $subsolar_lat = $delta;
    
    // Subsolar longitude = GMT hour angle
    $gmst = fmod(6.697375 + 0.0657098242 * $n + getHoursFromMidnight($datetime), 24);
    if ($gmst < 0) $gmst += 24;
    
    // Right ascension
    $alpha = rad2deg(atan2(cos($epsilon_rad) * sin($lambda_rad), cos($lambda_rad)));
    if ($alpha < 0) $alpha += 360;
    
    // Subsolar longitude
    $subsolar_lon = ($gmst * 15) - $alpha;
    if ($subsolar_lon < -180) $subsolar_lon += 360;
    if ($subsolar_lon > 180) $subsolar_lon -= 360;
    
    return [
        'latitude' => $subsolar_lat,
        'longitude' => $subsolar_lon
    ];
}

/**
 * Calculate angular distance between two points on Earth's surface (Haversine formula)
 * 
 * @param float $lat1 Latitude of point 1
 * @param float $lon1 Longitude of point 1
 * @param float $lat2 Latitude of point 2
 * @param float $lon2 Longitude of point 2
 * @return float Angular distance in degrees
 */
function calculateAngularDistance($lat1, $lon1, $lat2, $lon2) {
    $lat1_rad = deg2rad($lat1);
    $lat2_rad = deg2rad($lat2);
    $delta_lat = deg2rad($lat2 - $lat1);
    $delta_lon = deg2rad($lon2 - $lon1);
    
    $a = sin($delta_lat / 2) * sin($delta_lat / 2) +
         cos($lat1_rad) * cos($lat2_rad) *
         sin($delta_lon / 2) * sin($delta_lon / 2);
    
    $c = 2 * atan2(sqrt($a), sqrt(1 - $a));
    
    return rad2deg($c);
}

/**
 * Determine if location is sun-facing using Method 1 (daylight check)
 * 
 * @param float $latitude Latitude in decimal degrees
 * @param float $longitude Longitude in decimal degrees
 * @param DateTime $datetime DateTime object (assumed UTC)
 * @return array ['is_sun_facing' => bool, 'elevation' => degrees]
 */
function isSunFacingDaylight($latitude, $longitude, $datetime) {
    $solar_pos = calculateSolarPosition($latitude, $longitude, $datetime);
    $is_sun_facing = $solar_pos['elevation'] > 0;
    
    return [
        'is_sun_facing' => $is_sun_facing,
        'elevation' => $solar_pos['elevation']
    ];
}

/**
 * Determine if location is sun-facing using Method 2 (subsolar point distance)
 * 
 * @param float $latitude Latitude in decimal degrees
 * @param float $longitude Longitude in decimal degrees
 * @param DateTime $datetime DateTime object (assumed UTC)
 * @param float $threshold Angular distance threshold in degrees (default 20)
 * @return array ['is_sun_facing' => bool, 'distance' => degrees]
 */
function isSunFacingSubsolar($latitude, $longitude, $datetime, $threshold = 20) {
    $subsolar = calculateSubsolarPoint($datetime);
    $distance = calculateAngularDistance($latitude, $longitude, $subsolar['latitude'], $subsolar['longitude']);
    $is_sun_facing = $distance <= $threshold;
    
    return [
        'is_sun_facing' => $is_sun_facing,
        'distance' => $distance
    ];
}

/**
 * Calculate both sun-facing methods for an earthquake
 * 
 * @param float $latitude Latitude in decimal degrees
 * @param float $longitude Longitude in decimal degrees
 * @param string $datetime_string MySQL datetime string (UTC)
 * @param float $subsolar_threshold Angular distance threshold in degrees
 * @return array Complete sun-facing calculation results
 */
function calculateSunFacingForEarthquake($latitude, $longitude, $datetime_string, $subsolar_threshold = 20) {
    try {
        $datetime = new DateTime($datetime_string, new DateTimeZone('UTC'));
    } catch (Exception $e) {
        return false;
    }
    
    // Method 1: Daylight check
    $daylight = isSunFacingDaylight($latitude, $longitude, $datetime);
    
    // Method 2: Subsolar point distance
    $subsolar = isSunFacingSubsolar($latitude, $longitude, $datetime, $subsolar_threshold);
    
    return [
        'sun_facing_daylight' => $daylight['is_sun_facing'] ? 1 : 0,
        'sun_facing_subsolar' => $subsolar['is_sun_facing'] ? 1 : 0,
        'solar_elevation' => $daylight['elevation'],
        'subsolar_distance' => $subsolar['distance']
    ];
}


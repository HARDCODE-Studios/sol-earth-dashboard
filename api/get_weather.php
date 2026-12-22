<?php
/**
 * API Endpoint: Get Weather Data
 * Fetches weather data from Open-Meteo (free, no key), OpenWeatherMap, or Weather.gov API
 */

header('Content-Type: application/json');
require_once __DIR__ . '/../config/config.php';

try {
    // Get parameters
    $lat = isset($_GET['lat']) ? (float)$_GET['lat'] : null;
    $lon = isset($_GET['lon']) ? (float)$_GET['lon'] : null;
    
    if (!$lat || !$lon) {
        throw new Exception('Latitude and longitude are required');
    }
    
    // Priority order:
    // 1. OpenWeatherMap (if API key configured)
    // 2. Open-Meteo (free, no key, global)
    // 3. Weather.gov (US only, no key)
    
    $config = file_exists(__DIR__ . '/../config/config.php') ? require __DIR__ . '/../config/config.php' : [];
    $apiKey = $config['openweathermap_api_key'] ?? null;
    
    // Determine temperature unit based on request or detect from coordinates (before OpenWeatherMap call)
    $requestedUnit = isset($_GET['unit']) ? $_GET['unit'] : null;
    
    // If not specified, try to detect if location is in US
    $isUS = false;
    if (!$requestedUnit) {
        // Simple check: US is roughly between lat 24-50, lon -125 to -65
        // This is a quick heuristic - for more accuracy, we'd need reverse geocoding
        if ($lat >= 24 && $lat <= 50 && $lon >= -125 && $lon <= -65) {
            $isUS = true;
        }
    } else {
        $isUS = ($requestedUnit === 'fahrenheit');
    }
    
    $tempUnit = $isUS ? 'fahrenheit' : 'celsius';
    $tempUnitDisplay = $isUS ? 'F' : 'C';
    $windUnit = $isUS ? 'mph' : 'kmh';
    $owmUnits = $isUS ? 'imperial' : 'metric';
    
    // Try OpenWeatherMap first if API key is available
    if ($apiKey && !empty($apiKey) && $apiKey !== 'null') {
        try {
            $url = "https://api.openweathermap.org/data/2.5/weather?lat={$lat}&lon={$lon}&appid={$apiKey}&units={$owmUnits}";
            
            $ch = curl_init();
            curl_setopt($ch, CURLOPT_URL, $url);
            curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
            curl_setopt($ch, CURLOPT_TIMEOUT, 10);
            curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);
            
            $response = curl_exec($ch);
            $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
            $error = curl_error($ch);
            curl_close($ch);
            
            if (!$error && $httpCode === 200) {
                $weatherData = json_decode($response, true);
                
                if ($weatherData && $weatherData['cod'] === 200) {
                    // Format data for our frontend
                    $data = [
                        'temp' => $weatherData['main']['temp'] ?? 0,
                        'temperature' => $weatherData['main']['temp'] ?? 0,
                        'feels_like' => $weatherData['main']['feels_like'] ?? 0,
                        'temp_unit' => 'F',
                        'description' => $weatherData['weather'][0]['description'] ?? 'Unknown',
                        'weather' => ucfirst($weatherData['weather'][0]['main'] ?? 'Unknown'),
                        'condition' => ucfirst($weatherData['weather'][0]['main'] ?? 'Unknown'),
                        'icon_code' => $weatherData['weather'][0]['icon'] ?? null,
                        'humidity' => $weatherData['main']['humidity'] ?? 0,
                        'humidity_percent' => $weatherData['main']['humidity'] ?? 0,
                        'wind_speed' => $weatherData['wind']['speed'] ?? 0,
                        'windSpeed' => $weatherData['wind']['speed'] ?? 0,
                        'wind_unit' => $isUS ? 'mph' : 'km/h',
                        'wind_direction' => isset($weatherData['wind']['deg']) ? getWindDirection($weatherData['wind']['deg']) : '',
                        'windDirection' => isset($weatherData['wind']['deg']) ? getWindDirection($weatherData['wind']['deg']) : '',
                        'visibility' => isset($weatherData['visibility']) ? ($isUS ? round($weatherData['visibility'] / 1609.34, 1) : round($weatherData['visibility'] / 1000, 1)) : null,
                        'visibility_miles' => isset($weatherData['visibility']) ? ($isUS ? round($weatherData['visibility'] / 1609.34, 1) : round($weatherData['visibility'] / 1000, 1)) : null,
                        'visibility_unit' => $isUS ? 'mi' : 'km',
                        'pressure' => isset($weatherData['main']['pressure']) ? round($weatherData['main']['pressure'] * 0.02953, 2) : null,
                        'pressure_in' => isset($weatherData['main']['pressure']) ? round($weatherData['main']['pressure'] * 0.02953, 2) : null,
                        'pressure_unit' => 'inHg',
                        'updated_at' => date('Y-m-d H:i:s'),
                        'source' => 'OpenWeatherMap'
                    ];
                    
                    echo json_encode([
                        'success' => true,
                        'data' => $data
                    ]);
                    exit;
                }
            }
        } catch (Exception $e) {
            // Continue to next option if OpenWeatherMap fails
        }
    }
    
    // Try Open-Meteo (free, no key, global coverage)
    try {
        $url = "https://api.open-meteo.com/v1/forecast?latitude={$lat}&longitude={$lon}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m,pressure_msl,visibility&temperature_unit={$tempUnit}&wind_speed_unit={$windUnit}&precipitation_unit=inch";
        
        $ch = curl_init();
        curl_setopt($ch, CURLOPT_URL, $url);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_TIMEOUT, 10);
        curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);
        curl_setopt($ch, CURLOPT_USERAGENT, 'Solar Damage Report/1.0');
        
        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $error = curl_error($ch);
        curl_close($ch);
        
        if (!$error && $httpCode === 200) {
            $weatherData = json_decode($response, true);
            
            if ($weatherData && isset($weatherData['current'])) {
                $current = $weatherData['current'];
                
                // Convert weather code to description
                $weatherCode = $current['weather_code'] ?? 0;
                $description = getWeatherDescription($weatherCode);
                
                // Format data for our frontend
                $data = [
                    'temp' => round($current['temperature_2m'] ?? 0, 1),
                    'temperature' => round($current['temperature_2m'] ?? 0, 1),
                    'feels_like' => round($current['temperature_2m'] ?? 0, 1), // Open-Meteo doesn't provide feels-like
                    'temp_unit' => $tempUnitDisplay,
                    'description' => $description,
                    'weather' => $description,
                    'condition' => $description,
                    'icon_code' => 'owm_' . $weatherCode, // Use weather code for icon
                    'humidity' => round($current['relative_humidity_2m'] ?? 0),
                    'humidity_percent' => round($current['relative_humidity_2m'] ?? 0),
                    'wind_speed' => round($current['wind_speed_10m'] ?? 0, 1),
                    'windSpeed' => round($current['wind_speed_10m'] ?? 0, 1),
                    'wind_unit' => $isUS ? 'mph' : 'km/h',
                    'wind_direction' => isset($current['wind_direction_10m']) ? getWindDirection($current['wind_direction_10m']) : '',
                    'windDirection' => isset($current['wind_direction_10m']) ? getWindDirection($current['wind_direction_10m']) : '',
                    'visibility' => isset($current['visibility']) ? ($isUS ? round($current['visibility'] / 1609.34, 1) : round($current['visibility'] / 1000, 1)) : null, // Convert to miles or km
                    'visibility_miles' => isset($current['visibility']) ? ($isUS ? round($current['visibility'] / 1609.34, 1) : round($current['visibility'] / 1000, 1)) : null,
                    'visibility_unit' => $isUS ? 'mi' : 'km',
                    'pressure' => isset($current['pressure_msl']) ? round($current['pressure_msl'] * 0.02953, 2) : null, // Convert hPa to inHg
                    'pressure_in' => isset($current['pressure_msl']) ? round($current['pressure_msl'] * 0.02953, 2) : null,
                    'pressure_unit' => 'inHg',
                    'updated_at' => date('Y-m-d H:i:s'),
                    'source' => 'Open-Meteo'
                ];
                
                echo json_encode([
                    'success' => true,
                    'data' => $data
                ]);
                exit;
            }
        }
    } catch (Exception $e) {
        // Continue to Weather.gov fallback
    }
    
    // Fallback: Weather.gov API (US locations only, no API key required)
    $gridUrl = "https://api.weather.gov/points/{$lat},{$lon}";
    
    $ch = curl_init();
    curl_setopt($ch, CURLOPT_URL, $gridUrl);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_TIMEOUT, 10);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);
    curl_setopt($ch, CURLOPT_USERAGENT, 'Solar Damage Report/1.0 (contact: your-email@example.com)');
    
    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $error = curl_error($ch);
    curl_close($ch);
    
    if ($error) {
        throw new Exception("Network error: " . $error);
    }
    
    if ($httpCode !== 200) {
        if ($httpCode === 403 || $httpCode === 404) {
            throw new Exception("Unable to fetch weather data. All weather services failed. Please check your internet connection.");
        } else {
            throw new Exception("Weather service returned HTTP {$httpCode}. Please try again later.");
        }
    }
    
    $gridData = json_decode($response, true);
    
    if (!$gridData || !isset($gridData['properties']['forecast'])) {
        throw new Exception('Invalid response from weather service');
    }
    
    // Get current conditions
    $forecastUrl = $gridData['properties']['forecast'];
    $ch = curl_init();
    curl_setopt($ch, CURLOPT_URL, $forecastUrl);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_TIMEOUT, 10);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);
    curl_setopt($ch, CURLOPT_USERAGENT, 'Solar Damage Report/1.0 (contact: your-email@example.com)');
    
    $forecastResponse = curl_exec($ch);
    $forecastHttpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    
    if ($forecastHttpCode !== 200) {
        throw new Exception('Unable to fetch forecast data');
    }
    
    $forecastData = json_decode($forecastResponse, true);
    
    // Extract current period data
    $currentPeriod = null;
    if (isset($forecastData['properties']['periods'][0])) {
        $currentPeriod = $forecastData['properties']['periods'][0];
    }
    
    if (!$currentPeriod) {
        throw new Exception('No current weather data available');
    }
    
    // Format data for our frontend
    $temp = (int)str_replace('°F', '', $currentPeriod['temperature'] ?? '0');
    $data = [
        'temp' => $temp,
        'temperature' => $temp,
        'feels_like' => $temp,
        'temp_unit' => 'F',
        'description' => $currentPeriod['detailedForecast'] ?? $currentPeriod['shortForecast'] ?? 'Unknown',
        'weather' => $currentPeriod['shortForecast'] ?? 'Unknown',
        'condition' => $currentPeriod['shortForecast'] ?? 'Unknown',
        'icon_code' => null,
        'humidity' => null,
        'humidity_percent' => null,
        'wind_speed' => extractWindSpeed($currentPeriod['windSpeed'] ?? ''),
        'windSpeed' => extractWindSpeed($currentPeriod['windSpeed'] ?? ''),
        'wind_unit' => 'mph',
        'wind_direction' => extractWindDirection($currentPeriod['windSpeed'] ?? ''),
        'windDirection' => extractWindDirection($currentPeriod['windSpeed'] ?? ''),
        'visibility' => null,
        'visibility_miles' => null,
        'visibility_unit' => 'mi',
        'pressure' => null,
        'pressure_in' => null,
        'pressure_unit' => 'inHg',
        'updated_at' => date('Y-m-d H:i:s'),
        'source' => 'Weather.gov'
    ];
    
    echo json_encode([
        'success' => true,
        'data' => $data
    ]);
    
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage(),
        'message' => $e->getMessage()
    ]);
}

/**
 * Convert wind degree to direction
 */
function getWindDirection($degrees) {
    $directions = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
    $index = round($degrees / 22.5) % 16;
    return $directions[$index];
}

/**
 * Convert Open-Meteo weather code to description
 * Based on WMO Weather interpretation codes (WW)
 */
function getWeatherDescription($code) {
    $codes = [
        0 => 'Clear sky',
        1 => 'Mainly clear',
        2 => 'Partly cloudy',
        3 => 'Overcast',
        45 => 'Fog',
        48 => 'Depositing rime fog',
        51 => 'Light drizzle',
        53 => 'Moderate drizzle',
        55 => 'Dense drizzle',
        56 => 'Light freezing drizzle',
        57 => 'Dense freezing drizzle',
        61 => 'Slight rain',
        63 => 'Moderate rain',
        65 => 'Heavy rain',
        66 => 'Light freezing rain',
        67 => 'Heavy freezing rain',
        71 => 'Slight snow fall',
        73 => 'Moderate snow fall',
        75 => 'Heavy snow fall',
        77 => 'Snow grains',
        80 => 'Slight rain showers',
        81 => 'Moderate rain showers',
        82 => 'Violent rain showers',
        85 => 'Slight snow showers',
        86 => 'Heavy snow showers',
        95 => 'Thunderstorm',
        96 => 'Thunderstorm with slight hail',
        99 => 'Thunderstorm with heavy hail'
    ];
    
    return $codes[$code] ?? 'Unknown';
}

/**
 * Extract wind speed from weather.gov wind string (e.g., "5 to 10 mph SW")
 */
function extractWindSpeed($windString) {
    if (preg_match('/(\d+(?:\.\d+)?)\s*(?:to\s*)?\d*(?:\.\d+)?\s*(?:mph|km\/h)/', $windString, $matches)) {
        return (float)$matches[1];
    }
    return 0;
}

/**
 * Extract wind direction from weather.gov wind string (e.g., "5 to 10 mph SW")
 */
function extractWindDirection($windString) {
    if (preg_match('/\b([NSEW]{1,3})\b/', $windString, $matches)) {
        return $matches[1];
    }
    return '';
}

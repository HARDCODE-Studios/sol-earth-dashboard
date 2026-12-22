<?php
/**
 * API Endpoint: Get Map Data
 * Returns JSON with earthquakes and solar activity overlay for map visualization
 */

header('Content-Type: application/json');
require_once __DIR__ . '/../includes/functions.php';

$db = getDB();

try {
    // Get parameters
    $start_date = $_GET['start_date'] ?? date('Y-m-d', strtotime('-7 days'));
    $end_date = $_GET['end_date'] ?? date('Y-m-d H:i:s');
    $min_magnitude = isset($_GET['min_magnitude']) ? (float)$_GET['min_magnitude'] : null;
    
    $result = [
        'earthquakes' => [],
        'solar_activity' => []
    ];
    
    // Fetch earthquakes for map
    $where = ["event_time >= ?", "event_time <= ?"];
    $params = [$start_date, $end_date];
    
    if ($min_magnitude !== null) {
        $where[] = "magnitude >= ?";
        $params[] = $min_magnitude;
    }
    
    $sql = "SELECT id, magnitude, latitude, longitude, depth, event_time, place, 
                   sun_facing_daylight, sun_facing_subsolar, solar_elevation
            FROM earthquakes 
            WHERE " . implode(' AND ', $where) . " 
            ORDER BY event_time DESC 
            LIMIT 500";
    
    $stmt = $db->prepare($sql);
    $stmt->execute($params);
    $result['earthquakes'] = $stmt->fetchAll();
    
    // Fetch recent solar activity (for overlay/coloring)
    $sql = "SELECT timestamp, kp_index, solar_wind_speed, geomagnetic_storm 
            FROM space_weather_conditions 
            WHERE timestamp >= ? AND timestamp <= ? 
            ORDER BY timestamp DESC 
            LIMIT 100";
    
    $stmt = $db->prepare($sql);
    $stmt->execute([$start_date, $end_date]);
    $result['solar_activity'] = $stmt->fetchAll();
    
    echo json_encode([
        'success' => true,
        'data' => $result
    ]);
    
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage()
    ]);
}


<?php
/**
 * API Endpoint: Get Correlations
 * Returns JSON array of correlations between earthquakes and solar events
 */

header('Content-Type: application/json');
require_once __DIR__ . '/../includes/functions.php';

$db = getDB();

try {
    // Get parameters
    $start_date = $_GET['start_date'] ?? date('Y-m-d', strtotime('-7 days'));
    $end_date = $_GET['end_date'] ?? date('Y-m-d H:i:s');
    $min_score = isset($_GET['min_score']) ? (float)$_GET['min_score'] : null;
    $limit = isset($_GET['limit']) ? (int)$_GET['limit'] : 100;
    
    $sql = "
        SELECT c.*, 
               e.magnitude, e.latitude, e.longitude, e.event_time as eq_time, e.place,
               sw.kp_index, sw.solar_wind_speed, sw.timestamp as sw_time
        FROM correlations c
        INNER JOIN earthquakes e ON c.earthquake_id = e.id
        LEFT JOIN space_weather_conditions sw ON c.space_weather_id = sw.id
        WHERE e.event_time >= ? AND e.event_time <= ?
    ";
    
    $params = [$start_date, $end_date];
    
    if ($min_score !== null) {
        $sql .= " AND c.correlation_score >= ?";
        $params[] = $min_score;
    }
    
    $sql .= " ORDER BY c.correlation_score DESC, e.event_time DESC LIMIT ?";
    $params[] = $limit;
    
    $stmt = $db->prepare($sql);
    $stmt->execute($params);
    $correlations = $stmt->fetchAll();
    
    echo json_encode([
        'success' => true,
        'count' => count($correlations),
        'data' => $correlations
    ]);
    
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage()
    ]);
}


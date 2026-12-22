<?php
/**
 * API Endpoint: Get Earthquakes
 * Returns JSON array of earthquakes with optional filters
 */

header('Content-Type: application/json');
require_once __DIR__ . '/../includes/functions.php';

$db = getDB();

try {
    // Get parameters
    $start_date = $_GET['start_date'] ?? date('Y-m-d', strtotime('-7 days'));
    $end_date = $_GET['end_date'] ?? date('Y-m-d H:i:s');
    $min_magnitude = isset($_GET['min_magnitude']) ? (float)$_GET['min_magnitude'] : null;
    $sun_facing_only = isset($_GET['sun_facing_only']) ? (int)$_GET['sun_facing_only'] : null;
    $limit = isset($_GET['limit']) ? (int)$_GET['limit'] : 100;
    
    // Build query - handle both date-only and datetime formats
    $where = [];
    $params = [];
    
    // Handle datetime format (YYYY-MM-DD HH:MM:SS) or date format (YYYY-MM-DD)
    if (strlen($start_date) > 10) {
        $where[] = "event_time >= ?";
        $params[] = $start_date;
    } else {
        $where[] = "DATE(event_time) >= ?";
        $params[] = $start_date;
    }
    
    if (strlen($end_date) > 10) {
        $where[] = "event_time <= ?";
        $params[] = $end_date;
    } else {
        $where[] = "DATE(event_time) <= ?";
        $params[] = $end_date;
    }
    
    if ($min_magnitude !== null) {
        $where[] = "magnitude >= ?";
        $params[] = $min_magnitude;
    }
    
    if ($sun_facing_only === 1) {
        $where[] = "sun_facing_daylight = 1";
    } elseif ($sun_facing_only === 2) {
        $where[] = "sun_facing_subsolar = 1";
    }
    
    $sql = "SELECT * FROM earthquakes WHERE " . implode(' AND ', $where) . " ORDER BY event_time DESC LIMIT ?";
    $params[] = $limit;
    
    $stmt = $db->prepare($sql);
    $stmt->execute($params);
    $earthquakes = $stmt->fetchAll();
    
    // Format response
    echo json_encode([
        'success' => true,
        'count' => count($earthquakes),
        'data' => $earthquakes
    ]);
    
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage()
    ]);
}


<?php
/**
 * API Endpoint: Get Space Weather Conditions
 * Returns JSON array of space weather conditions
 */

header('Content-Type: application/json');
require_once __DIR__ . '/../includes/functions.php';

$db = getDB();

try {
    // Get parameters
    $start_date = $_GET['start_date'] ?? date('Y-m-d', strtotime('-7 days'));
    $end_date = $_GET['end_date'] ?? date('Y-m-d H:i:s');
    $limit = isset($_GET['limit']) ? (int)$_GET['limit'] : 100;
    
    $sql = "SELECT * FROM space_weather_conditions WHERE timestamp >= ? AND timestamp <= ? ORDER BY timestamp DESC LIMIT ?";
    $stmt = $db->prepare($sql);
    $stmt->execute([$start_date, $end_date, $limit]);
    $data = $stmt->fetchAll();
    
    echo json_encode([
        'success' => true,
        'count' => count($data),
        'data' => $data
    ]);
    
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage()
    ]);
}


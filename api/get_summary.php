<?php
/**
 * API Endpoint: Get Summary
 */

header('Content-Type: application/json');
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/summary_builder.php';

$db = getDB();

try {
    $mode = $_GET['mode'] ?? 'daily';

    $builder = new SummaryBuilder($db);
    $result = $builder->build($mode);

    echo json_encode([
        'success' => true,
        'data' => $result,
    ]);
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage(),
    ]);
}



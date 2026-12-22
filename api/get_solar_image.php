<?php

/**
 * API Endpoint: Get Solar Image at Specific Time
 * Uses shared helper to fetch/cache images.
 */

// Suppress warnings to prevent them from breaking JSON output
error_reporting(E_ALL & ~E_WARNING & ~E_NOTICE);
ini_set('display_errors', 0);

header('Content-Type: application/json');
require_once __DIR__ . '/../includes/solar_image_helper.php';

try {
    $timestamp = $_GET['timestamp'] ?? null;
    $channel = $_GET['channel'] ?? '171';

    if (!$timestamp) {
        throw new Exception('Timestamp parameter required');
    }

    $result = downloadSolarImage($timestamp, $channel);
    echo json_encode($result);
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage()
    ]);
}

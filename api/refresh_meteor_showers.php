<?php
/**
 * API endpoint to refresh meteor shower data
 * Triggers the fetch script and returns results
 */

require_once __DIR__ . '/../includes/functions.php';

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');

try {
    // Run the fetch script
    $scriptPath = __DIR__ . '/../cron/fetch_meteor_showers.php';
    
    if (!file_exists($scriptPath)) {
        throw new Exception('Fetch script not found');
    }
    
    // Capture output
    ob_start();
    include $scriptPath;
    $output = ob_get_clean();
    
    echo json_encode([
        'success' => true,
        'message' => 'Meteor showers updated',
        'output' => $output
    ]);
    
} catch (Exception $e) {
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage()
    ]);
}


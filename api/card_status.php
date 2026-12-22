<?php
/**
 * Card Status API
 * Handles saving and loading card completion statuses
 */

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST');
header('Access-Control-Allow-Headers: Content-Type');

$dataFile = __DIR__ . '/../data/card_statuses.json';
$dataDir = dirname($dataFile);

// Ensure data directory exists
if (!is_dir($dataDir)) {
    mkdir($dataDir, 0755, true);
}

// Initialize default card IDs
$defaultCards = [
    'summary' => false,
    'noaa-headlines' => false,
    'space-weather-status' => false,
    'impact-prediction' => false,
    'solar-images' => false,
    'timeline' => false,
    'solar-events' => false,
    'earthquakes' => false,
    'earthquake-map' => false,
    'comet-atlas' => false,
    'visible-comets' => false,
    'scatter-chart' => false,
    'bar-chart' => false,
    'heatmap-chart' => false,
    'swpc-products' => false,
    'k-index-chart' => false,
    'schumann-resonance' => false,
    'weather-integration' => false
];

// Handle GET request - load statuses
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    if (file_exists($dataFile)) {
        $data = json_decode(file_get_contents($dataFile), true);
        if ($data === null) {
            $data = $defaultCards;
        } else {
            // Merge with defaults to ensure all cards are present
            $data = array_merge($defaultCards, $data);
        }
    } else {
        $data = $defaultCards;
    }
    
    echo json_encode($data);
    exit;
}

// Handle POST request - save statuses
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $input = json_decode(file_get_contents('php://input'), true);
    
    if ($input === null || !isset($input['cardId']) || !isset($input['status'])) {
        http_response_code(400);
        echo json_encode(['error' => 'Invalid request']);
        exit;
    }
    
    $cardId = $input['cardId'];
    $status = (bool)$input['status'];
    
    // Load existing data
    if (file_exists($dataFile)) {
        $data = json_decode(file_get_contents($dataFile), true);
        if ($data === null) {
            $data = $defaultCards;
        } else {
            $data = array_merge($defaultCards, $data);
        }
    } else {
        $data = $defaultCards;
    }
    
    // Update the specific card status
    if (array_key_exists($cardId, $data)) {
        $data[$cardId] = $status;
    } else {
        $data[$cardId] = $status;
    }
    
    // Save to file
    if (file_put_contents($dataFile, json_encode($data, JSON_PRETTY_PRINT)) !== false) {
        echo json_encode(['success' => true, 'cardId' => $cardId, 'status' => $status]);
    } else {
        http_response_code(500);
        echo json_encode(['error' => 'Failed to save data']);
    }
    exit;
}

http_response_code(405);
echo json_encode(['error' => 'Method not allowed']);


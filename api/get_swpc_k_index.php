<?php
/**
 * API Endpoint: Get Planetary K-Index Data
 * Returns K-index data for charting
 */

// Suppress any output before JSON
ob_start();

// Set JSON header early
header('Content-Type: application/json');

// Suppress errors from being displayed (we'll catch them)
error_reporting(E_ALL);
ini_set('display_errors', 0);

require_once __DIR__ . '/../includes/functions.php';

try {
    $db = getDB();
} catch (Exception $e) {
    ob_end_clean();
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => 'Database connection failed: ' . $e->getMessage()
    ], JSON_PRETTY_PRINT);
    exit;
}

// Clear any output buffer
ob_end_clean();

try {
    // Get the most recent K-index data
    $sql = "
        SELECT json_data, fetched_at, data_date
        FROM swpc_json_data
        WHERE data_type = 'planetary-k-index'
        ORDER BY fetched_at DESC
        LIMIT 1
    ";
    
    $stmt = $db->query($sql);
    $row = $stmt->fetch(PDO::FETCH_ASSOC);
    
    if (!$row) {
        echo json_encode([
            'success' => false,
            'error' => 'No K-index data available in database. Please run the data fetcher cron job.'
        ], JSON_PRETTY_PRINT);
        exit;
    }
    
    $jsonData = json_decode($row['json_data'], true);
    
    if (!$jsonData || !is_array($jsonData) || count($jsonData) < 2) {
        echo json_encode([
            'success' => false,
            'error' => 'Invalid K-index data format'
        ], JSON_PRETTY_PRINT);
        exit;
    }
    
    // Parse CSV-like format: first row is headers, rest are data
    $headers = $jsonData[0];
    $dataRows = array_slice($jsonData, 1);
    
    // Find column indices
    $timeIndex = array_search('time_tag', $headers);
    $kpIndex = array_search('Kp', $headers);
    $aRunningIndex = array_search('a_running', $headers);
    $stationCountIndex = array_search('station_count', $headers);
    
    if ($timeIndex === false || $kpIndex === false) {
        echo json_encode([
            'success' => false,
            'error' => 'Missing required columns in K-index data'
        ], JSON_PRETTY_PRINT);
        exit;
    }
    
    // Convert to structured format
    $data = [];
    foreach ($dataRows as $row) {
        if (!isset($row[$timeIndex]) || !isset($row[$kpIndex])) {
            continue;
        }
        
        $timestamp = $row[$timeIndex];
        $kp = floatval($row[$kpIndex]);
        
        // Parse timestamp
        $dateTime = DateTime::createFromFormat('Y-m-d H:i:s.u', $timestamp);
        if (!$dateTime) {
            $dateTime = DateTime::createFromFormat('Y-m-d H:i:s', $timestamp);
        }
        
        if (!$dateTime) {
            continue;
        }
        
        // Determine storm level based on Kp value
        $stormLevel = 'none';
        $stormColor = '#90EE90'; // Light green
        if ($kp >= 9) {
            $stormLevel = 'G5';
            $stormColor = '#8B0000'; // Dark red
        } elseif ($kp >= 8) {
            $stormLevel = 'G4';
            $stormColor = '#FF0000'; // Red
        } elseif ($kp >= 7) {
            $stormLevel = 'G3';
            $stormColor = '#FF8C00'; // Dark orange
        } elseif ($kp >= 6) {
            $stormLevel = 'G2';
            $stormColor = '#FFA500'; // Orange
        } elseif ($kp >= 5) {
            $stormLevel = 'G1';
            $stormColor = '#FFFF00'; // Yellow
        }
        
        $data[] = [
            'timestamp' => $timestamp,
            'datetime' => $dateTime->format('Y-m-d H:i:s'),
            'date' => $dateTime->format('Y-m-d'),
            'time' => $dateTime->format('H:i'),
            'kp' => $kp,
            'a_running' => isset($row[$aRunningIndex]) ? intval($row[$aRunningIndex]) : null,
            'station_count' => isset($row[$stationCountIndex]) ? intval($row[$stationCountIndex]) : null,
            'storm_level' => $stormLevel,
            'storm_color' => $stormColor
        ];
    }
    
    echo json_encode([
        'success' => true,
        'data' => $data,
        'fetched_at' => $row['fetched_at'],
        'data_date' => $row['data_date'],
        'total_points' => count($data)
    ], JSON_PRETTY_PRINT);
    
} catch (PDOException $e) {
    ob_end_clean();
    http_response_code(500);
    logMessage("Database error in get_swpc_k_index.php: " . $e->getMessage(), 'ERROR');
    echo json_encode([
        'success' => false,
        'error' => 'Database error occurred. Please check server logs.'
    ], JSON_PRETTY_PRINT);
} catch (Exception $e) {
    ob_end_clean();
    http_response_code(500);
    logMessage("Error in get_swpc_k_index.php: " . $e->getMessage(), 'ERROR');
    echo json_encode([
        'success' => false,
        'error' => 'An error occurred while processing the request.'
    ], JSON_PRETTY_PRINT);
}


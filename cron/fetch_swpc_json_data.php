<?php
/**
 * Fetch SWPC JSON Data
 * Fetches JSON data from NOAA SWPC products endpoints and stores it daily
 * 
 * Data sources:
 * - Planetary K-index: https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json
 * - NOAA Scales: https://services.swpc.noaa.gov/products/noaa-scales.json
 */

require_once __DIR__ . '/../includes/functions.php';

logMessage('Starting SWPC JSON data fetch');

$db = getDB();

// Ensure table exists
$db->exec("
    CREATE TABLE IF NOT EXISTS swpc_json_data (
        id INT PRIMARY KEY AUTO_INCREMENT,
        data_type VARCHAR(100) NOT NULL COMMENT 'Type of data (planetary-k-index, scales, etc.)',
        data_url VARCHAR(500) NOT NULL COMMENT 'Source URL',
        json_data JSON NOT NULL COMMENT 'The JSON data',
        fetched_at DATETIME NOT NULL COMMENT 'When this data was fetched',
        data_date DATE COMMENT 'Date this data represents (extracted from JSON)',
        metadata JSON COMMENT 'Additional metadata',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_data_type (data_type),
        INDEX idx_fetched_at (fetched_at),
        INDEX idx_data_date (data_date),
        UNIQUE KEY idx_unique_type_date (data_type, data_date)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
");

// Data sources to fetch
$dataSources = [
    'planetary-k-index' => [
        'url' => 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json',
        'description' => 'Planetary K-index (3-hour data)'
    ],
    'scales' => [
        'url' => 'https://services.swpc.noaa.gov/products/noaa-scales.json',
        'description' => 'NOAA Space Weather Scales (R, S, G)'
    ]
];

$fetched = 0;
$errors = 0;

foreach ($dataSources as $dataType => $source) {
    logMessage("Fetching {$source['description']} from: {$source['url']}");
    
    try {
        // Fetch JSON data
        $json = httpRequest($source['url'], ['timeout' => 30]);
        
        if (!$json) {
            logMessage("  Failed to fetch data", 'WARNING');
            $errors++;
            continue;
        }
        
        // Parse JSON to validate
        $data = json_decode($json, true);
        if (json_last_error() !== JSON_ERROR_NONE) {
            logMessage("  Invalid JSON: " . json_last_error_msg(), 'ERROR');
            $errors++;
            continue;
        }
        
        // Extract date from data
        $dataDate = null;
        
        if ($dataType === 'planetary-k-index') {
            // First row after header contains the date
            if (is_array($data) && count($data) > 1 && is_array($data[1])) {
                $firstDataRow = $data[1];
                if (isset($firstDataRow[0])) {
                    // Extract date from timestamp like "2025-11-14 15:00:00.000"
                    $timestamp = $firstDataRow[0];
                    $datePart = explode(' ', $timestamp)[0];
                    $dataDate = $datePart;
                }
            }
        } elseif ($dataType === 'scales') {
            // Get the most recent date from the scales data
            if (is_array($data)) {
                $dates = [];
                foreach ($data as $key => $value) {
                    if (isset($value['DateStamp'])) {
                        $dates[] = $value['DateStamp'];
                    }
                }
                if (!empty($dates)) {
                    // Sort and get the latest
                    rsort($dates);
                    $dataDate = $dates[0];
                }
            }
        }
        
        // If no date extracted, use today
        if (!$dataDate) {
            $dataDate = date('Y-m-d');
        }
        
        // Store in database
        $stmt = $db->prepare("
            INSERT INTO swpc_json_data 
            (data_type, data_url, json_data, fetched_at, data_date, metadata)
            VALUES (?, ?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE
                json_data = VALUES(json_data),
                fetched_at = VALUES(fetched_at),
                metadata = VALUES(metadata),
                updated_at = CURRENT_TIMESTAMP
        ");
        
        $metadata = json_encode([
            'description' => $source['description'],
            'fetched_by' => 'fetch_swpc_json_data.php',
            'data_rows' => is_array($data) ? count($data) : 0
        ]);
        
        $stmt->execute([
            $dataType,
            $source['url'],
            $json,
            getCurrentUTC(),
            $dataDate,
            $metadata
        ]);
        
        $fetched++;
        logMessage("  Stored data for date: $dataDate");
        
    } catch (Exception $e) {
        logMessage("  Error fetching {$dataType}: " . $e->getMessage(), 'ERROR');
        $errors++;
    }
}

logMessage("SWPC JSON data fetch complete: $fetched fetched, $errors errors");


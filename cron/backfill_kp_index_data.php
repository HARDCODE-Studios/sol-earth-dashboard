<?php
/**
 * Backfill Historical Kp Index Data
 * Fetches historical Planetary K-index data from NOAA SWPC and stores it
 * 
 * This script fetches data from the NOAA SWPC API and backfills historical data
 * Usage: php backfill_kp_index_data.php [start_date] [end_date]
 * Example: php backfill_kp_index_data.php 2020-01-01 2025-01-01
 */

require_once __DIR__ . '/../includes/functions.php';

logMessage('Starting Kp index data backfill');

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

// Get date range from command line arguments or use defaults
$startDate = isset($argv[1]) ? $argv[1] : date('Y-m-d', strtotime('-5 years'));
$endDate = isset($argv[2]) ? $argv[2] : date('Y-m-d');

logMessage("Backfilling data from $startDate to $endDate");

// The NOAA SWPC JSON API only provides recent data (last week)
// For historical data, we need to use the text file endpoint
// However, the JSON endpoint is easier to parse, so we'll try both
$apiUrl = 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json';
$textUrl = 'https://services.swpc.noaa.gov/text/daily-geomagnetic-indices.txt';

try {
    logMessage("Fetching recent data from JSON API: $apiUrl");
    $json = httpRequest($apiUrl, ['timeout' => 60]);
    
    if (!$json) {
        logMessage("Failed to fetch JSON data, trying text file", 'WARNING');
        // Fall back to text file if JSON fails
        $textData = httpRequest($textUrl, ['timeout' => 60]);
        if (!$textData) {
            logMessage("Failed to fetch data from both sources", 'ERROR');
            exit(1);
        }
        // Parse text file (this would need a different parser)
        logMessage("Text file parsing not yet implemented, using JSON only", 'WARNING');
        exit(1);
    }
    
    // Parse JSON
    $data = json_decode($json, true);
    if (json_last_error() !== JSON_ERROR_NONE) {
        logMessage("Invalid JSON: " . json_last_error_msg(), 'ERROR');
        exit(1);
    }
    
    if (!is_array($data) || count($data) < 2) {
        logMessage("Invalid data format", 'ERROR');
        exit(1);
    }
    
    logMessage("Fetched " . count($data) . " rows from JSON API");
    logMessage("Note: JSON API only provides recent data (last ~7 days). For historical data, you may need to use the text file endpoint or a different data source.");
    
    // Skip header row (first row)
    $dataRows = array_slice($data, 1);
    
    $startDateTime = new DateTime($startDate);
    $endDateTime = new DateTime($endDate);
    $endDateTime->modify('+1 day'); // Include end date
    
    $inserted = 0;
    $updated = 0;
    $skipped = 0;
    $errors = 0;
    
    // Group data by date for batch processing
    $dataByDate = [];
    
    foreach ($dataRows as $row) {
        if (!is_array($row) || count($row) < 2) {
            continue;
        }
        
        $timestamp = $row[0];
        if (empty($timestamp)) {
            continue;
        }
        
        // Parse timestamp (format: "2025-01-14 15:00:00.000" or "2025-01-14T15:00:00.000Z")
        $dateTime = DateTime::createFromFormat('Y-m-d H:i:s.u', $timestamp);
        if (!$dateTime) {
            $dateTime = DateTime::createFromFormat('Y-m-d H:i:s', $timestamp);
        }
        if (!$dateTime) {
            $dateTime = DateTime::createFromFormat('Y-m-d\TH:i:s.u\Z', $timestamp);
        }
        if (!$dateTime) {
            $dateTime = DateTime::createFromFormat('Y-m-d\TH:i:s\Z', $timestamp);
        }
        
        if (!$dateTime) {
            $skipped++;
            continue;
        }
        
        // Check if within date range
        if ($dateTime < $startDateTime || $dateTime >= $endDateTime) {
            continue;
        }
        
        $dateKey = $dateTime->format('Y-m-d');
        
        if (!isset($dataByDate[$dateKey])) {
            $dataByDate[$dateKey] = [];
        }
        
        $dataByDate[$dateKey][] = $row;
    }
    
    logMessage("Found " . count($dataByDate) . " unique dates with data");
    
    // Process each date
    foreach ($dataByDate as $dateKey => $rows) {
        // The NOAA API format has headers: ['time_tag', 'Kp', 'a_running', 'station_count']
        // We need to preserve the original format from the API
        // Get the headers from the original data
        $headers = $data[0]; // First row is headers
        
        // Get all data for this date (24 hours worth, typically 8 data points for 3-hour intervals)
        $dayData = [
            $headers, // Use original headers
            ...$rows
        ];
        
        $jsonData = json_encode($dayData);
        $dataDate = $dateKey;
        
        // Check if record already exists
        $stmt = $db->prepare("SELECT id FROM swpc_json_data WHERE data_type = 'planetary-k-index' AND data_date = ?");
        $stmt->execute([$dataDate]);
        $existing = $stmt->fetch();
        
        if ($existing) {
            // Update existing record
            $stmt = $db->prepare("
                UPDATE swpc_json_data 
                SET json_data = ?, 
                    fetched_at = ?,
                    metadata = ?,
                    updated_at = CURRENT_TIMESTAMP
                WHERE data_type = 'planetary-k-index' AND data_date = ?
            ");
            
            $metadata = json_encode([
                'description' => 'Planetary K-index (3-hour data) - Backfilled',
                'fetched_by' => 'backfill_kp_index_data.php',
                'data_rows' => count($rows),
                'backfill_date' => date('Y-m-d H:i:s')
            ]);
            
            $stmt->execute([
                $jsonData,
                getCurrentUTC(),
                $metadata,
                $dataDate
            ]);
            $updated++;
        } else {
            // Insert new record
            $stmt = $db->prepare("
                INSERT INTO swpc_json_data 
                (data_type, data_url, json_data, fetched_at, data_date, metadata)
                VALUES (?, ?, ?, ?, ?, ?)
            ");
            
            $metadata = json_encode([
                'description' => 'Planetary K-index (3-hour data) - Backfilled',
                'fetched_by' => 'backfill_kp_index_data.php',
                'data_rows' => count($rows),
                'backfill_date' => date('Y-m-d H:i:s')
            ]);
            
            $stmt->execute([
                'planetary-k-index',
                $apiUrl,
                $jsonData,
                getCurrentUTC(),
                $dataDate,
                $metadata
            ]);
            $inserted++;
        }
        
        if ($inserted % 100 === 0 || $updated % 100 === 0) {
            logMessage("Processed $dateKey: $inserted inserted, $updated updated so far");
        }
    }
    
    logMessage("Backfill complete: $inserted inserted, $updated updated, $skipped skipped, $errors errors");
    
} catch (Exception $e) {
    logMessage("Error during backfill: " . $e->getMessage(), 'ERROR');
    exit(1);
}


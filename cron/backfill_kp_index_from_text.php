<?php
/**
 * Backfill Historical Kp Index Data from Text File
 * Fetches historical Planetary K-index data from NOAA SWPC text file endpoint
 * 
 * This script uses the text file endpoint which has decades of historical data
 * Usage: php backfill_kp_index_from_text.php [start_date] [end_date]
 * Example: php backfill_kp_index_from_text.php 2024-07-01 2025-01-01
 */

require_once __DIR__ . '/../includes/functions.php';

logMessage('Starting Kp index data backfill from text file');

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
$startDate = isset($argv[1]) ? $argv[1] : date('Y-m-d', strtotime('-6 months'));
$endDate = isset($argv[2]) ? $argv[2] : date('Y-m-d');

logMessage("Backfilling data from $startDate to $endDate");

// The text file endpoint has historical data
$textUrl = 'https://services.swpc.noaa.gov/text/daily-geomagnetic-indices.txt';

try {
    logMessage("Fetching data from: $textUrl");
    $textData = httpRequest($textUrl, ['timeout' => 120]);
    
    if (!$textData) {
        logMessage("Failed to fetch data", 'ERROR');
        exit(1);
    }
    
    $startDateTime = new DateTime($startDate);
    $endDateTime = new DateTime($endDate);
    $endDateTime->modify('+1 day'); // Include end date
    
    $inserted = 0;
    $updated = 0;
    $skipped = 0;
    $errors = 0;
    
    // Parse text file
    // Format: Date YYYY MM DD | Kp indices (8 values per day, 3-hour intervals)
    // Example: "2024 07 01  2.33  2.00  1.67  1.67  2.00  2.33  2.67  3.00"
    
    $lines = explode("\n", $textData);
    $dataByDate = [];
    $headers = ['time_tag', 'Kp', 'a_running', 'station_count']; // Match JSON format
    
    foreach ($lines as $line) {
        $line = trim($line);
        
        // Skip empty lines and header lines
        if (empty($line) || strpos($line, '#') === 0 || strpos($line, 'Date') === 0) {
            continue;
        }
        
        // Parse line: "YYYY MM DD  Kp1  Kp2  Kp3  Kp4  Kp5  Kp6  Kp7  Kp8"
        $parts = preg_split('/\s+/', $line);
        
        if (count($parts) < 11) { // Need at least YYYY MM DD + 8 Kp values
            continue;
        }
        
        $year = intval($parts[0]);
        $month = intval($parts[1]);
        $day = intval($parts[2]);
        
        // Validate date
        if ($year < 1900 || $year > 2100 || $month < 1 || $month > 12 || $day < 1 || $day > 31) {
            continue;
        }
        
        $dateKey = sprintf('%04d-%02d-%02d', $year, $month, $day);
        $dateTime = DateTime::createFromFormat('Y-m-d', $dateKey);
        
        if (!$dateTime) {
            $skipped++;
            continue;
        }
        
        // Check if within date range
        if ($dateTime < $startDateTime || $dateTime >= $endDateTime) {
            continue;
        }
        
        // Extract 8 Kp values (3-hour intervals: 00:00, 03:00, 06:00, 09:00, 12:00, 15:00, 18:00, 21:00)
        $kpValues = [];
        for ($i = 0; $i < 8; $i++) {
            $kpIndex = 3 + $i; // Skip YYYY MM DD
            if (isset($parts[$kpIndex])) {
                $kp = floatval($parts[$kpIndex]);
                $kpValues[] = $kp;
            }
        }
        
        if (count($kpValues) !== 8) {
            $skipped++;
            continue;
        }
        
        // Create data rows for this day (8 rows, one per 3-hour interval)
        if (!isset($dataByDate[$dateKey])) {
            $dataByDate[$dateKey] = [];
        }
        
        $hours = [0, 3, 6, 9, 12, 15, 18, 21];
        foreach ($hours as $idx => $hour) {
            $timestamp = sprintf('%s %02d:00:00.000', $dateKey, $hour);
            $dataByDate[$dateKey][] = [
                $timestamp,
                number_format($kpValues[$idx], 2, '.', ''),
                '0', // a_running (not in text file, use 0)
                '8'  // station_count (not in text file, use 8)
            ];
        }
    }
    
    logMessage("Found " . count($dataByDate) . " unique dates with data");
    
    // Process each date
    foreach ($dataByDate as $dateKey => $rows) {
        // Create JSON data in the same format as the JSON API
        $dayData = [
            $headers, // Headers
            ...$rows   // Data rows
        ];
        
        $jsonData = json_encode($dayData);
        
        // Check if record already exists
        $stmt = $db->prepare("SELECT id FROM swpc_json_data WHERE data_type = 'planetary-k-index' AND data_date = ?");
        $stmt->execute([$dateKey]);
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
                'description' => 'Planetary K-index (3-hour data) - Backfilled from text file',
                'fetched_by' => 'backfill_kp_index_from_text.php',
                'data_rows' => count($rows),
                'backfill_date' => date('Y-m-d H:i:s')
            ]);
            
            $stmt->execute([
                $jsonData,
                getCurrentUTC(),
                $metadata,
                $dateKey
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
                'description' => 'Planetary K-index (3-hour data) - Backfilled from text file',
                'fetched_by' => 'backfill_kp_index_from_text.php',
                'data_rows' => count($rows),
                'backfill_date' => date('Y-m-d H:i:s')
            ]);
            
            $stmt->execute([
                'planetary-k-index',
                $textUrl,
                $jsonData,
                getCurrentUTC(),
                $dateKey,
                $metadata
            ]);
            $inserted++;
        }
        
        if (($inserted + $updated) % 100 === 0) {
            logMessage("Processed $dateKey: $inserted inserted, $updated updated so far");
        }
    }
    
    logMessage("Backfill complete: $inserted inserted, $updated updated, $skipped skipped, $errors errors");
    
} catch (Exception $e) {
    logMessage("Error during backfill: " . $e->getMessage(), 'ERROR');
    exit(1);
}


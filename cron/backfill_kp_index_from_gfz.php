<?php
/**
 * Backfill Historical Kp Index Data from GFZ
 * Fetches historical Planetary K-index data from GFZ German Research Centre
 * 
 * GFZ provides historical Kp index data via FTP
 * Alternative: Use Kyoto WDC or NOAA NCEI for historical data
 * 
 * This script uses the GFZ FTP server to download historical Kp index data
 * Usage: php backfill_kp_index_from_gfz.php [start_date] [end_date]
 * Example: php backfill_kp_index_from_gfz.php 2024-07-01 2025-01-01
 */

require_once __DIR__ . '/../includes/functions.php';

logMessage('Starting Kp index data backfill from GFZ');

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

// GFZ Potsdam provides comprehensive historical Kp index data
// URL: https://kp.gfz.de/kpdata?startdate=YYYY-MM-DD&enddate=YYYY-MM-DD&format=kp1
// Format: "Geomagnetic and solar indices (Kp, ap, Ap, SN, F10.7)"
// Data goes back to 1932
$gfzUrl = sprintf('https://kp.gfz.de/kpdata?startdate=%s&enddate=%s&format=kp1', 
    urlencode($startDate), 
    urlencode($endDate)
);

try {
    logMessage("Fetching data from GFZ Potsdam: $gfzUrl");
    $textData = httpRequest($gfzUrl, ['timeout' => 180]); // Longer timeout for large datasets
    
    if (!$textData) {
        logMessage("Failed to fetch data from GFZ Potsdam", 'ERROR');
        exit(1);
    }
    
    $startDateTime = new DateTime($startDate);
    $endDateTime = new DateTime($endDate);
    $endDateTime->modify('+1 day'); // Include end date
    
    $inserted = 0;
    $updated = 0;
    $skipped = 0;
    $errors = 0;
    
    // Parse GFZ format: "Geomagnetic and solar indices (Kp, ap, Ap, SN, F10.7)"
    // Format: YYYY MM DD (day_of_year) (some_number) (more_numbers) Kp1 Kp2 Kp3 Kp4 Kp5 Kp6 Kp7 Kp8 Ap1 Ap2 Ap3 Ap4 Ap5 Ap6 Ap7 Ap8 (more values)
    // Example: "1932 01 01     0     0.5 1352 10  3.333  2.667  2.333  2.667  3.333  2.667  3.333  3.333   18   12    9   12   18   12   18   18    15  22     -1.0     -1.0 2"
    // Kp values are already in decimal format (3.333 = Kp 3.33), not divided by 10
    
    $lines = explode("\n", $textData);
    $dataByDate = [];
    // Updated headers to include ap values
    $headers = ['time_tag', 'Kp', 'ap', 'station_count'];
    
    logMessage("Parsing " . count($lines) . " lines from GFZ data");
    
    foreach ($lines as $lineNum => $line) {
        $line = trim($line);
        
        // Skip empty lines and header lines
        if (empty($line) || strpos($line, '#') === 0 || strpos($line, 'Date') === 0 || !preg_match('/^\d{4}\s+\d+\s+\d+/', $line)) {
            continue;
        }
        
        // Parse line: Extract YYYY MM DD and 8 Kp values
        // The line starts with YYYY MM DD, then has various fields, then 8 Kp values
        // We need to find where the Kp values start (after the date and some numeric fields)
        $parts = preg_split('/\s+/', $line);
        
        if (count($parts) < 15) { // Need at least date + fields + 8 Kp values
            continue;
        }
        
        $year = intval($parts[0]);
        $month = intval($parts[1]);
        $day = intval($parts[2]);
        
        // Validate date
        if ($year < 1900 || $year > 2100 || $month < 1 || $month > 12 || $day < 1 || $day > 31) {
            $skipped++;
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
        
        // GFZ format: "Geomagnetic and solar indices (Kp, ap, Ap, SN, F10.7)"
        // Structure:
        // - parts[0-2]: YYYY MM DD
        // - parts[3-6]: Metadata (day_of_year, fractional_date, year_number, some_number)
        // - parts[7-14]: 8 Kp values (3-hour intervals: 00:00, 03:00, 06:00, 09:00, 12:00, 15:00, 18:00, 21:00)
        // - parts[15-22]: 8 ap values (3-hour Ap indices, same intervals)
        // - parts[23]: Ap (daily Ap index, calculated from the 8 ap values)
        // - parts[24]: SN (sunspot number)
        // - parts[25]: F10.7 (solar radio flux at 10.7 cm, sfu)
        // - parts[26]: F10.7 adjusted (maybe smoothed or adjusted value)
        // - parts[27]: Flag or indicator
        
        // Need at least 28 parts for complete data
        if (count($parts) < 28) {
            $skipped++;
            continue;
        }
        
        // Extract 8 Kp values starting at index 7
        $kpValues = [];
        for ($i = 0; $i < 8; $i++) {
            $kpIndex = 7 + $i;
            if (isset($parts[$kpIndex])) {
                $kp = floatval($parts[$kpIndex]);
                // Validate Kp value (should be between 0 and 10)
                if ($kp < 0 || $kp > 10) {
                    // Invalid Kp value, skip this line
                    $skipped++;
                    continue 2;
                }
                // Round to 2 decimal places to match our format
                $kpValues[] = round($kp, 2);
            } else {
                $skipped++;
                continue 2; // Skip this line
            }
        }
        
        // Extract 8 ap values starting at index 15
        $apValues = [];
        for ($i = 0; $i < 8; $i++) {
            $apIndex = 15 + $i;
            if (isset($parts[$apIndex])) {
                $ap = floatval($parts[$apIndex]);
                // ap values should be positive (typically 0-400)
                if ($ap < 0 || $ap > 500) {
                    $skipped++;
                    continue 2;
                }
                $apValues[] = round($ap, 1);
            } else {
                $skipped++;
                continue 2;
            }
        }
        
        // Extract daily values
        $dailyAp = isset($parts[23]) ? floatval($parts[23]) : null;
        $sunspotNumber = isset($parts[24]) ? (is_numeric($parts[24]) ? intval($parts[24]) : null) : null;
        $f107 = isset($parts[25]) ? floatval($parts[25]) : null;
        $f107Adjusted = isset($parts[26]) ? floatval($parts[26]) : null;
        
        // Validate daily values
        if ($dailyAp !== null && ($dailyAp < 0 || $dailyAp > 500)) {
            $dailyAp = null;
        }
        if ($sunspotNumber !== null && ($sunspotNumber < 0 || $sunspotNumber > 500)) {
            $sunspotNumber = null;
        }
        if ($f107 !== null && ($f107 < 0 || $f107 > 500)) {
            $f107 = null;
        }
        if ($f107Adjusted !== null && ($f107Adjusted < 0 || $f107Adjusted > 500)) {
            $f107Adjusted = null;
        }
        
        if (count($kpValues) !== 8 || count($apValues) !== 8) {
            $skipped++;
            continue;
        }
        
        // Store additional data in metadata for this day
        $dayMetadata = [
            'ap_values' => $apValues, // 8 ap values (3-hour intervals)
            'daily_ap' => $dailyAp !== null ? round($dailyAp, 1) : null,
            'sunspot_number' => $sunspotNumber,
            'f107' => $f107 !== null ? round($f107, 1) : null,
            'f107_adjusted' => $f107Adjusted !== null ? round($f107Adjusted, 1) : null
        ];
        
        // Create data rows for this day (8 rows, one per 3-hour interval)
        if (!isset($dataByDate[$dateKey])) {
            $dataByDate[$dateKey] = [
                'rows' => [],
                'metadata' => $dayMetadata
            ];
        }
        
        $hours = [0, 3, 6, 9, 12, 15, 18, 21];
        foreach ($hours as $idx => $hour) {
            $timestamp = sprintf('%s %02d:00:00.000', $dateKey, $hour);
            $dataByDate[$dateKey]['rows'][] = [
                $timestamp,
                number_format($kpValues[$idx], 2, '.', ''),
                number_format($apValues[$idx], 1, '.', ''), // ap value for this 3-hour interval
                '8'  // station_count (standard is 8)
            ];
        }
    }
    
    logMessage("Found " . count($dataByDate) . " unique dates with data");
    
    // Process each date
    foreach ($dataByDate as $dateKey => $dayData) {
        $rows = $dayData['rows'];
        $dayMetadata = $dayData['metadata'];
        
        // Create JSON data in the same format as the JSON API
        $dayDataArray = [
            $headers, // Headers
            ...$rows   // Data rows
        ];
        
        $jsonData = json_encode($dayDataArray);
        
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
                'description' => 'Planetary K-index (3-hour data) with ap, Ap, SN, F10.7 - Backfilled from GFZ Potsdam',
                'fetched_by' => 'backfill_kp_index_from_gfz.php',
                'data_rows' => count($rows),
                'backfill_date' => date('Y-m-d H:i:s'),
                'source' => 'GFZ Potsdam (kp.gfz.de)',
                'format' => 'kp1 (Geomagnetic and solar indices)',
                'daily_ap' => $dayMetadata['daily_ap'],
                'sunspot_number' => $dayMetadata['sunspot_number'],
                'f107' => $dayMetadata['f107'],
                'f107_adjusted' => $dayMetadata['f107_adjusted']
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
                'description' => 'Planetary K-index (3-hour data) with ap, Ap, SN, F10.7 - Backfilled from GFZ Potsdam',
                'fetched_by' => 'backfill_kp_index_from_gfz.php',
                'data_rows' => count($rows),
                'backfill_date' => date('Y-m-d H:i:s'),
                'source' => 'GFZ Potsdam (kp.gfz.de)',
                'format' => 'kp1 (Geomagnetic and solar indices)',
                'daily_ap' => $dayMetadata['daily_ap'],
                'sunspot_number' => $dayMetadata['sunspot_number'],
                'f107' => $dayMetadata['f107'],
                'f107_adjusted' => $dayMetadata['f107_adjusted']
            ]);
            
            $stmt->execute([
                'planetary-k-index',
                $gfzUrl,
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


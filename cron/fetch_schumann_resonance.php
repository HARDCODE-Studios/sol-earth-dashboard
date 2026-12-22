<?php
/**
 * Fetch Schumann Resonance Data
 * Fetches real-time Schumann Resonance data and stores it in the database
 * Runs every 15 minutes via cron
 */

require_once __DIR__ . '/../includes/functions.php';

$db = getDB();
$config = require __DIR__ . '/../config/schumann_data_sources.php';

logMessage("Starting Schumann Resonance data fetch");

try {
    // Ensure table exists
    $createTableSql = file_get_contents(__DIR__ . '/../sql/schumann_resonance_table.sql');
    // Remove CREATE DATABASE and USE statements if present
    $createTableSql = preg_replace('/CREATE DATABASE.*?;/i', '', $createTableSql);
    $createTableSql = preg_replace('/USE.*?;/i', '', $createTableSql);
    $createTableSql = preg_replace('/IF NOT EXISTS/', '', $createTableSql);
    
    try {
        $db->exec($createTableSql);
        logMessage("Schumann Resonance table created or already exists");
    } catch (PDOException $e) {
        // Table might already exist, which is fine
        if (strpos($e->getMessage(), 'already exists') === false) {
            logMessage("Error creating table (may already exist): " . $e->getMessage(), 'WARNING');
        }
    }
    
    $activeSourceId = $config['active_source'] ?? $config['default_source'];
    $activeSource = null;
    
    foreach ($config['data_sources'] as $source) {
        if ($source['id'] === $activeSourceId) {
            $activeSource = $source;
            break;
        }
    }
    
    if (!$activeSource) {
        logMessage("Active source not found, using default", 'WARNING');
        foreach ($config['data_sources'] as $source) {
            if ($source['id'] === $config['default_source']) {
                $activeSource = $source;
                break;
            }
        }
    }
    
    if (!$activeSource) {
        throw new Exception("No data source configured");
    }
    
    logMessage("Using data source: " . $activeSource['name']);
    
    // Get data for the last 24 hours
    $now = new DateTime('now', new DateTimeZone('UTC'));
    $startDateTime = clone $now;
    $startDateTime->sub(new DateInterval('PT24H'));
    
    $data = null;
    $inserted = 0;
    $updated = 0;
    
    // Try to fetch from external source
    if ($activeSource['type'] === 'web_scrape' && ($config['scraping']['enabled'] ?? false)) {
        require_once __DIR__ . '/../api/get_schumann_resonance.php';
        
        if ($activeSource['id'] === 'gci_heartmath') {
            logMessage("Attempting to fetch from GCI HeartMath");
            $data = fetchFromGCI($startDateTime, $now, $activeSource);
        } elseif ($activeSource['id'] === 'vlf_cumiana') {
            logMessage("Attempting to fetch from VLF Cumiana");
            $data = fetchFromCumiana($startDateTime, $now, $activeSource);
        } elseif ($activeSource['id'] === 'vlf_openlab') {
            logMessage("Attempting to fetch from VLF OpenLab");
            $data = fetchFromVLFOpenLab($startDateTime, $now);
        } elseif ($activeSource['id'] === 'schumann_today') {
            logMessage("Attempting to fetch from Schumann Resonance Today");
            $data = fetchFromSchumannToday($startDateTime, $now, $activeSource);
        }
    }
    
    // If we got data, store it in the database
    if ($data !== null && !empty($data)) {
        logMessage("Fetched " . count($data) . " data points from external source");
        
        $stmt = $db->prepare("
            INSERT INTO schumann_resonance (datetime, frequency, value, source, station)
            VALUES (:datetime, :frequency, :value, :source, :station)
            ON DUPLICATE KEY UPDATE
                frequency = VALUES(frequency),
                value = VALUES(value),
                updated_at = CURRENT_TIMESTAMP
        ");
        
        foreach ($data as $point) {
            try {
                $stmt->execute([
                    ':datetime' => $point['datetime'],
                    ':frequency' => $point['frequency'],
                    ':value' => $point['value'],
                    ':source' => $activeSource['id'],
                    ':station' => $point['station'] ?? null
                ]);
                
                if ($stmt->rowCount() > 0) {
                    if ($db->lastInsertId()) {
                        $inserted++;
                    } else {
                        $updated++;
                    }
                }
            } catch (PDOException $e) {
                // Skip duplicate or invalid entries
                if (strpos($e->getMessage(), 'Duplicate') === false) {
                    logMessage("Error inserting data point: " . $e->getMessage(), 'WARNING');
                }
            }
        }
        
        logMessage("Stored $inserted new and $updated updated data points");
    } else {
        logMessage("No data fetched from external source - may need to improve scraping or use alternative source", 'WARNING');
    }
    
    logMessage("Schumann Resonance fetch completed");
    
} catch (Exception $e) {
    logMessage("Error fetching Schumann Resonance data: " . $e->getMessage(), 'ERROR');
    exit(1);
}

<?php
/**
 * Setup Schumann Resonance Table
 * Creates the table and optionally inserts sample real data
 */

require_once __DIR__ . '/includes/functions.php';

echo "=== Setting up Schumann Resonance table ===\n\n";

try {
    $db = getDB();
    
    // Create table
    echo "1. Creating table...\n";
    $sql = file_get_contents(__DIR__ . '/sql/schumann_resonance_table.sql');
    $sql = preg_replace('/CREATE DATABASE.*?;/i', '', $sql);
    $sql = preg_replace('/USE.*?;/i', '', $sql);
    $sql = preg_replace('/IF NOT EXISTS/', '', $sql);
    
    try {
        $db->exec($sql);
        echo "   ✓ Table created successfully\n";
    } catch (PDOException $e) {
        if (strpos($e->getMessage(), 'already exists') !== false) {
            echo "   ✓ Table already exists\n";
        } else {
            throw $e;
        }
    }
    
    // Check if table has data
    $stmt = $db->query("SELECT COUNT(*) as cnt FROM schumann_resonance");
    $row = $stmt->fetch(PDO::FETCH_ASSOC);
    $count = $row['cnt'];
    
    echo "\n2. Current data in table: $count rows\n";
    
    if ($count == 0) {
        echo "\n3. Table is empty. To populate with real data:\n";
        echo "   - Run the cron job: php cron/fetch_schumann_resonance.php\n";
        echo "   - Or manually insert data using the API\n";
        echo "   - Or wait for the cron job to fetch data automatically\n";
    } else {
        echo "\n3. ✓ Table has data - API should use real data from database\n";
    }
    
    echo "\n=== Setup Complete ===\n";
    
} catch (Exception $e) {
    echo "ERROR: " . $e->getMessage() . "\n";
    exit(1);
}

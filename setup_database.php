<?php
/**
 * Database Setup Script
 * Run this script to create the database and tables
 * Usage: php setup_database.php
 */

// Database configuration - adjust these for your localhost setup
$db_config = [
    'host' => 'localhost',
    'username' => 'root',
    'password' => '',
    'database' => 'solar_damage_report',
    'charset' => 'utf8mb4'
];

echo "Solar Damage Report - Database Setup\n";
echo "====================================\n\n";

// Read schema file
$schema_file = __DIR__ . '/sql/schema.sql';

if (!file_exists($schema_file)) {
    die("Error: schema.sql file not found at: $schema_file\n");
}

$sql = file_get_contents($schema_file);

// Remove comments and clean up
$sql = preg_replace('/--.*$/m', '', $sql);
$sql = preg_replace('/CREATE DATABASE.*?;/i', '', $sql);
$sql = preg_replace('/USE .*?;/i', '', $sql);

// Split SQL into individual statements
$statements = array_filter(
    array_map('trim', explode(';', $sql)),
    function($stmt) {
        // Keep non-empty statements that contain CREATE TABLE
        return !empty($stmt) && preg_match('/CREATE TABLE/i', $stmt);
    }
);

echo "Found " . count($statements) . " CREATE TABLE statements.\n\n";

try {
    // Connect to MySQL server (without database)
    $pdo = new PDO(
        "mysql:host={$db_config['host']};charset={$db_config['charset']}",
        $db_config['username'],
        $db_config['password'],
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC
        ]
    );

    echo "Connected to MySQL server.\n";

    // Create database
    echo "Creating database '{$db_config['database']}'...\n";
    $pdo->exec("CREATE DATABASE IF NOT EXISTS `{$db_config['database']}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
    $pdo->exec("USE `{$db_config['database']}`");
    echo "Database created/selected successfully.\n\n";

    // Execute each statement
    echo "Creating tables...\n";
    $table_count = 0;
    
    foreach ($statements as $index => $statement) {
        // Skip empty statements
        if (empty(trim($statement))) {
            continue;
        }
        
        if (preg_match('/CREATE TABLE/i', $statement)) {
            // Extract table name for display
            if (preg_match('/CREATE TABLE\s+(?:IF NOT EXISTS\s+)?`?(\w+)`?/i', $statement, $matches)) {
                $table_name = $matches[1];
                echo "  Creating table: $table_name...\n";
                $table_count++;
            }
            
            try {
                $pdo->exec($statement);
                echo "    ✓ Success\n";
            } catch (PDOException $e) {
                // Ignore "table already exists" errors
                if (strpos($e->getMessage(), 'already exists') !== false) {
                    echo "    ⚠ Already exists\n";
                } else {
                    echo "    ✗ Error: " . $e->getMessage() . "\n";
                    echo "    Statement preview: " . substr($statement, 0, 100) . "...\n";
                }
            }
        }
    }

    echo "\n✓ Database setup completed successfully!\n";
    echo "  Created/verified $table_count tables.\n\n";
    
    // Verify tables
    echo "Verifying tables...\n";
    $stmt = $pdo->query("SHOW TABLES");
    $tables = $stmt->fetchAll(PDO::FETCH_COLUMN);
    
    foreach ($tables as $table) {
        $stmt = $pdo->query("SELECT COUNT(*) as count FROM `$table`");
        $count = $stmt->fetch()['count'];
        echo "  - $table: $count rows\n";
    }
    
    echo "\n✓ Setup complete! You can now run the data fetching scripts.\n";

} catch (PDOException $e) {
    die("Database Error: " . $e->getMessage() . "\n");
}


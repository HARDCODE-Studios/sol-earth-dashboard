<?php
/**
 * Create SWPC Images Table
 * Run this script to create the swpc_images table in the database
 */

require_once __DIR__ . '/../includes/functions.php';

echo "Creating SWPC Images table...\n";

$db = getDB();

try {
    $sql = "
    CREATE TABLE IF NOT EXISTS swpc_images (
        id INT PRIMARY KEY AUTO_INCREMENT,
        file_path VARCHAR(500) NOT NULL COMMENT 'Relative path from /images/ root',
        file_name VARCHAR(255) NOT NULL COMMENT 'Filename only',
        directory VARCHAR(500) DEFAULT '' COMMENT 'Subdirectory path (e.g., \"animations/lasco-c2/\")',
        category VARCHAR(50) NOT NULL COMMENT 'Auto-categorized (ACE, D-RAP, Aurora, etc.)',
        last_modified DATETIME COMMENT 'Last modified date from NOAA server',
        file_size INT DEFAULT 0 COMMENT 'File size in bytes',
        image_url VARCHAR(1000) NOT NULL COMMENT 'Full NOAA URL',
        local_path VARCHAR(500) COMMENT 'Cached local path relative to web root',
        cached_at DATETIME COMMENT 'When we cached the image',
        metadata JSON COMMENT 'Additional metadata',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_category (category),
        INDEX idx_directory (directory),
        INDEX idx_last_modified (last_modified),
        INDEX idx_file_path (file_path),
        UNIQUE KEY idx_unique_file_path (file_path)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ";
    
    $db->exec($sql);
    
    echo "✓ Table 'swpc_images' created successfully!\n";
    
    // Check if table exists and show structure
    $stmt = $db->query("SHOW TABLES LIKE 'swpc_images'");
    if ($stmt->rowCount() > 0) {
        echo "\nTable structure:\n";
        $stmt = $db->query("DESCRIBE swpc_images");
        $columns = $stmt->fetchAll(PDO::FETCH_ASSOC);
        printf("%-20s %-20s %-10s %-10s %-10s\n", "Field", "Type", "Null", "Key", "Default");
        echo str_repeat("-", 80) . "\n";
        foreach ($columns as $col) {
            printf("%-20s %-20s %-10s %-10s %-10s\n", 
                $col['Field'], 
                $col['Type'], 
                $col['Null'], 
                $col['Key'], 
                $col['Default'] ?? 'NULL'
            );
        }
    }
    
} catch (PDOException $e) {
    echo "✗ Error creating table: " . $e->getMessage() . "\n";
    exit(1);
}

echo "\nDone!\n";


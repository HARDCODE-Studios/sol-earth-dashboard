<?php
/**
 * Database Schema: Meteor Showers Table
 * Creates table for storing meteor shower data
 */

require_once __DIR__ . '/../includes/functions.php';

$db = getDB();

try {
    // Table: meteor_showers
    $db->exec("
        CREATE TABLE IF NOT EXISTS meteor_showers (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(255) NOT NULL,
            code VARCHAR(10) NOT NULL UNIQUE,
            peak_date DATE NOT NULL,
            start_date DATE NOT NULL,
            end_date DATE NOT NULL,
            zhr INT NOT NULL,
            velocity DECIMAL(5,2) NOT NULL,
            parent_body VARCHAR(255) NULL,
            constellation VARCHAR(100) NULL,
            radiant VARCHAR(100) NULL,
            best_viewing VARCHAR(255) NULL,
            description TEXT NULL,
            viewing_tips TEXT NULL,
            year INT NOT NULL,
            last_updated DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_code (code),
            INDEX idx_year (year),
            INDEX idx_peak_date (peak_date),
            INDEX idx_start_date (start_date),
            INDEX idx_end_date (end_date)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");
    
    echo "Meteor showers table created successfully.\n";
    
} catch (PDOException $e) {
    echo "Error creating table: " . $e->getMessage() . "\n";
    exit(1);
}


<?php
/**
 * Database Schema: Solar Data Sources Sitemap Tables
 * Creates tables for tracking solar data sources and image sources
 */

require_once __DIR__ . '/../includes/functions.php';

$db = getDB();

try {
    // Table: solar_data_sources
    $db->exec("
        CREATE TABLE IF NOT EXISTS solar_data_sources (
            id INT AUTO_INCREMENT PRIMARY KEY,
            source_url VARCHAR(500) NOT NULL,
            source_name VARCHAR(255) NOT NULL,
            instrument VARCHAR(100) NULL,
            path_pattern VARCHAR(500) NULL,
            date_format VARCHAR(50) NULL,
            filename_patterns TEXT NULL,
            last_updated DATETIME NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_source (source_name),
            INDEX idx_instrument (instrument),
            INDEX idx_updated (last_updated)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");
    
    // Table: solar_image_sources
    $db->exec("
        CREATE TABLE IF NOT EXISTS solar_image_sources (
            id INT AUTO_INCREMENT PRIMARY KEY,
            image_id INT NULL,
            source_url VARCHAR(500) NOT NULL,
            source_name VARCHAR(255) NOT NULL,
            instrument VARCHAR(100) NULL,
            extracted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_image_id (image_id),
            INDEX idx_source (source_name),
            INDEX idx_instrument (instrument),
            FOREIGN KEY (image_id) REFERENCES solar_images(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");
    
    echo "Solar sitemap tables created successfully.\n";
    
} catch (PDOException $e) {
    echo "Error creating tables: " . $e->getMessage() . "\n";
    exit(1);
}


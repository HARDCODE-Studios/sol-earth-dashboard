<?php
/**
 * Update SWPC Database Schema
 * Ensures all required tables and columns exist for SWPC animations
 */

require_once __DIR__ . '/../includes/functions.php';

logMessage('Starting SWPC database schema update');

$db = getDB();

try {
    // 1. Ensure swpc_images table exists with all required columns
    logMessage('Checking swpc_images table...');
    
    $db->exec("
        CREATE TABLE IF NOT EXISTS swpc_images (
            id INT PRIMARY KEY AUTO_INCREMENT,
            file_path VARCHAR(500) NOT NULL,
            file_name VARCHAR(255) NOT NULL,
            directory VARCHAR(500) DEFAULT '',
            category VARCHAR(50) NOT NULL,
            last_modified DATETIME,
            image_timestamp DATETIME COMMENT 'Timestamp extracted from filename or metadata',
            file_size INT DEFAULT 0,
            image_url VARCHAR(1000) NOT NULL,
            local_path VARCHAR(500),
            cached_at DATETIME,
            metadata JSON,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_category (category),
            INDEX idx_directory (directory),
            INDEX idx_last_modified (last_modified),
            INDEX idx_image_timestamp (image_timestamp),
            INDEX idx_file_path (file_path),
            UNIQUE KEY idx_unique_file_path (file_path)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");
    
    // Check and add missing columns
    $columns = $db->query("SHOW COLUMNS FROM swpc_images")->fetchAll(PDO::FETCH_COLUMN);
    
    if (!in_array('image_url', $columns)) {
        logMessage('Adding image_url column to swpc_images...');
        $db->exec("ALTER TABLE swpc_images ADD COLUMN image_url VARCHAR(1000) NOT NULL DEFAULT '' AFTER file_size");
    }
    
    if (!in_array('image_timestamp', $columns)) {
        logMessage('Adding image_timestamp column to swpc_images...');
        $db->exec("ALTER TABLE swpc_images ADD COLUMN image_timestamp DATETIME COMMENT 'Timestamp extracted from filename or metadata' AFTER last_modified");
    }
    
    // Add index for image_timestamp if it doesn't exist
    $indexes = $db->query("SHOW INDEXES FROM swpc_images WHERE Key_name = 'idx_image_timestamp'")->fetchAll();
    if (empty($indexes)) {
        logMessage('Adding index for image_timestamp...');
        $db->exec("ALTER TABLE swpc_images ADD INDEX idx_image_timestamp (image_timestamp)");
    }
    
    // Add index for image_url if it doesn't exist
    $indexes = $db->query("SHOW INDEXES FROM swpc_images WHERE Key_name = 'idx_image_url'")->fetchAll();
    if (empty($indexes)) {
        logMessage('Adding index for image_url...');
        $db->exec("ALTER TABLE swpc_images ADD INDEX idx_image_url (image_url(255))");
    }
    
    logMessage('✓ swpc_images table is up to date');
    
    // 2. Ensure swpc_products table exists
    logMessage('Checking swpc_products table...');
    
    $db->exec("
        CREATE TABLE IF NOT EXISTS swpc_products (
            id INT PRIMARY KEY AUTO_INCREMENT,
            product_name VARCHAR(255) NOT NULL,
            product_url VARCHAR(500) NOT NULL,
            product_slug VARCHAR(255),
            product_type VARCHAR(100),
            description TEXT,
            animation_urls JSON,
            data_urls JSON,
            image_urls JSON,
            metadata JSON,
            last_fetched DATETIME,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_product_slug (product_slug),
            INDEX idx_product_type (product_type),
            INDEX idx_last_fetched (last_fetched),
            UNIQUE KEY idx_unique_product_url (product_url)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");
    
    logMessage('✓ swpc_products table is up to date');
    
    // 3. Summary
    $imageCount = $db->query("SELECT COUNT(*) FROM swpc_images")->fetchColumn();
    $productCount = $db->query("SELECT COUNT(*) FROM swpc_products")->fetchColumn();
    
    logMessage("Database schema update complete!");
    logMessage("  - swpc_images: $imageCount records");
    logMessage("  - swpc_products: $productCount records");
    
    echo json_encode([
        'success' => true,
        'message' => 'SWPC database schema updated successfully',
        'swpc_images_count' => (int)$imageCount,
        'swpc_products_count' => (int)$productCount
    ], JSON_PRETTY_PRINT);
    
} catch (Exception $e) {
    logMessage("Error updating database schema: " . $e->getMessage(), 'ERROR');
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage(),
        'file' => $e->getFile(),
        'line' => $e->getLine()
    ], JSON_PRETTY_PRINT);
}


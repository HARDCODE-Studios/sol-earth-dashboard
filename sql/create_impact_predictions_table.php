<?php
/**
 * Create Impact Predictions Table
 * Run this script to create the impact_predictions table
 */

require_once dirname(__DIR__) . DIRECTORY_SEPARATOR . 'includes' . DIRECTORY_SEPARATOR . 'functions.php';

try {
    $pdo = getDB();
    
    // Create impact_predictions table
    $sql = "
    CREATE TABLE IF NOT EXISTS impact_predictions (
        id INT PRIMARY KEY AUTO_INCREMENT,
        predicted_impact_time DATETIME NOT NULL,
        predicted_latitude DECIMAL(10, 7) NOT NULL,
        predicted_longitude DECIMAL(10, 7) NOT NULL,
        location_name VARCHAR(255),
        predicted_magnitude DECIMAL(5, 2),
        probability DECIMAL(5, 2),
        
        -- Source flare information
        flare_id INT,
        flare_intensity VARCHAR(20),
        flare_class VARCHAR(10),
        flare_peak_time DATETIME,
        flare_location VARCHAR(255),
        
        -- Calculation parameters
        cme_speed_km_s DECIMAL(10, 2),
        travel_time_hours DECIMAL(10, 2),
        base_probability DECIMAL(5, 2),
        intensity_bonus DECIMAL(5, 2),
        
        -- Additional metadata
        prediction_type ENUM('flare_based', 'earthquake_pattern', 'mixed') DEFAULT 'flare_based',
        calculation_data JSON,
        
        -- Timestamps
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        
        INDEX idx_predicted_time (predicted_impact_time),
        INDEX idx_created_at (created_at),
        INDEX idx_flare_id (flare_id),
        INDEX idx_location (predicted_latitude, predicted_longitude)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    ";
    
    $pdo->exec($sql);
    
    // Create prediction_earthquakes table to track earthquakes within range
    $sql2 = "
    CREATE TABLE IF NOT EXISTS prediction_earthquakes (
        id INT PRIMARY KEY AUTO_INCREMENT,
        prediction_id INT NOT NULL,
        earthquake_id INT NOT NULL,
        distance_km DECIMAL(10, 2),
        time_diff_hours DECIMAL(10, 2),
        is_within_range TINYINT(1) DEFAULT 1,
        
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        
        FOREIGN KEY (prediction_id) REFERENCES impact_predictions(id) ON DELETE CASCADE,
        FOREIGN KEY (earthquake_id) REFERENCES earthquakes(id) ON DELETE CASCADE,
        
        INDEX idx_prediction_id (prediction_id),
        INDEX idx_earthquake_id (earthquake_id),
        INDEX idx_within_range (is_within_range)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    ";
    
    $pdo->exec($sql2);
    
    echo "Successfully created impact_predictions and prediction_earthquakes tables.\n";
    
} catch (PDOException $e) {
    echo "Error: " . $e->getMessage() . "\n";
    exit(1);
}


-- SWPC JSON Data Table
-- Stores JSON data from NOAA SWPC products endpoints (K-index, scales, etc.)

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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


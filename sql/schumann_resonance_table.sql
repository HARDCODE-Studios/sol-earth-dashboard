-- Schumann Resonance Data Table
-- Stores real-time and historical Schumann Resonance frequency measurements

CREATE TABLE IF NOT EXISTS schumann_resonance (
    id INT PRIMARY KEY AUTO_INCREMENT,
    datetime DATETIME NOT NULL,
    frequency DECIMAL(6,3) NOT NULL COMMENT 'Frequency in Hz (typically 7.70-7.95)',
    value DECIMAL(6,3) NOT NULL COMMENT 'Same as frequency for compatibility',
    source VARCHAR(50) DEFAULT 'gci_heartmath' COMMENT 'Data source identifier',
    station VARCHAR(100) COMMENT 'Monitoring station name/location',
    quality_score DECIMAL(3,2) COMMENT 'Data quality score 0-1',
    raw_data JSON COMMENT 'Additional raw data from source',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_datetime (datetime),
    INDEX idx_source (source),
    INDEX idx_datetime_source (datetime, source),
    UNIQUE KEY idx_unique_datetime_source (datetime, source, station)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

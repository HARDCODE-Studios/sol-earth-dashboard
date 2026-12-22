-- Solar Damage Report Database Schema
-- MySQL 8.3.16

CREATE DATABASE IF NOT EXISTS solar_damage_report CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE solar_damage_report;

-- Earthquakes table
CREATE TABLE IF NOT EXISTS earthquakes (
    id INT PRIMARY KEY AUTO_INCREMENT,
    usgs_event_id VARCHAR(50) NOT NULL,
    source VARCHAR(50) DEFAULT 'usgs',
    magnitude DECIMAL(5,2),
    magnitude_type VARCHAR(10),
    latitude DECIMAL(10,7),
    longitude DECIMAL(10,7),
    depth DECIMAL(10,2),
    event_time DATETIME NOT NULL,
    location_description VARCHAR(255),
    place VARCHAR(255),
    url VARCHAR(500),
    alert VARCHAR(50),
    status VARCHAR(50),
    tsunami TINYINT(1) DEFAULT 0,
    significance INT,
    sun_facing_daylight TINYINT(1) DEFAULT 0,
    sun_facing_subsolar TINYINT(1) DEFAULT 0,
    subsolar_distance DECIMAL(10,7),
    solar_elevation DECIMAL(8,4),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_event_time (event_time),
    INDEX idx_magnitude (magnitude),
    INDEX idx_location (latitude, longitude),
    INDEX idx_sun_facing_daylight (sun_facing_daylight),
    INDEX idx_sun_facing_subsolar (sun_facing_subsolar),
    INDEX idx_magnitude_type (magnitude_type),
    INDEX idx_source (source),
    UNIQUE KEY idx_source_event_id (source, usgs_event_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Solar images table
CREATE TABLE IF NOT EXISTS solar_images (
    id INT PRIMARY KEY AUTO_INCREMENT,
    source VARCHAR(50) NOT NULL,
    image_type VARCHAR(50) NOT NULL,
    image_url VARCHAR(1000) NOT NULL,
    local_path VARCHAR(500),
    timestamp DATETIME NOT NULL,
    metadata JSON,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_timestamp (timestamp),
    INDEX idx_source (source, image_type),
    INDEX idx_source_timestamp (source, timestamp)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Space weather conditions table
CREATE TABLE IF NOT EXISTS space_weather_conditions (
    id INT PRIMARY KEY AUTO_INCREMENT,
    timestamp DATETIME NOT NULL,
    kp_index DECIMAL(4,2),
    kp_index_3h DECIMAL(4,2),
    solar_wind_speed DECIMAL(8,2),
    solar_wind_density DECIMAL(10,4),
    bz_component DECIMAL(8,2),
    bt DECIMAL(8,2),
    proton_flux_10mev DECIMAL(12,4),
    proton_flux_50mev DECIMAL(12,4),
    proton_flux_100mev DECIMAL(12,4),
    proton_flux_500mev DECIMAL(12,4),
    electron_flux DECIMAL(12,4),
    aurora_power DECIMAL(8,2),
    geomagnetic_storm TINYINT(1) DEFAULT 0,
    solar_r_scale VARCHAR(5),
    solar_s_scale VARCHAR(5),
    solar_g_scale VARCHAR(5),
    gle_flag TINYINT(1) DEFAULT 0,
    solar_flare_class VARCHAR(10),
    solar_flare_time DATETIME,
    cme_detected TINYINT(1) DEFAULT 0,
    cme_time DATETIME,
    sunspot_number INT,
    f107_radio_flux DECIMAL(8,2),
    source_url VARCHAR(500),
    raw_data JSON,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_timestamp (timestamp),
    UNIQUE KEY idx_unique_timestamp (timestamp)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Solar events table
CREATE TABLE IF NOT EXISTS solar_events (
    id INT PRIMARY KEY AUTO_INCREMENT,
    event_type VARCHAR(50) NOT NULL,
    start_time DATETIME,
    peak_time DATETIME,
    end_time DATETIME,
    intensity VARCHAR(20),
    location VARCHAR(100),
    cme_speed_kms DECIMAL(10,2),
    cme_width_deg DECIMAL(6,2),
    cme_is_earth_directed TINYINT(1),
    earth_impact_probability DECIMAL(5,2),
    description TEXT,
    source VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_times (start_time, peak_time, end_time),
    INDEX idx_event_type (event_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Space weather forecast table
CREATE TABLE IF NOT EXISTS space_weather_forecasts (
    id INT PRIMARY KEY AUTO_INCREMENT,
    product_type VARCHAR(100) NOT NULL,
    issue_time DATETIME NOT NULL,
    valid_from DATETIME,
    valid_to DATETIME,
    expected_max_g VARCHAR(5),
    expected_max_s VARCHAR(5),
    expected_max_r VARCHAR(5),
    probability_g1plus DECIMAL(5,2),
    probability_g4plus DECIMAL(5,2),
    summary TEXT,
    source VARCHAR(100),
    raw_data JSON,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY idx_product_issue (product_type, issue_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- SWPC Headlines table
CREATE TABLE IF NOT EXISTS swpc_headlines (
    id INT PRIMARY KEY AUTO_INCREMENT,
    headline VARCHAR(255) NOT NULL,
    subheadline VARCHAR(255),
    description TEXT,
    link_url VARCHAR(500),
    image_url VARCHAR(500),
    local_image_path VARCHAR(500),
    image_metadata JSON,
    published_at DATETIME,
    source VARCHAR(100) DEFAULT 'swpc_homepage',
    raw_data JSON,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY idx_headline_link (headline, link_url)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Correlations table
CREATE TABLE IF NOT EXISTS correlations (
    id INT PRIMARY KEY AUTO_INCREMENT,
    earthquake_id INT NOT NULL,
    solar_event_id INT,
    space_weather_id INT,
    time_difference_minutes INT,
    correlation_score DECIMAL(5,4),
    analysis_notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_earthquake (earthquake_id),
    INDEX idx_solar_event (solar_event_id),
    INDEX idx_space_weather (space_weather_id),
    INDEX idx_correlation_score (correlation_score),
    FOREIGN KEY (earthquake_id) REFERENCES earthquakes(id) ON DELETE CASCADE,
    FOREIGN KEY (solar_event_id) REFERENCES solar_events(id) ON DELETE SET NULL,
    FOREIGN KEY (space_weather_id) REFERENCES space_weather_conditions(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Comets table
CREATE TABLE IF NOT EXISTS comets (
    id INT PRIMARY KEY AUTO_INCREMENT,
    designation VARCHAR(100) UNIQUE NOT NULL,
    name VARCHAR(255),
    perihelion_distance DECIMAL(15,8),
    semi_major_axis DECIMAL(20,8),
    eccentricity DECIMAL(10,8),
    argument_of_perihelion DECIMAL(10,6),
    longitude_ascending_node DECIMAL(10,6),
    inclination DECIMAL(10,6),
    orbital_period DECIMAL(15,4),
    perihelion_time DATETIME,
    absolute_magnitude DECIMAL(6,2),
    slope_parameter DECIMAL(6,2),
    epoch VARCHAR(50),
    source_url VARCHAR(500),
    raw_data JSON,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_designation (designation),
    INDEX idx_name (name),
    INDEX idx_perihelion_time (perihelion_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Comet ephemeris table
CREATE TABLE IF NOT EXISTS comet_ephemeris (
    id INT PRIMARY KEY AUTO_INCREMENT,
    comet_id INT NOT NULL,
    date_utc DATETIME NOT NULL,
    ra DECIMAL(10,6),
    `dec` DECIMAL(10,6),
    delta DECIMAL(10,6),
    r DECIMAL(10,6),
    elongation DECIMAL(8,4),
    phase DECIMAL(6,2),
    magnitude DECIMAL(6,2),
    motion_arcmin DECIMAL(8,4),
    motion_pa DECIMAL(6,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_comet_date (comet_id, date_utc),
    INDEX idx_date_utc (date_utc),
    FOREIGN KEY (comet_id) REFERENCES comets(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


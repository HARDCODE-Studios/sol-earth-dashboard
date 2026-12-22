-- Migration: Add EIDA GFZ support fields to earthquakes table
-- Adds magnitude_type and source fields to support multiple data sources

-- Add magnitude_type field to store magnitude scale type (ml, m, mb, mw, md)
ALTER TABLE earthquakes 
ADD COLUMN IF NOT EXISTS magnitude_type VARCHAR(10) NULL AFTER magnitude,
ADD INDEX idx_magnitude_type (magnitude_type);

-- Add source field to track data source (usgs, eida_gfz, etc.)
ALTER TABLE earthquakes 
ADD COLUMN IF NOT EXISTS source VARCHAR(50) DEFAULT 'usgs' AFTER usgs_event_id,
ADD INDEX idx_source (source);

-- Modify unique constraint to allow same event ID from different sources
-- First, drop the old unique constraint on usgs_event_id
ALTER TABLE earthquakes 
DROP INDEX IF EXISTS usgs_event_id;

-- Add composite unique constraint on (source, usgs_event_id)
ALTER TABLE earthquakes 
ADD UNIQUE INDEX idx_source_event_id (source, usgs_event_id);

-- Update existing records to have source = 'usgs' if NULL
UPDATE earthquakes SET source = 'usgs' WHERE source IS NULL;


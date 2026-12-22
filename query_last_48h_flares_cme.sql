-- Query flares and CMEs from the last 48 hours
-- Table: solar_events

SELECT 
    id,
    event_type,
    start_time,
    peak_time,
    end_time,
    intensity,
    location,
    cme_speed_kms,
    cme_width_deg,
    cme_is_earth_directed,
    earth_impact_probability,
    description,
    source,
    created_at
FROM solar_events
WHERE event_type IN ('flare', 'FLR', 'cme', 'CME')
  AND COALESCE(peak_time, start_time) >= DATE_SUB(NOW(), INTERVAL 48 HOUR)
ORDER BY COALESCE(peak_time, start_time) DESC;

-- Alternative: Count by type
SELECT 
    event_type,
    COUNT(*) as count
FROM solar_events
WHERE event_type IN ('flare', 'FLR', 'cme', 'CME')
  AND COALESCE(peak_time, start_time) >= DATE_SUB(NOW(), INTERVAL 48 HOUR)
GROUP BY event_type;

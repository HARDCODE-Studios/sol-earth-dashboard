<?php
/**
 * Fetch Solar Images for Specific Event Times
 * Can be called with specific timestamps or run periodically to fetch images for recent events
 * Uses Helioviewer API and SDO data sources
 */

require_once __DIR__ . '/../includes/functions.php';

$config = getConfig();
$db = getDB();

logMessage("Starting solar images fetch for specific event times");

try {
    $inserted = 0;
    $updated = 0;
    
    // Get recent solar events without images (within last 7 days)
    $sql = "
        SELECT se.*, 
               (SELECT COUNT(*) FROM solar_images si 
                WHERE si.timestamp >= DATE_SUB(se.peak_time, INTERVAL 30 MINUTE)
                AND si.timestamp <= DATE_ADD(se.peak_time, INTERVAL 30 MINUTE)) as image_count
        FROM solar_events se
        WHERE se.peak_time >= DATE_SUB(NOW(), INTERVAL 7 DAY)
        AND (se.event_type = 'solar_flare' OR se.intensity IS NOT NULL)
        HAVING image_count = 0
        ORDER BY se.peak_time DESC
        LIMIT 20
    ";
    
    $stmt = $db->query($sql);
    $events = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    logMessage("Found " . count($events) . " events without images");
    
    foreach ($events as $event) {
        $eventTime = $event['peak_time'] ?: $event['start_time'];
        if (!$eventTime) continue;
        
        $eventDate = new DateTime($eventTime);
        $timestamp = $eventDate->format('Y-m-d H:i:s');
        
        logMessage("Processing event at: $timestamp");
        
        // Generate Helioviewer URL for this timestamp
        // Note: We store the URL, but actual image fetching happens client-side via Helioviewer
        // This allows us to track which events have image URLs available
        
        // For now, we'll try to fetch from known SDO sources
        // SDO AIA images are available via JSOC, but require specific formatting
        
        // Try to construct SDO AIA image URL
        // Format: https://sdo.gsfc.nasa.gov/assets/img/latest/latest_4096_0171.jpg (for AIA 171)
        // But this only works for latest images, not historical
        
        // Instead, we'll generate Helioviewer URLs and store metadata
        // The frontend will use these URLs to display images
        
        // Generate Helioviewer URL
        $isoTime = $eventDate->format('c'); // ISO 8601 format
        $helioviewerUrl = "https://helioviewer.org/?action=play&startTime=" . urlencode($isoTime) . 
                         "&endTime=" . urlencode($isoTime) . 
                         "&imageScale=2&observatory=SDO&instrument=AIA&detector=AIA&measurement=171";
        
        // Check if we already have a Helioviewer URL stored for this event
        $checkStmt = $db->prepare("
            SELECT id FROM solar_images 
            WHERE source = 'helioviewer' 
            AND timestamp = ?
            AND image_url LIKE ?
            LIMIT 1
        ");
        $checkStmt->execute([$timestamp, '%helioviewer.org%']);
        $existing = $checkStmt->fetch();
        
        if (!$existing) {
            // Store Helioviewer URL as metadata
            // Note: This is a URL to the viewer, not a direct image URL
            $metadata = json_encode([
                'helioviewer_url' => $helioviewerUrl,
                'event_id' => $event['id'],
                'event_type' => $event['event_type'],
                'intensity' => $event['intensity']
            ]);
            
            $insertStmt = $db->prepare("
                INSERT INTO solar_images (source, image_type, image_url, timestamp, metadata)
                VALUES ('helioviewer', 'aia_171', ?, ?, ?)
            ");
            $insertStmt->execute([$helioviewerUrl, $timestamp, $metadata]);
            $inserted++;
            logMessage("Inserted Helioviewer URL for event at $timestamp");
        }
        
        // Also try to fetch from SDO if available (for very recent events)
        // SDO provides latest images, but historical access requires JSOC API
        // For now, we'll rely on Helioviewer for historical images
    }
    
    logMessage("Solar images fetch complete: $inserted inserted, $updated updated");
    
} catch (Exception $e) {
    logMessage("Error fetching solar images by time: " . $e->getMessage(), 'ERROR');
    exit(1);
}


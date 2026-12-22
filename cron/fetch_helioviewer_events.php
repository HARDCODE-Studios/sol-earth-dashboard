<?php
/**
 * Fetch Solar Events from Helioviewer API
 * Real-time flare and CME events with image metadata
 */

require_once __DIR__ . '/../includes/functions.php';

try {
    $config = getConfig();
    $db = getDB();
    
    if (!$db) {
        logMessage("ERROR: Failed to get database connection", 'ERROR');
        exit(1);
    }
    
    logMessage("Starting Helioviewer events fetch");
    $inserted = 0;
    $updated = 0;
    
    // Fetch events - use date range from command line or default to last 30 days
    $startDate = null;
    $endDate = date('Y-m-d');
    
    // Check command line arguments
    if (php_sapi_name() === 'cli' && isset($argv)) {
        foreach ($argv as $arg) {
            if (strpos($arg, 'startDate=') === 0) {
                $startDate = substr($arg, 10);
            } elseif (strpos($arg, 'endDate=') === 0) {
                $endDate = substr($arg, 8);
            }
        }
    }
    
    // If no start date provided, use last 30 days or last saved date from database
    if (!$startDate) {
        try {
            $stmt = $db->query("SELECT MAX(COALESCE(peak_time, start_time)) as last_date FROM solar_events WHERE COALESCE(peak_time, start_time) IS NOT NULL");
            $result = $stmt->fetch(PDO::FETCH_ASSOC);
            $lastDate = $result['last_date'] ?? null;
            
            if ($lastDate) {
                $lastDateObj = new DateTime($lastDate);
                $lastDateObj->modify('-1 day');
                $calculatedStart = $lastDateObj->format('Y-m-d');
                $minStartDate = '2025-11-25';
                $startDate = $calculatedStart < $minStartDate ? $minStartDate : $calculatedStart;
            } else {
                $minStartDate = '2025-11-25';
                $calculatedStart = date('Y-m-d', strtotime('-30 days'));
                $startDate = $calculatedStart < $minStartDate ? $minStartDate : $calculatedStart;
            }
        } catch (Exception $e) {
            $minStartDate = '2025-11-25';
            $calculatedStart = date('Y-m-d', strtotime('-30 days'));
            $startDate = $calculatedStart < $minStartDate ? $minStartDate : $calculatedStart;
        }
    }
    
    $eventsUrl = sprintf(
        'https://api.helioviewer.org/v2/getEvents/?startDate=%s&endDate=%s',
        urlencode($startDate),
        urlencode($endDate)
    );
    
    logMessage("Fetching Helioviewer events from: $eventsUrl");
    $response = httpRequest($eventsUrl);
    
    if ($response) {
        $data = parseJSON($response);
        if ($data && isset($data['events']) && is_array($data['events'])) {
            foreach ($data['events'] as $event) {
                if (!isset($event['startTime']) && !isset($event['peakTime'])) {
                    continue;
                }
                
                $startTime = isset($event['startTime']) ? toMySQLDateTime($event['startTime']) : null;
                $peakTime = isset($event['peakTime']) ? toMySQLDateTime($event['peakTime']) : null;
                $endTime = isset($event['endTime']) ? toMySQLDateTime($event['endTime']) : null;
                
                if (!$startTime && !$peakTime) {
                    continue;
                }
                
                // Determine event type
                $eventType = 'solar_flare'; // Default
                if (isset($event['eventType'])) {
                    $type = strtolower($event['eventType']);
                    if (strpos($type, 'cme') !== false) {
                        $eventType = 'cme';
                    } elseif (strpos($type, 'flare') !== false) {
                        $eventType = 'solar_flare';
                    }
                }
                
                $intensity = $event['intensity'] ?? $event['class'] ?? null;
                $location = isset($event['ar']) ? 'AR ' . $event['ar'] : 
                           (isset($event['activeRegion']) ? 'AR ' . $event['activeRegion'] : null);
                
                // Check if exists
                $keyTime = $peakTime ?? $startTime;
                $stmt = $db->prepare("
                    SELECT id FROM solar_events 
                    WHERE event_type = ? 
                    AND COALESCE(peak_time, start_time) = ?
                    LIMIT 1
                ");
                $stmt->execute([$eventType, $keyTime]);
                $existing = $stmt->fetch(PDO::FETCH_ASSOC);
                
                $description = [];
                if (isset($event['sourceId'])) $description[] = "Source ID: " . $event['sourceId'];
                if (isset($event['eventType'])) $description[] = "Type: " . $event['eventType'];
                $description = !empty($description) ? implode(' | ', $description) : json_encode($event);
                
                if ($existing) {
                    // Update existing
                    $stmt = $db->prepare("
                        UPDATE solar_events SET
                            start_time = ?,
                            peak_time = ?,
                            end_time = ?,
                            intensity = ?,
                            location = ?,
                            description = ?,
                            source = ?
                        WHERE id = ?
                    ");
                    $stmt->execute([$startTime, $peakTime, $endTime, $intensity, $location, $description, 'helioviewer', $existing['id']]);
                    $updated++;
                } else {
                    // Insert new
                    $stmt = $db->prepare("
                        INSERT INTO solar_events (event_type, start_time, peak_time, end_time, intensity, location, description, source)
                        VALUES (?, ?, ?, ?, ?, ?, ?, 'helioviewer')
                    ");
                    $stmt->execute([$eventType, $startTime, $peakTime, $endTime, $intensity, $location, $description]);
                    $inserted++;
                }
            }
            
            logMessage("Helioviewer events fetch complete: $inserted inserted, $updated updated");
        } else {
            logMessage("Helioviewer API returned no events or invalid format", 'WARNING');
        }
    } else {
        logMessage("Failed to fetch events from Helioviewer", 'WARNING');
    }
    
} catch (Exception $e) {
    logMessage("Error fetching Helioviewer events: " . $e->getMessage(), 'ERROR');
    exit(1);
}

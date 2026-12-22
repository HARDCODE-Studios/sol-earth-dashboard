<?php
/**
 * Auto-Link Predictions to Earthquakes API
 * Automatically links earthquakes to all past predictions that don't have links yet
 */

require_once __DIR__ . '/../includes/functions.php';

header('Content-Type: application/json');

try {
    $pdo = getDB();
    
    $now = new DateTime();
    $linkedCount = 0;
    $predictionsProcessed = 0;
    
    // Get all past predictions that haven't been linked yet (or all past predictions to refresh)
    $stmt = $pdo->prepare("
        SELECT DISTINCT p.id, p.predicted_latitude, p.predicted_longitude, p.predicted_impact_time
        FROM impact_predictions p
        WHERE p.predicted_impact_time < ?
        ORDER BY p.predicted_impact_time DESC
    ");
    $stmt->execute([$now->format('Y-m-d H:i:s')]);
    $predictions = $stmt->fetchAll();
    
    foreach ($predictions as $pred) {
        $predictionsProcessed++;
        $predictionId = (int)$pred['id'];
        $predLat = (float)$pred['predicted_latitude'];
        $predLon = (float)$pred['predicted_longitude'];
        $predTime = new DateTime($pred['predicted_impact_time']);
        
        // Calculate time window (±24 hours)
        $timeWindowStart = clone $predTime;
        $timeWindowStart->modify('-24 hours');
        $timeWindowEnd = clone $predTime;
        $timeWindowEnd->modify('+24 hours');
        
        // Get all earthquakes in the time window
        $eqStmt = $pdo->prepare("
            SELECT id, latitude, longitude, event_time
            FROM earthquakes
            WHERE event_time BETWEEN ? AND ?
            AND latitude IS NOT NULL
            AND longitude IS NOT NULL
        ");
        $eqStmt->execute([
            $timeWindowStart->format('Y-m-d H:i:s'),
            $timeWindowEnd->format('Y-m-d H:i:s')
        ]);
        $earthquakes = $eqStmt->fetchAll();
        
        foreach ($earthquakes as $eq) {
            $eqLat = (float)$eq['latitude'];
            $eqLon = (float)$eq['longitude'];
            $eqTime = new DateTime($eq['event_time']);
            
            // Calculate distance using Haversine formula
            $lat1 = deg2rad($predLat);
            $lat2 = deg2rad($eqLat);
            $lon1 = deg2rad($predLon);
            $lon2 = deg2rad($eqLon);
            
            $dLat = $lat2 - $lat1;
            $dLon = $lon2 - $lon1;
            
            $a = sin($dLat / 2) * sin($dLat / 2) +
                 cos($lat1) * cos($lat2) *
                 sin($dLon / 2) * sin($dLon / 2);
            $c = 2 * atan2(sqrt($a), sqrt(1 - $a));
            
            $distanceKm = 6371 * $c; // Earth radius in km
            
            // Calculate time difference in hours
            $diff = $predTime->diff($eqTime);
            $timeDiffHours = ($diff->days * 24) + $diff->h + ($diff->i / 60) + ($diff->s / 3600);
            if ($eqTime > $predTime) {
                $timeDiffHours = -$timeDiffHours;
            }
            
            // Link all earthquakes in the time window (within ±24 hours), regardless of distance
            // The is_within_range flag will be set based on both distance (<=500km) and time (<=24h)
            // This allows us to see all earthquakes near the predicted time, but only count those within range for accuracy
            if (abs($timeDiffHours) <= 24) {
                $isWithinRange = ($distanceKm <= 500 && abs($timeDiffHours) <= 24) ? 1 : 0;
                
                // Check if link already exists
                $checkStmt = $pdo->prepare("SELECT id FROM prediction_earthquakes WHERE prediction_id = ? AND earthquake_id = ?");
                $checkStmt->execute([$predictionId, (int)$eq['id']]);
                $existing = $checkStmt->fetch();
                
                if ($existing) {
                    // Update existing link
                    $updateStmt = $pdo->prepare("
                        UPDATE prediction_earthquakes SET
                            distance_km = ?,
                            time_diff_hours = ?,
                            is_within_range = ?
                        WHERE id = ?
                    ");
                    $updateStmt->execute([$distanceKm, $timeDiffHours, $isWithinRange, $existing['id']]);
                } else {
                    // Insert new link
                    $insertStmt = $pdo->prepare("
                        INSERT INTO prediction_earthquakes (prediction_id, earthquake_id, distance_km, time_diff_hours, is_within_range)
                        VALUES (?, ?, ?, ?, ?)
                    ");
                    $insertStmt->execute([$predictionId, (int)$eq['id'], $distanceKm, $timeDiffHours, $isWithinRange]);
                    $linkedCount++;
                }
            }
        }
    }
    
    echo json_encode([
        'success' => true,
        'predictions_processed' => $predictionsProcessed,
        'links_created' => $linkedCount,
        'message' => "Processed $predictionsProcessed predictions and created/updated $linkedCount earthquake links"
    ]);
    
} catch (Exception $e) {
    http_response_code(400);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage()
    ]);
}


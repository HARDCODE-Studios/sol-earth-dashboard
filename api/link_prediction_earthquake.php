<?php
/**
 * Link Prediction to Earthquake API
 * Links an earthquake to a prediction for accuracy tracking
 */

require_once __DIR__ . '/../includes/functions.php';

header('Content-Type: application/json');

try {
    $pdo = getDB();
    
    $input = json_decode(file_get_contents('php://input'), true);
    
    if (!isset($input['prediction_id']) || !isset($input['earthquake_id'])) {
        throw new Exception('Missing required fields: prediction_id, earthquake_id');
    }
    
    $predictionId = (int)$input['prediction_id'];
    $earthquakeId = (int)$input['earthquake_id'];
    $distanceKm = isset($input['distance_km']) ? (float)$input['distance_km'] : null;
    $timeDiffHours = isset($input['time_diff_hours']) ? (float)$input['time_diff_hours'] : null;
    
    // Calculate distance if not provided
    if ($distanceKm === null || $timeDiffHours === null) {
        // Get prediction and earthquake data
        $predStmt = $pdo->prepare("SELECT predicted_latitude, predicted_longitude, predicted_impact_time FROM impact_predictions WHERE id = ?");
        $predStmt->execute([$predictionId]);
        $prediction = $predStmt->fetch();
        
        $eqStmt = $pdo->prepare("SELECT latitude, longitude, event_time FROM earthquakes WHERE id = ?");
        $eqStmt->execute([$earthquakeId]);
        $earthquake = $eqStmt->fetch();
        
        if (!$prediction || !$earthquake) {
            throw new Exception('Prediction or earthquake not found');
        }
        
        // Calculate distance using Haversine formula
        if ($distanceKm === null) {
            $lat1 = deg2rad($prediction['predicted_latitude']);
            $lat2 = deg2rad($earthquake['latitude']);
            $lon1 = deg2rad($prediction['predicted_longitude']);
            $lon2 = deg2rad($earthquake['longitude']);
            
            $dLat = $lat2 - $lat1;
            $dLon = $lon2 - $lon1;
            
            $a = sin($dLat / 2) * sin($dLat / 2) +
                 cos($lat1) * cos($lat2) *
                 sin($dLon / 2) * sin($dLon / 2);
            $c = 2 * atan2(sqrt($a), sqrt(1 - $a));
            
            $distanceKm = 6371 * $c; // Earth radius in km
        }
        
        // Calculate time difference
        if ($timeDiffHours === null) {
            $predTime = new DateTime($prediction['predicted_impact_time']);
            $eqTime = new DateTime($earthquake['event_time']);
            $diff = $predTime->diff($eqTime);
            $timeDiffHours = ($diff->days * 24) + $diff->h + ($diff->i / 60) + ($diff->s / 3600);
            if ($eqTime > $predTime) {
                $timeDiffHours = -$timeDiffHours;
            }
        }
    }
    
    // Determine if within range (within 500km and 24 hours)
    $isWithinRange = ($distanceKm <= 500 && abs($timeDiffHours) <= 24) ? 1 : 0;
    
    // Check if link already exists
    $checkStmt = $pdo->prepare("SELECT id FROM prediction_earthquakes WHERE prediction_id = ? AND earthquake_id = ?");
    $checkStmt->execute([$predictionId, $earthquakeId]);
    $existing = $checkStmt->fetch();
    
    if ($existing) {
        // Update existing link
        $stmt = $pdo->prepare("
            UPDATE prediction_earthquakes SET
                distance_km = ?,
                time_diff_hours = ?,
                is_within_range = ?
            WHERE id = ?
        ");
        $stmt->execute([$distanceKm, $timeDiffHours, $isWithinRange, $existing['id']]);
    } else {
        // Insert new link
        $stmt = $pdo->prepare("
            INSERT INTO prediction_earthquakes (prediction_id, earthquake_id, distance_km, time_diff_hours, is_within_range)
            VALUES (?, ?, ?, ?, ?)
        ");
        $stmt->execute([$predictionId, $earthquakeId, $distanceKm, $timeDiffHours, $isWithinRange]);
    }
    
    echo json_encode([
        'success' => true,
        'distance_km' => $distanceKm,
        'time_diff_hours' => $timeDiffHours,
        'is_within_range' => $isWithinRange
    ]);
    
} catch (Exception $e) {
    http_response_code(400);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage()
    ]);
}


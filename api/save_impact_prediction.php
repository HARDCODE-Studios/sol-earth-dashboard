<?php
/**
 * Save Impact Prediction API
 * Saves a new impact prediction to the database
 */

require_once __DIR__ . '/../includes/functions.php';

header('Content-Type: application/json');

try {
    $pdo = getDB();
    
    // Get JSON input
    $rawInput = file_get_contents('php://input');
    $input = json_decode($rawInput, true);
    
    if (!$input) {
        $error = json_last_error_msg();
        throw new Exception('Invalid JSON input: ' . $error . ' | Raw: ' . substr($rawInput, 0, 200));
    }
    
    // Validate required fields
    $required = ['predicted_impact_time', 'predicted_latitude', 'predicted_longitude'];
    foreach ($required as $field) {
        if (!isset($input[$field])) {
            throw new Exception("Missing required field: $field");
        }
    }
    
    // Check if a prediction already exists for this time (within 1 hour window)
    // Convert ISO 8601 format to MySQL datetime format
    try {
        $predictedTime = new DateTime($input['predicted_impact_time']);
    } catch (Exception $e) {
        throw new Exception('Invalid predicted_impact_time format: ' . $input['predicted_impact_time'] . ' - ' . $e->getMessage());
    }
    $predictedTimeFormatted = $predictedTime->format('Y-m-d H:i:s');
    
    // Also convert flare_peak_time if present
    $flarePeakTimeFormatted = null;
    if (!empty($input['flare_peak_time'])) {
        try {
            $flarePeakTime = new DateTime($input['flare_peak_time']);
            $flarePeakTimeFormatted = $flarePeakTime->format('Y-m-d H:i:s');
        } catch (Exception $e) {
            // If flare_peak_time is invalid, just leave it as null
        }
    }
    
    $timeStart = clone $predictedTime;
    $timeStart->modify('-1 hour');
    $timeEnd = clone $predictedTime;
    $timeEnd->modify('+1 hour');
    
    $checkStmt = $pdo->prepare("
        SELECT id FROM impact_predictions 
        WHERE predicted_impact_time BETWEEN ? AND ?
        ORDER BY created_at DESC
        LIMIT 1
    ");
    $checkStmt->execute([$timeStart->format('Y-m-d H:i:s'), $timeEnd->format('Y-m-d H:i:s')]);
    $existing = $checkStmt->fetch();
    
    if ($existing) {
        // Update existing prediction
        $stmt = $pdo->prepare("
            UPDATE impact_predictions SET
                predicted_impact_time = ?,
                predicted_latitude = ?,
                predicted_longitude = ?,
                location_name = ?,
                predicted_magnitude = ?,
                probability = ?,
                flare_id = ?,
                flare_intensity = ?,
                flare_class = ?,
                flare_peak_time = ?,
                flare_location = ?,
                cme_speed_km_s = ?,
                travel_time_hours = ?,
                base_probability = ?,
                intensity_bonus = ?,
                prediction_type = ?,
                calculation_data = ?,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
        ");
        
        $stmt->execute([
            $predictedTimeFormatted,
            $input['predicted_latitude'],
            $input['predicted_longitude'],
            $input['location_name'] ?? null,
            $input['predicted_magnitude'] ?? null,
            $input['probability'] ?? null,
            $input['flare_id'] ?? null,
            $input['flare_intensity'] ?? null,
            $input['flare_class'] ?? null,
            $flarePeakTimeFormatted,
            $input['flare_location'] ?? null,
            $input['cme_speed_km_s'] ?? null,
            $input['travel_time_hours'] ?? null,
            $input['base_probability'] ?? null,
            $input['intensity_bonus'] ?? null,
            $input['prediction_type'] ?? 'flare_based',
            isset($input['calculation_data']) ? json_encode($input['calculation_data']) : null,
            $existing['id']
        ]);
        
        $predictionId = $existing['id'];
    } else {
        // Insert new prediction
        $stmt = $pdo->prepare("
            INSERT INTO impact_predictions (
                predicted_impact_time, predicted_latitude, predicted_longitude,
                location_name, predicted_magnitude, probability,
                flare_id, flare_intensity, flare_class, flare_peak_time, flare_location,
                cme_speed_km_s, travel_time_hours, base_probability, intensity_bonus,
                prediction_type, calculation_data
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ");
        
        $stmt->execute([
            $predictedTimeFormatted,
            $input['predicted_latitude'],
            $input['predicted_longitude'],
            $input['location_name'] ?? null,
            $input['predicted_magnitude'] ?? null,
            $input['probability'] ?? null,
            $input['flare_id'] ?? null,
            $input['flare_intensity'] ?? null,
            $input['flare_class'] ?? null,
            $flarePeakTimeFormatted,
            $input['flare_location'] ?? null,
            $input['cme_speed_km_s'] ?? null,
            $input['travel_time_hours'] ?? null,
            $input['base_probability'] ?? null,
            $input['intensity_bonus'] ?? null,
            $input['prediction_type'] ?? 'flare_based',
            isset($input['calculation_data']) ? json_encode($input['calculation_data']) : null
        ]);
        
        $predictionId = $pdo->lastInsertId();
    }
    
    $response = [
        'success' => true,
        'prediction_id' => $predictionId,
        'message' => $existing ? 'Prediction updated' : 'Prediction saved',
        'was_update' => $existing ? true : false
    ];
    echo json_encode($response);
    
} catch (Exception $e) {
    http_response_code(400);
    $errorResponse = [
        'success' => false,
        'error' => $e->getMessage(),
        'trace' => $e->getTraceAsString()
    ];
    error_log('Save prediction error: ' . $e->getMessage());
    echo json_encode($errorResponse);
}


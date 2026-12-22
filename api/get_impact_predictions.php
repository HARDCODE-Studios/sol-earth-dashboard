<?php
/**
 * Get Impact Predictions API
 * Retrieves saved impact predictions
 */

require_once __DIR__ . '/../includes/functions.php';

header('Content-Type: application/json');

try {
    $pdo = getDB();
    
    $limit = isset($_GET['limit']) ? (int)$_GET['limit'] : 10;
    $predictionId = isset($_GET['id']) ? (int)$_GET['id'] : null;
    $includePast = isset($_GET['include_past']) && $_GET['include_past'] === '1';
    
    if ($predictionId) {
        // Get single prediction with earthquakes
        $stmt = $pdo->prepare("
            SELECT 
                p.*,
                GROUP_CONCAT(
                    DISTINCT CONCAT(
                        pe.earthquake_id, ':', pe.distance_km, ':', pe.time_diff_hours, ':', pe.is_within_range
                    ) SEPARATOR '|'
                ) as earthquake_relations
            FROM impact_predictions p
            LEFT JOIN prediction_earthquakes pe ON p.id = pe.prediction_id
            WHERE p.id = ?
            GROUP BY p.id
        ");
        $stmt->execute([$predictionId]);
        $prediction = $stmt->fetch();
        
        if (!$prediction) {
            throw new Exception('Prediction not found');
        }
        
        // Parse earthquake relations
        $earthquakeIds = [];
        if ($prediction['earthquake_relations']) {
            foreach (explode('|', $prediction['earthquake_relations']) as $rel) {
                $parts = explode(':', $rel);
                if (isset($parts[0])) {
                    $earthquakeIds[] = (int)$parts[0];
                }
            }
        }
        
        // Get earthquakes
        $earthquakes = [];
        if (!empty($earthquakeIds)) {
            $placeholders = str_repeat('?,', count($earthquakeIds) - 1) . '?';
            $eqStmt = $pdo->prepare("
                SELECT e.*, pe.distance_km, pe.time_diff_hours, pe.is_within_range
                FROM earthquakes e
                INNER JOIN prediction_earthquakes pe ON e.id = pe.earthquake_id
                WHERE e.id IN ($placeholders) AND pe.prediction_id = ?
                ORDER BY e.event_time DESC
            ");
            $eqStmt->execute(array_merge($earthquakeIds, [$predictionId]));
            $earthquakes = $eqStmt->fetchAll();
        }
        
        // Parse JSON fields
        if ($prediction['calculation_data']) {
            $prediction['calculation_data'] = json_decode($prediction['calculation_data'], true);
        }
        
        echo json_encode([
            'success' => true,
            'data' => $prediction,
            'earthquakes' => $earthquakes
        ]);
    } else {
        // Get list of predictions
        $now = new DateTime();
        
        // Order by DESC to get most recent first
        if ($includePast) {
            $stmt = $pdo->prepare("
                SELECT 
                    p.id,
                    p.predicted_impact_time,
                    p.predicted_latitude,
                    p.predicted_longitude,
                    p.location_name,
                    p.predicted_magnitude,
                    p.probability,
                    p.flare_intensity,
                    p.flare_class,
                    p.prediction_type,
                    p.created_at,
                    COUNT(DISTINCT pe.earthquake_id) as earthquake_count,
                    COUNT(DISTINCT CASE WHEN pe.is_within_range = 1 THEN pe.earthquake_id END) as earthquake_count_within_range,
                    MIN(CASE WHEN pe.is_within_range = 1 THEN pe.distance_km END) as closest_distance,
                    MIN(CASE WHEN pe.is_within_range = 1 THEN ABS(pe.time_diff_hours) END) as closest_time_diff
                FROM impact_predictions p
                LEFT JOIN prediction_earthquakes pe ON p.id = pe.prediction_id
                GROUP BY p.id, p.predicted_impact_time, p.predicted_latitude, p.predicted_longitude, 
                         p.location_name, p.predicted_magnitude, p.probability, p.flare_intensity, 
                         p.flare_class, p.prediction_type, p.created_at
                ORDER BY p.predicted_impact_time DESC
                LIMIT ?
            ");
            $stmt->execute([$limit]);
        } else {
            $stmt = $pdo->prepare("
                SELECT 
                    p.id,
                    p.predicted_impact_time,
                    p.predicted_latitude,
                    p.predicted_longitude,
                    p.location_name,
                    p.predicted_magnitude,
                    p.probability,
                    p.flare_intensity,
                    p.flare_class,
                    p.prediction_type,
                    p.created_at,
                    COUNT(DISTINCT pe.earthquake_id) as earthquake_count,
                    COUNT(DISTINCT CASE WHEN pe.is_within_range = 1 THEN pe.earthquake_id END) as earthquake_count_within_range,
                    MIN(CASE WHEN pe.is_within_range = 1 THEN pe.distance_km END) as closest_distance,
                    MIN(CASE WHEN pe.is_within_range = 1 THEN ABS(pe.time_diff_hours) END) as closest_time_diff
                FROM impact_predictions p
                LEFT JOIN prediction_earthquakes pe ON p.id = pe.prediction_id
                WHERE p.predicted_impact_time >= ?
                GROUP BY p.id, p.predicted_impact_time, p.predicted_latitude, p.predicted_longitude, 
                         p.location_name, p.predicted_magnitude, p.probability, p.flare_intensity, 
                         p.flare_class, p.prediction_type, p.created_at
                ORDER BY p.predicted_impact_time DESC
                LIMIT ?
            ");
            $stmt->execute([$now->format('Y-m-d H:i:s'), $limit]);
        }
        $predictions = $stmt->fetchAll();
        
        // Calculate accuracy scores for past predictions
        foreach ($predictions as &$pred) {
            $pred['earthquake_count'] = (int)($pred['earthquake_count'] ?? 0);
            $pred['earthquake_count_within_range'] = (int)($pred['earthquake_count_within_range'] ?? 0);
            $pred['accuracy_score'] = 0;
            
            // Only calculate accuracy for past predictions
            $predDate = new DateTime($pred['predicted_impact_time']);
            if ($predDate < $now && $pred['closest_distance'] !== null && $pred['closest_time_diff'] !== null) {
                $distanceKm = (float)$pred['closest_distance'];
                $timeDiffHours = (float)$pred['closest_time_diff'];
                
                // Calculate accuracy score (0-100)
                // Distance score: 0-50 points (500km = 0, 0km = 50)
                // Time score: 0-50 points (24h = 0, 0h = 50)
                $distanceScore = max(0, 50 * (1 - $distanceKm / 500));
                $timeScore = max(0, 50 * (1 - $timeDiffHours / 24));
                $pred['accuracy_score'] = (int)round($distanceScore + $timeScore);
            }
        }
        unset($pred);
        
        echo json_encode([
            'success' => true,
            'data' => $predictions
        ]);
    }
    
} catch (Exception $e) {
    http_response_code(400);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage()
    ]);
}


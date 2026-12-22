<?php
/**
 * API endpoint to fetch meteor shower data
 * Returns upcoming meteor showers from database
 */

require_once __DIR__ . '/../includes/functions.php';

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');

try {
    $db = getDB();
    
    // Get current year and date
    $currentYear = date('Y');
    $currentDate = date('Y-m-d');
    
    // Fetch meteor showers for current year and next year
    $stmt = $db->prepare("
        SELECT 
            id, name, code, peak_date, start_date, end_date,
            zhr, velocity, parent_body, constellation, radiant,
            best_viewing, description, viewing_tips, year
        FROM meteor_showers
        WHERE year IN (?, ?)
        AND end_date >= ?
        ORDER BY peak_date ASC
    ");
    
    $stmt->execute([$currentYear, $currentYear + 1, $currentDate]);
    $showers = $stmt->fetchAll();
    
    // Parse viewing tips from JSON and format data
    foreach ($showers as &$shower) {
        if (!empty($shower['viewing_tips'])) {
            $decoded = json_decode($shower['viewing_tips'], true);
            $shower['viewingTips'] = is_array($decoded) ? $decoded : [];
        } else {
            $shower['viewingTips'] = [];
        }
        // Convert dates to proper format
        $shower['peakDate'] = $shower['peak_date'];
        $shower['startDate'] = $shower['start_date'];
        $shower['endDate'] = $shower['end_date'];
        // Ensure all required fields are present
        $shower['bestViewing'] = $shower['best_viewing'] ?? '';
        $shower['parentBody'] = $shower['parent_body'] ?? '';
    }
    unset($shower); // Break reference
    
    echo json_encode([
        'success' => true,
        'data' => $showers,
        'count' => count($showers)
    ]);
    
} catch (Exception $e) {
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage(),
        'data' => []
    ]);
}


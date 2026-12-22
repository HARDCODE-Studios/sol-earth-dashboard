<?php
/**
 * Cleanup Old SWPC Images
 * Removes images older than 7 days based on image_timestamp
 * This helps keep the database clean and prevents old images from being shown
 */

require_once __DIR__ . '/../includes/functions.php';

logMessage('Starting cleanup of old SWPC images');

$db = getDB();

// Delete images older than 7 days based on image_timestamp
// If image_timestamp is NULL, use last_modified
$sevenDaysAgo = date('Y-m-d H:i:s', strtotime('-7 days'));

try {
    // First, count how many will be deleted
    $countSql = "
        SELECT COUNT(*) as count
        FROM swpc_images
        WHERE directory LIKE 'animations/%'
        AND (
            (image_timestamp IS NOT NULL AND image_timestamp < ?)
            OR 
            (image_timestamp IS NULL AND last_modified < ?)
        )
    ";
    
    $countStmt = $db->prepare($countSql);
    $countStmt->execute([$sevenDaysAgo, $sevenDaysAgo]);
    $count = $countStmt->fetch(PDO::FETCH_ASSOC)['count'];
    
    logMessage("Found $count old images to delete");
    
    if ($count > 0) {
        // Delete old images
        $deleteSql = "
            DELETE FROM swpc_images
            WHERE directory LIKE 'animations/%'
            AND (
                (image_timestamp IS NOT NULL AND image_timestamp < ?)
                OR 
                (image_timestamp IS NULL AND last_modified < ?)
            )
        ";
        
        $deleteStmt = $db->prepare($deleteSql);
        $deleteStmt->execute([$sevenDaysAgo, $sevenDaysAgo]);
        $deleted = $deleteStmt->rowCount();
        
        logMessage("Deleted $deleted old images from database");
    } else {
        logMessage("No old images to delete");
    }
    
} catch (Exception $e) {
    logMessage("Error during cleanup: " . $e->getMessage(), 'ERROR');
}

logMessage('Cleanup of old SWPC images complete');


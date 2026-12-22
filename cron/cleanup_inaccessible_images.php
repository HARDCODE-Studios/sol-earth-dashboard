<?php
/**
 * Cleanup Inaccessible SWPC Images
 * Checks all remote image URLs and removes images that are no longer accessible
 * 
 * Usage: php cron/cleanup_inaccessible_images.php
 */

require_once __DIR__ . '/../includes/functions.php';

logMessage('Starting cleanup of inaccessible SWPC images');

$db = getDB();

try {
    // Check for limit parameter (for batch processing)
    $limit = isset($argv[1]) ? (int)$argv[1] : 100; // Default 100 at a time
    $offset = isset($argv[2]) ? (int)$argv[2] : 0;
    
    // Get images with remote URLs (not locally cached) - in batches
    $sql = "
        SELECT id, image_url, local_path, file_name, category
        FROM swpc_images
        WHERE image_url IS NOT NULL
        AND (local_path IS NULL OR local_path = '')
        ORDER BY last_modified DESC
        LIMIT ? OFFSET ?
    ";
    
    $stmt = $db->prepare($sql);
    $stmt->execute([$limit, $offset]);
    $images = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    $total = count($images);
    $checked = 0;
    $removed = 0;
    $errors = 0;
    
    if ($total === 0) {
        echo "No more images to check.\n";
        exit(0);
    }
    
    echo "Checking {$total} images (batch: limit={$limit}, offset={$offset})...\n";
    logMessage("Found {$total} remote images to check (batch: limit={$limit}, offset={$offset})");
    
    foreach ($images as $image) {
        $checked++;
        $imageUrl = $image['image_url'];
        
        // Show progress every 10 images
        if ($checked % 10 === 0) {
            echo "Progress: {$checked}/{$total} checked, {$removed} removed, {$errors} errors\n";
        }
        
        // Check if URL is accessible (HEAD request with 2 second timeout)
        if (!isUrlAccessible($imageUrl, 2)) {
            // URL is not accessible - remove from database
            try {
                $deleteStmt = $db->prepare("DELETE FROM swpc_images WHERE id = ?");
                $deleteStmt->execute([$image['id']]);
                $removed++;
                echo "  Removed: {$image['file_name']} (ID: {$image['id']})\n";
                logMessage("Removed inaccessible image: {$image['file_name']} (ID: {$image['id']}, URL: {$imageUrl})");
            } catch (Exception $e) {
                $errors++;
                logMessage("Error removing image ID {$image['id']}: " . $e->getMessage(), 'ERROR');
            }
        }
        
        // Small delay to avoid overwhelming the server
        usleep(50000); // 0.05 second delay (faster than before)
    }
    
    logMessage("Batch complete: {$checked} checked, {$removed} removed, {$errors} errors");
    echo "\nBatch complete:\n";
    echo "  Total checked: {$checked}\n";
    echo "  Removed: {$removed}\n";
    echo "  Errors: {$errors}\n";
    echo "\n";
    echo "To continue with next batch, run:\n";
    echo "  php cron/cleanup_inaccessible_images.php {$limit} " . ($offset + $limit) . "\n";
    
} catch (Exception $e) {
    logMessage("Cleanup failed: " . $e->getMessage(), 'ERROR');
    echo "Error: " . $e->getMessage() . "\n";
    exit(1);
}

/**
 * Check if a URL is accessible (HEAD request with timeout)
 */
function isUrlAccessible($url, $timeout = 3) {
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => $timeout,
        CURLOPT_CONNECTTIMEOUT => $timeout,
        CURLOPT_NOBODY => true, // HEAD request only
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_SSL_VERIFYHOST => false,
        CURLOPT_USERAGENT => 'Solar Damage Report Cleanup Bot/1.0'
    ]);
    
    curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $error = curl_error($ch);
    curl_close($ch);
    
    // Consider 200-399 as accessible
    return !$error && $httpCode >= 200 && $httpCode < 400;
}


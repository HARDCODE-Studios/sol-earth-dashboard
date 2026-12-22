<?php
/**
 * Cleanup Old Cached Images
 * Removes cached images older than 72 hours from both database and filesystem
 * This helps keep the database and disk clean
 */

require_once __DIR__ . '/../includes/functions.php';

logMessage('Starting cleanup of old cached images (72 hours)');

$db = getDB();
$projectRoot = realpath(__DIR__ . '/..');

// 72 hours ago
$cutoffTime = date('Y-m-d H:i:s', strtotime('-72 hours'));
$cutoffTimestamp = strtotime('-72 hours');

try {
    // Get all cached images older than 72 hours
    $sql = "
        SELECT id, local_path, timestamp, source, image_type
        FROM solar_images
        WHERE timestamp < ?
        AND local_path IS NOT NULL
        AND local_path != ''
    ";
    
    $stmt = $db->prepare($sql);
    $stmt->execute([$cutoffTime]);
    $oldImages = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    $deletedCount = 0;
    $fileDeletedCount = 0;
    $fileErrorCount = 0;
    
    logMessage("Found " . count($oldImages) . " cached images older than 72 hours");
    
    foreach ($oldImages as $image) {
        $localPath = $image['local_path'];
        
        // Delete file from filesystem
        if ($localPath) {
            $fullPath = $projectRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, ltrim($localPath, '/'));
            
            if (file_exists($fullPath)) {
                if (@unlink($fullPath)) {
                    $fileDeletedCount++;
                    logMessage("Deleted file: $fullPath", 'INFO');
                } else {
                    $fileErrorCount++;
                    logMessage("Failed to delete file: $fullPath", 'WARNING');
                }
            }
        }
        
        // Delete from database
        $deleteStmt = $db->prepare("DELETE FROM solar_images WHERE id = ?");
        $deleteStmt->execute([$image['id']]);
        $deletedCount++;
    }
    
    // Also clean up cache directories (solar_image_cache.php structure)
    $cacheDirs = [
        $projectRoot . DIRECTORY_SEPARATOR . 'cache' . DIRECTORY_SEPARATOR . 'solar_images',
        $projectRoot . DIRECTORY_SEPARATOR . 'assets' . DIRECTORY_SEPARATOR . 'images' . DIRECTORY_SEPARATOR . 'solar',
    ];
    
    foreach ($cacheDirs as $cacheDir) {
        if (is_dir($cacheDir)) {
            cleanupCacheDirectory($cacheDir, $cutoffTimestamp, $projectRoot);
        }
    }
    
    logMessage("Cleanup complete: Deleted $deletedCount database records, $fileDeletedCount files, $fileErrorCount file errors");
    
} catch (Exception $e) {
    logMessage("Error during cleanup: " . $e->getMessage(), 'ERROR');
}

/**
 * Recursively clean up cache directory
 */
function cleanupCacheDirectory($dir, $cutoffTimestamp, $projectRoot) {
    $files = glob($dir . DIRECTORY_SEPARATOR . '*');
    $deleted = 0;
    
    foreach ($files as $file) {
        if (is_file($file)) {
            if (filemtime($file) < $cutoffTimestamp) {
                if (@unlink($file)) {
                    $deleted++;
                }
            }
        } elseif (is_dir($file)) {
            $deleted += cleanupCacheDirectory($file, $cutoffTimestamp, $projectRoot);
            
            // Remove empty directories
            if (count(glob($file . DIRECTORY_SEPARATOR . '*')) === 0) {
                @rmdir($file);
            }
        }
    }
    
    return $deleted;
}

logMessage('Cleanup of old cached images complete');


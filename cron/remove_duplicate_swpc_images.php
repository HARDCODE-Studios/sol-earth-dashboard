<?php
/**
 * Remove Duplicate SWPC Images
 * Removes duplicate entries from swpc_images table based on URL and filename
 * Keeps the most recent entry for each duplicate
 */

require_once __DIR__ . '/../includes/functions.php';

logMessage('Starting removal of duplicate SWPC images');

$db = getDB();

try {
    // Find duplicates by image_url
    $duplicateUrlsSql = "
        SELECT image_url, COUNT(*) as count
        FROM swpc_images
        WHERE directory LIKE 'animations/%'
        AND image_url IS NOT NULL
        AND image_url != ''
        GROUP BY image_url
        HAVING count > 1
    ";
    
    $duplicateUrls = $db->query($duplicateUrlsSql)->fetchAll(PDO::FETCH_ASSOC);
    
    logMessage("Found " . count($duplicateUrls) . " URLs with duplicates");
    
    $deletedByUrl = 0;
    foreach ($duplicateUrls as $dup) {
        $url = $dup['image_url'];
        
        // Get all entries with this URL, ordered by most recent first
        $entriesSql = "
            SELECT id, image_timestamp, last_modified
            FROM swpc_images
            WHERE image_url = ?
            ORDER BY COALESCE(image_timestamp, last_modified) DESC, id DESC
        ";
        
        $entriesStmt = $db->prepare($entriesSql);
        $entriesStmt->execute([$url]);
        $entries = $entriesStmt->fetchAll(PDO::FETCH_ASSOC);
        
        // Keep the first (most recent), delete the rest
        if (count($entries) > 1) {
            $keepId = $entries[0]['id'];
            $deleteIds = array_column(array_slice($entries, 1), 'id');
            
            $placeholders = implode(',', array_fill(0, count($deleteIds), '?'));
            $deleteSql = "DELETE FROM swpc_images WHERE id IN ($placeholders)";
            $deleteStmt = $db->prepare($deleteSql);
            $deleteStmt->execute($deleteIds);
            
            $deletedByUrl += $deleteStmt->rowCount();
        }
    }
    
    logMessage("Deleted $deletedByUrl duplicate entries by URL");
    
    // Find duplicates by filename within the same directory
    $duplicateFilenamesSql = "
        SELECT directory, file_name, COUNT(*) as count
        FROM swpc_images
        WHERE directory LIKE 'animations/%'
        AND file_name IS NOT NULL
        AND file_name != ''
        GROUP BY directory, file_name
        HAVING count > 1
    ";
    
    $duplicateFilenames = $db->query($duplicateFilenamesSql)->fetchAll(PDO::FETCH_ASSOC);
    
    logMessage("Found " . count($duplicateFilenames) . " filename/directory combinations with duplicates");
    
    $deletedByFilename = 0;
    foreach ($duplicateFilenames as $dup) {
        $directory = $dup['directory'];
        $fileName = $dup['file_name'];
        
        // Get all entries with this filename in this directory, ordered by most recent first
        $entriesSql = "
            SELECT id, image_timestamp, last_modified
            FROM swpc_images
            WHERE directory = ? AND file_name = ?
            ORDER BY COALESCE(image_timestamp, last_modified) DESC, id DESC
        ";
        
        $entriesStmt = $db->prepare($entriesSql);
        $entriesStmt->execute([$directory, $fileName]);
        $entries = $entriesStmt->fetchAll(PDO::FETCH_ASSOC);
        
        // Keep the first (most recent), delete the rest
        if (count($entries) > 1) {
            $keepId = $entries[0]['id'];
            $deleteIds = array_column(array_slice($entries, 1), 'id');
            
            $placeholders = implode(',', array_fill(0, count($deleteIds), '?'));
            $deleteSql = "DELETE FROM swpc_images WHERE id IN ($placeholders)";
            $deleteStmt = $db->prepare($deleteSql);
            $deleteStmt->execute($deleteIds);
            
            $deletedByFilename += $deleteStmt->rowCount();
        }
    }
    
    logMessage("Deleted $deletedByFilename duplicate entries by filename");
    logMessage("Total duplicates removed: " . ($deletedByUrl + $deletedByFilename));
    
} catch (Exception $e) {
    logMessage("Error removing duplicates: " . $e->getMessage(), 'ERROR');
}

logMessage('Removal of duplicate SWPC images complete');


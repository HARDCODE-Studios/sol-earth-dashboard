<?php
/**
 * Validate SWPC Images
 * Checks if stored image URLs actually exist and removes invalid ones
 */

require_once __DIR__ . '/../includes/functions.php';

logMessage('Starting validation of SWPC images');

$db = getDB();

try {
    // Get all images from animations directories
    $sql = "
        SELECT id, image_url, file_name, directory
        FROM swpc_images
        WHERE directory LIKE 'animations/%'
        AND image_url IS NOT NULL
        AND image_url != ''
        ORDER BY directory, file_name
    ";
    
    $images = $db->query($sql)->fetchAll(PDO::FETCH_ASSOC);
    $total = count($images);
    
    logMessage("Validating $total images...");
    
    $valid = 0;
    $invalid = 0;
    $deleted = 0;
    
    foreach ($images as $image) {
        $imageUrl = $image['image_url'];
        
        // Quick HEAD request to check if image exists
        $ch = curl_init($imageUrl);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HEADER => true,
            CURLOPT_NOBODY => true,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_FOLLOWLOCATION => true,
            CURLOPT_USERAGENT => 'Solar Damage Report Bot/1.0',
            CURLOPT_SSL_VERIFYPEER => true,
        ]);
        
        curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $error = curl_error($ch);
        curl_close($ch);
        
        if ($error || $httpCode !== 200) {
            $invalid++;
            logMessage("  Invalid (HTTP $httpCode): {$image['file_name']} in {$image['directory']}");
            
            // Delete invalid image
            $deleteStmt = $db->prepare("DELETE FROM swpc_images WHERE id = ?");
            $deleteStmt->execute([$image['id']]);
            $deleted++;
        } else {
            $valid++;
        }
        
        // Small delay to avoid overwhelming server
        if (($valid + $invalid) % 10 === 0) {
            usleep(100000); // 0.1 second every 10 images
        }
    }
    
    logMessage("Validation complete: $valid valid, $invalid invalid, $deleted deleted");
    
} catch (Exception $e) {
    logMessage("Error during validation: " . $e->getMessage(), 'ERROR');
}

logMessage('Validation of SWPC images complete');


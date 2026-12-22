<?php
/**
 * Cache NOAA SWPC Images
 * Downloads images from NOAA URLs and saves them locally
 * Maintains directory structure in assets/cache/swpc_images/
 */

require_once __DIR__ . '/../includes/functions.php';

logMessage('Starting SWPC images cache update');

$db = getDB();
$projectRoot = realpath(__DIR__ . '/..');
$cacheBaseDir = $projectRoot . DIRECTORY_SEPARATOR . 'assets' . DIRECTORY_SEPARATOR . 'cache' . DIRECTORY_SEPARATOR . 'swpc_images';

// Create cache directory if it doesn't exist
if (!is_dir($cacheBaseDir)) {
    mkdir($cacheBaseDir, 0755, true);
    logMessage("Created cache directory: $cacheBaseDir");
}

/**
 * Download and cache an image
 */
function cacheImage($image, $cacheBaseDir, $projectRoot) {
    global $db;
    
    $imageUrl = $image['image_url'];
    $filePath = $image['file_path'];
    $lastModified = $image['last_modified'];
    $cachedAt = $image['cached_at'];
    
    // Check if already cached and up to date
    if ($cachedAt && $lastModified) {
        $cachedTime = strtotime($cachedAt);
        $modifiedTime = strtotime($lastModified);
        
        // If cached time is after modified time, skip
        if ($cachedTime >= $modifiedTime) {
            return ['success' => true, 'skipped' => true, 'reason' => 'Already cached and up to date'];
        }
    }
    
    // Build local file path maintaining directory structure
    $localPath = $cacheBaseDir . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $filePath);
    $localDir = dirname($localPath);
    
    // Create directory if needed
    if (!is_dir($localDir)) {
        mkdir($localDir, 0755, true);
    }
    
    // Check if file exists and is up to date
    if (file_exists($localPath) && $lastModified) {
        $fileTime = filemtime($localPath);
        $modifiedTime = strtotime($lastModified);
        
        if ($fileTime >= $modifiedTime) {
            // Update cached_at in database
            $updateStmt = $db->prepare("
                UPDATE swpc_images 
                SET cached_at = CURRENT_TIMESTAMP 
                WHERE id = ?
            ");
            $updateStmt->execute([$image['id']]);
            
            return ['success' => true, 'skipped' => true, 'reason' => 'File exists and up to date'];
        }
    }
    
    // Download image
    logMessage("Downloading: $imageUrl");
    
    $ch = curl_init($imageUrl);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 60,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_USERAGENT => 'Solar Damage Report Bot/1.0',
        CURLOPT_SSL_VERIFYPEER => true,
    ]);
    
    $imageContent = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $error = curl_error($ch);
    curl_close($ch);
    
    if ($error) {
        logMessage("cURL error for $imageUrl: $error", 'ERROR');
        return ['success' => false, 'error' => $error];
    }
    
    if ($httpCode !== 200) {
        logMessage("HTTP $httpCode for $imageUrl", 'WARNING');
        return ['success' => false, 'error' => "HTTP $httpCode"];
    }
    
    if (!$imageContent) {
        return ['success' => false, 'error' => 'Empty response'];
    }
    
    // Save to file
    $bytesWritten = file_put_contents($localPath, $imageContent);
    
    if ($bytesWritten === false) {
        logMessage("Failed to write file: $localPath", 'ERROR');
        return ['success' => false, 'error' => 'File write failed'];
    }
    
    // Calculate relative path for web access
    $relativePath = 'assets/cache/swpc_images/' . str_replace('\\', '/', $filePath);
    
    // Update database
    $updateStmt = $db->prepare("
        UPDATE swpc_images 
        SET local_path = ?, cached_at = CURRENT_TIMESTAMP 
        WHERE id = ?
    ");
    $updateStmt->execute([$relativePath, $image['id']]);
    
    logMessage(sprintf("Cached: %s (%d bytes)", $filePath, $bytesWritten));
    
    return [
        'success' => true,
        'skipped' => false,
        'local_path' => $relativePath,
        'bytes' => $bytesWritten
    ];
}

// Get all images that need caching (prioritize recently modified)
$stmt = $db->query("
    SELECT id, file_path, file_name, image_url, last_modified, cached_at
    FROM swpc_images
    WHERE image_url IS NOT NULL AND image_url != ''
    ORDER BY last_modified DESC, id ASC
    LIMIT 1000
");

$images = $stmt->fetchAll(PDO::FETCH_ASSOC);
$total = count($images);

logMessage(sprintf("Processing %d images for caching", $total));

$cached = 0;
$skipped = 0;
$failed = 0;

foreach ($images as $image) {
    $result = cacheImage($image, $cacheBaseDir, $projectRoot);
    
    if ($result['success']) {
        if (!empty($result['skipped'])) {
            $skipped++;
        } else {
            $cached++;
        }
    } else {
        $failed++;
        logMessage("Failed to cache {$image['file_path']}: " . ($result['error'] ?? 'Unknown error'), 'WARNING');
    }
    
    // Small delay to avoid overwhelming the server
    usleep(100000); // 0.1 second
}

logMessage(sprintf(
    'SWPC images cache complete: %d cached, %d skipped, %d failed (out of %d total)',
    $cached,
    $skipped,
    $failed,
    $total
));

exit(0);


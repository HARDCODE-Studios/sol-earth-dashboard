<?php
/**
 * Image Cache Helper Functions
 * Downloads and caches comet images locally
 */

require_once __DIR__ . '/functions.php';

/**
 * Cache a comet image locally
 * 
 * @param string $image_url Original image URL
 * @param string $comet_designation Comet designation (e.g., '3I/ATLAS')
 * @return array|false Array with local_url on success, false on failure
 */
function cacheCometImage($image_url, $comet_designation) {
    try {
        // Create cache directory structure
        $cache_base = __DIR__ . '/../cache/comet_images';
        $comet_dir = $cache_base . '/' . str_replace('/', '_', $comet_designation);
        
        if (!is_dir($comet_dir)) {
            mkdir($comet_dir, 0755, true);
        }
        
        // Get file extension from URL
        $url_path = parse_url($image_url, PHP_URL_PATH);
        $extension = pathinfo($url_path, PATHINFO_EXTENSION);
        if (empty($extension)) {
            // Try to detect from content type or use default
            $extension = 'jpg';
        }
        
        // Clean extension (remove query params)
        $extension = strtolower(explode('?', $extension)[0]);
        
        // Create unique filename from URL with extension preserved
        $filename = md5($image_url) . '.' . $extension;
        $local_path = $comet_dir . '/' . $filename;
        
        // Calculate relative path for web access
        $web_root = realpath(__DIR__ . '/..');
        $relative_path = str_replace($web_root, '', $local_path);
        $relative_path = str_replace('\\', '/', $relative_path);
        $local_url = $relative_path;
        
        // Check if already cached
        if (file_exists($local_path)) {
            logMessage("Image already cached: $local_path", 'INFO');
            return [
                'local_url' => $local_url,
                'local_path' => $local_path,
                'original_url' => $image_url,
                'cached' => true
            ];
        }
        
        // Download image
        logMessage("Downloading image: $image_url", 'INFO');
        $image_data = httpRequest($image_url, ['timeout' => 60]);
        
        if (!$image_data) {
            logMessage("Failed to download image: $image_url", 'WARNING');
            return false;
        }
        
        // Save to local cache
        $bytes_written = file_put_contents($local_path, $image_data);
        
        if ($bytes_written === false) {
            logMessage("Failed to save cached image: $local_path", 'ERROR');
            return false;
        }
        
        // Calculate relative path for web access
        $web_root = realpath(__DIR__ . '/..');
        $relative_path = str_replace($web_root, '', $local_path);
        $relative_path = str_replace('\\', '/', $relative_path);
        $local_url = $relative_path;
        
        logMessage("Cached image successfully: $local_path ($bytes_written bytes) -> $local_url", 'INFO');
        
        return [
            'local_url' => $local_url,
            'local_path' => $local_path,
            'original_url' => $image_url,
            'cached' => true,
            'size' => $bytes_written
        ];
        
    } catch (Exception $e) {
        logMessage("Error caching comet image: " . $e->getMessage(), 'ERROR');
        return false;
    }
}

/**
 * Get cached image info or return original URL
 * 
 * @param string $image_url Original image URL
 * @param string $comet_designation Comet designation
 * @return string Local URL if cached, original URL otherwise
 */
function getCometImageUrl($image_url, $comet_designation) {
    $cache_info = cacheCometImage($image_url, $comet_designation);
    return $cache_info ? $cache_info['local_url'] : $image_url;
}


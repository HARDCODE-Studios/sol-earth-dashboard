<?php
/**
 * Solar Image Cache Helper Functions
 * Downloads and caches solar images locally
 * Implements: Check remote → check local → download if missing
 */

require_once __DIR__ . '/functions.php';

/**
 * Extract source and instrument from URL
 */
function extractSolarImageSource($url) {
    $parsed = parse_url($url);
    $hostname = $parsed['host'] ?? 'unknown';
    
    // Try to extract instrument from path
    $instrument = null;
    $path = strtolower($parsed['path'] ?? '');
    
    $instruments = ['lasco', 'ccor', 'eit', 'euvi', 'suvi', 'hmi', 'aia', 'fsi'];
    foreach ($instruments as $inst) {
        if (strpos($path, $inst) !== false) {
            $instrument = strtoupper($inst);
            break;
        }
    }
    
    return [
        'hostname' => $hostname,
        'instrument' => $instrument,
        'source' => $instrument ? "$hostname -> $instrument" : $hostname
    ];
}

/**
 * Get cache path for solar image
 * Structure: cache/solar_images/{source}/{instrument}/{date}/
 */
function getSolarImageCachePath($url, $date = null) {
    $sourceInfo = extractSolarImageSource($url);
    $hostname = str_replace(['.', '/'], '_', $sourceInfo['hostname']);
    $instrument = $sourceInfo['instrument'] ? str_replace(['.', '/'], '_', $sourceInfo['instrument']) : 'unknown';
    
    $cacheBase = __DIR__ . '/../cache/solar_images';
    $path = $cacheBase . '/' . $hostname . '/' . $instrument;
    
    if ($date) {
        // Format date as YYYY/MM/DD or YYYYMMDD
        if (strlen($date) === 8) {
            $path .= '/' . substr($date, 0, 4) . '/' . substr($date, 4, 2) . '/' . substr($date, 6, 2);
        } else {
            $path .= '/' . $date;
        }
    }
    
    return $path;
}

/**
 * Check if remote URL exists (HEAD request)
 */
function checkRemoteImageExists($url) {
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_NOBODY => true,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_TIMEOUT => 10,
        CURLOPT_USERAGENT => 'Solar Damage Report/1.0',
        CURLOPT_SSL_VERIFYPEER => false,
    ]);
    curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    
    return $httpCode >= 200 && $httpCode < 400;
}

/**
 * Cache a solar image locally
 * Implements: Check remote → check local → download if missing
 * 
 * @param string $image_url Original image URL
 * @param string|null $date Date string (YYYYMMDD) for organizing cache
 * @return array|false Array with local_url on success, false on failure
 */
function cacheSolarImage($image_url, $date = null) {
    try {
        // Step 1: Check if remote exists
        if (!checkRemoteImageExists($image_url)) {
            logMessage("Remote image not found: $image_url", 'WARNING');
            return false;
        }
        
        // Step 2: Get cache path
        $cachePath = getSolarImageCachePath($image_url, $date);
        
        if (!is_dir($cachePath)) {
            mkdir($cachePath, 0755, true);
        }
        
        // Get file extension from URL
        $urlPath = parse_url($image_url, PHP_URL_PATH);
        $extension = pathinfo($urlPath, PATHINFO_EXTENSION);
        if (empty($extension)) {
            $extension = 'jpg'; // Default
        }
        
        // Clean extension
        $extension = strtolower(explode('?', $extension)[0]);
        
        // Create filename from URL hash
        $filename = md5($image_url) . '.' . $extension;
        $localPath = $cachePath . '/' . $filename;
        
        // Step 3: Check if already cached locally
        if (file_exists($localPath)) {
            $webRoot = realpath(__DIR__ . '/..');
            $relativePath = str_replace($webRoot, '', $localPath);
            $relativePath = str_replace('\\', '/', $relativePath);
            $localUrl = $relativePath;
            
            logMessage("Image already cached: $localPath", 'INFO');
            return [
                'local_url' => $localUrl,
                'local_path' => $localPath,
                'original_url' => $image_url,
                'cached' => true,
                'source' => extractSolarImageSource($image_url)
            ];
        }
        
        // Step 4: Download if missing
        logMessage("Downloading solar image: $image_url", 'INFO');
        $imageData = httpRequest($image_url, ['timeout' => 60]);
        
        if (!$imageData) {
            logMessage("Failed to download image: $image_url", 'WARNING');
            return false;
        }
        
        // Save to local cache
        $bytesWritten = file_put_contents($localPath, $imageData);
        
        if ($bytesWritten === false) {
            logMessage("Failed to save cached image: $localPath", 'ERROR');
            return false;
        }
        
        // Calculate relative path for web access
        $webRoot = realpath(__DIR__ . '/..');
        $relativePath = str_replace($webRoot, '', $localPath);
        $relativePath = str_replace('\\', '/', $relativePath);
        $localUrl = $relativePath;
        
        logMessage("Cached solar image successfully: $localPath ($bytesWritten bytes) -> $localUrl", 'INFO');
        
        return [
            'local_url' => $localUrl,
            'local_path' => $localPath,
            'original_url' => $image_url,
            'cached' => true,
            'size' => $bytesWritten,
            'source' => extractSolarImageSource($image_url)
        ];
        
    } catch (Exception $e) {
        logMessage("Error caching solar image: " . $e->getMessage(), 'ERROR');
        return false;
    }
}

/**
 * Get cached solar image URL or return original
 * Checks: remote → local → download
 * 
 * @param string $image_url Original image URL
 * @param string|null $date Date string for cache organization
 * @return string Local URL if cached/exists, original URL otherwise
 */
function getSolarImageUrl($image_url, $date = null) {
    $cacheInfo = cacheSolarImage($image_url, $date);
    return $cacheInfo ? $cacheInfo['local_url'] : $image_url;
}

/**
 * Get solar image with source information
 * 
 * @param string $image_url Original image URL
 * @param string|null $date Date string
 * @return array Image info with url and source
 */
function getSolarImageWithSource($image_url, $date = null) {
    $cacheInfo = cacheSolarImage($image_url, $date);
    $sourceInfo = extractSolarImageSource($image_url);
    
    return [
        'url' => $cacheInfo ? $cacheInfo['local_url'] : $image_url,
        'original_url' => $image_url,
        'source' => $sourceInfo['source'],
        'hostname' => $sourceInfo['hostname'],
        'instrument' => $sourceInfo['instrument'],
        'cached' => $cacheInfo ? true : false
    ];
}


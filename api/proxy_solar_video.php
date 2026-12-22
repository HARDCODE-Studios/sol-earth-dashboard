<?php
/**
 * Proxy endpoint for solar videos
 * Fetches videos from external sources and serves them with proper headers
 * Bypasses CORS issues and enables caching
 */

require_once __DIR__ . '/../includes/functions.php';

$videoUrl = $_GET['url'] ?? null;

if (!$videoUrl) {
    http_response_code(400);
    die('URL parameter required');
}

// Validate URL to prevent SSRF
$parsed = parse_url($videoUrl);
if (!$parsed || !isset($parsed['scheme']) || !in_array(strtolower($parsed['scheme']), ['http', 'https'])) {
    http_response_code(400);
    die('Invalid URL');
}

// Check cache first
$cachePath = __DIR__ . '/../cache/solar_videos';
if (!is_dir($cachePath)) {
    mkdir($cachePath, 0755, true);
}

$urlHash = md5($videoUrl);
$urlPath = parse_url($videoUrl, PHP_URL_PATH);
$extension = pathinfo($urlPath, PATHINFO_EXTENSION);
if (empty($extension)) {
    $extension = 'mp4'; // Default
}
$extension = strtolower(explode('?', $extension)[0]);

$cacheFile = $cachePath . '/' . $urlHash . '.' . $extension;

// If cached and less than 24 hours old, serve from cache
if (file_exists($cacheFile) && (time() - filemtime($cacheFile)) < 86400) {
    $mimeType = getVideoMimeType($extension);
    header('Content-Type: ' . $mimeType);
    header('Content-Length: ' . filesize($cacheFile));
    header('Cache-Control: public, max-age=86400');
    header('Access-Control-Allow-Origin: *');
    readfile($cacheFile);
    exit;
}

// Fetch the video
$ch = curl_init($videoUrl);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_FOLLOWLOCATION => true,
    CURLOPT_TIMEOUT => 120, // Longer timeout for videos
    CURLOPT_SSL_VERIFYPEER => true,
    CURLOPT_USERAGENT => 'Solar Damage Report/1.0',
    CURLOPT_HTTPHEADER => [
        'Range: bytes=0-10485760' // Try to get first 10MB for streaming
    ]
]);

$videoData = curl_exec($ch);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
$contentType = curl_getinfo($ch, CURLINFO_CONTENT_TYPE);
curl_close($ch);

if ($httpCode !== 200 && $httpCode !== 206) {
    // If we have a cached version, serve it even if old
    if (file_exists($cacheFile)) {
        logMessage("Serving stale cached video due to fetch failure: $videoUrl", 'WARNING');
        $mimeType = getVideoMimeType($extension);
        header('Content-Type: ' . $mimeType);
        header('Content-Length: ' . filesize($cacheFile));
        header('Cache-Control: public, max-age=3600');
        header('Access-Control-Allow-Origin: *');
        readfile($cacheFile);
        exit;
    }
    
    // Return proper error with JSON for better error handling
    http_response_code($httpCode === 404 ? 404 : 502);
    header('Content-Type: application/json');
    header('Access-Control-Allow-Origin: *');
    echo json_encode([
        'error' => 'Video not found or unavailable',
        'url' => $videoUrl,
        'http_code' => $httpCode
    ]);
    exit;
}

if (!$videoData) {
    // Try cached version if available
    if (file_exists($cacheFile)) {
        logMessage("Serving cached video due to empty response: $videoUrl", 'WARNING');
        $mimeType = getVideoMimeType($extension);
        header('Content-Type: ' . $mimeType);
        header('Content-Length: ' . filesize($cacheFile));
        header('Cache-Control: public, max-age=3600');
        header('Access-Control-Allow-Origin: *');
        readfile($cacheFile);
        exit;
    }
    
    http_response_code(502);
    die('Failed to fetch video');
}

// Save to cache
file_put_contents($cacheFile, $videoData);

// Determine MIME type
$mimeType = $contentType ?: getVideoMimeType($extension);

// Serve the video
header('Content-Type: ' . $mimeType);
header('Content-Length: ' . strlen($videoData));
header('Cache-Control: public, max-age=86400');
header('Access-Control-Allow-Origin: *');
header('Accept-Ranges: bytes');

echo $videoData;

/**
 * Get MIME type for video extension
 */
function getVideoMimeType($ext) {
    $mimeTypes = [
        'mp4' => 'video/mp4',
        'mpg' => 'video/mpeg',
        'mpeg' => 'video/mpeg',
        'webm' => 'video/webm',
        'mov' => 'video/quicktime',
        'avi' => 'video/x-msvideo',
    ];
    
    return $mimeTypes[strtolower($ext)] ?? 'video/mp4';
}


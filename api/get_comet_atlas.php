<?php
/**
 * API Endpoint: Get Comet 3I/Atlas Data
 * Returns comet orbital elements and ephemeris
 */

header('Content-Type: application/json');
require_once __DIR__ . '/../includes/functions.php';

$db = getDB();

try {
    $designation = $_GET['designation'] ?? '3I/ATLAS';
    
    // Get comet data
    $stmt = $db->prepare("SELECT * FROM comets WHERE designation = ? LIMIT 1");
    $stmt->execute([$designation]);
    $comet = $stmt->fetch();
    
    if (!$comet) {
        echo json_encode([
            'success' => false,
            'error' => 'Comet not found'
        ]);
        exit;
    }
    
    // Get ephemeris data - expand range to 1 year back and forward, or all available data
    $startDate = date('Y-m-d 00:00:00', strtotime('-365 days'));
    $endDate = date('Y-m-d 23:59:59', strtotime('+365 days'));
    
    // First try extended range - use GROUP BY to get only one entry per date (avoid duplicates)
    // Get the most recent entry for each date (by ID, which represents the latest insert)
    $stmt = $db->prepare("
        SELECT e1.* FROM comet_ephemeris e1
        INNER JOIN (
            SELECT comet_id, DATE(date_utc) as date_only, MAX(id) as max_id
            FROM comet_ephemeris
            WHERE comet_id = ? AND date_utc >= ? AND date_utc <= ?
            GROUP BY comet_id, DATE(date_utc)
        ) e2 ON e1.comet_id = e2.comet_id 
            AND DATE(e1.date_utc) = e2.date_only 
            AND e1.id = e2.max_id
        ORDER BY e1.date_utc ASC
    ");
    $stmt->execute([$comet['id'], $startDate, $endDate]);
    $ephemeris = $stmt->fetchAll();
    
    // If no ephemeris in range, try to get any ephemeris data for this comet (with deduplication)
    if (empty($ephemeris)) {
        $stmt = $db->prepare("
            SELECT e1.* FROM comet_ephemeris e1
            INNER JOIN (
                SELECT comet_id, DATE(date_utc) as date_only, MAX(id) as max_id
                FROM comet_ephemeris
                WHERE comet_id = ?
                GROUP BY comet_id, DATE(date_utc)
            ) e2 ON e1.comet_id = e2.comet_id 
                AND DATE(e1.date_utc) = e2.date_only 
                AND e1.id = e2.max_id
            ORDER BY e1.date_utc ASC
            LIMIT 100
        ");
        $stmt->execute([$comet['id']]);
        $ephemeris = $stmt->fetchAll();
    }
    
    // Extract image URLs and source URLs from raw_data if available
    $image_url = null;
    $image_urls = [];
    $cached_images = [];
    $source_urls = [];
    
    if (!empty($comet['raw_data'])) {
        $rawData = json_decode($comet['raw_data'], true);
        if (is_array($rawData)) {
            $image_url = $rawData['image_url'] ?? null;
            $image_urls = $rawData['image_urls'] ?? [];
            $cached_images = $rawData['cached_images'] ?? [];
            $source_urls = $rawData['source_urls'] ?? [];
        }
    }
    
    // Resolve image paths and check if files exist
    $projectRoot = realpath(__DIR__ . '/..');
    $resolveCometImage = static function (?string $localUrl, ?string $originalUrl) use ($projectRoot) {
        if (!$localUrl) {
            return $originalUrl; // No local URL, use original
        }
        
        // Normalize the local URL path
        $normalized = str_replace('\\', '/', $localUrl);
        $normalized = ltrim($normalized, '/');
        
        // Try multiple path resolution strategies
        $pathsToTry = [];
        
        // Strategy 1: Direct path from project root
        $pathsToTry[] = [
            'path' => $projectRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $normalized),
            'web' => '/' . $normalized
        ];
        
        // Strategy 2: Handle paths like "/includes/../cache/..." by resolving them
        if (strpos($normalized, 'includes/../') !== false) {
            $cleaned = str_replace('includes/../', '', $normalized);
            $pathsToTry[] = [
                'path' => $projectRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $cleaned),
                'web' => '/' . $cleaned
            ];
        }
        
        // Strategy 3: Handle paths starting with "cache/" directly
        if (strpos($normalized, 'cache/') === 0) {
            $pathsToTry[] = [
                'path' => $projectRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $normalized),
                'web' => '/' . $normalized
            ];
        } elseif (strpos($normalized, '/cache/') !== false) {
            // Extract everything from /cache/ onwards
            $cachePath = substr($normalized, strpos($normalized, '/cache/') + 1);
            $pathsToTry[] = [
                'path' => $projectRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $cachePath),
                'web' => '/' . $cachePath
            ];
        }
        
        // Get base path for server subdirectory
        $basePath = function_exists('getBasePath') ? getBasePath() : '';
        
        // Try each path until we find one that exists
        foreach ($pathsToTry as $pathInfo) {
            if (file_exists($pathInfo['path'])) {
                // File exists - return normalized web path with base path prefix
                $webPath = $pathInfo['web'];
                // Prepend base path if on server
                if ($basePath && $basePath !== '/') {
                    $webPath = rtrim($basePath, '/') . $webPath;
                }
                return $webPath;
            }
        }
        
        // File doesn't exist - fall back to original URL
        return $originalUrl;
    };
    
    // Use cached images if available, otherwise use original URLs
    $display_images = [];
    if (!empty($cached_images)) {
        foreach ($cached_images as $cached) {
            $localUrl = $cached['local_url'] ?? null;
            $originalUrl = $cached['original_url'] ?? null;
            
            // Resolve the URL - use local if exists, otherwise use original
            $resolvedUrl = $resolveCometImage($localUrl, $originalUrl);
            
            $display_images[] = [
                'url' => $resolvedUrl,
                'original_url' => $originalUrl,
                'local_url' => $localUrl,
                'local_exists' => $resolvedUrl === $localUrl || ($localUrl && file_exists($projectRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, ltrim(str_replace('\\', '/', $localUrl), '/')))),
                'title' => $cached['title'] ?? basename($originalUrl ?? '')
            ];
        }
    } else {
        // Fallback to image_urls if cached_images not available
        foreach ($image_urls as $url) {
            $display_images[] = [
                'url' => $url,
                'original_url' => $url,
                'local_exists' => false,
                'title' => basename(urldecode($url))
            ];
        }
    }
    
    // Add image URLs and source URLs to comet data
    $comet['image_url'] = $image_url;
    $comet['image_urls'] = $image_urls;
    $comet['display_images'] = $display_images;
    $comet['source_urls'] = $source_urls;
    
    echo json_encode([
        'success' => true,
        'data' => [
            'comet' => $comet,
            'ephemeris' => $ephemeris
        ]
    ]);
    
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage()
    ]);
}


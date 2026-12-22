<?php
/**
 * API Endpoint: Get Solar Sitemap
 * Returns sitemap data for frontend use
 * Supports filtering by source, instrument, date range
 */

header('Content-Type: application/json');
require_once __DIR__ . '/../includes/functions.php';

$sitemapDir = __DIR__ . '/../data/sitemaps';

try {
    // Get filter parameters
    $sourceFilter = $_GET['source'] ?? null;
    $instrumentFilter = $_GET['instrument'] ?? null;
    $dateFilter = $_GET['date'] ?? null;
    
    // Load all sitemap files
    $sitemaps = [];
    
    if (!is_dir($sitemapDir)) {
        // Try to create the directory
        if (!mkdir($sitemapDir, 0755, true)) {
            echo json_encode([
                'success' => false,
                'error' => 'Sitemap directory not found and could not be created. Run generate_solar_sitemap.php first.',
                'data' => []
            ]);
            exit;
        }
    }
    
    $files = glob($sitemapDir . '/*_sitemap.json');
    
    // If no sitemap files exist yet, return empty array (not an error)
    if (empty($files)) {
        echo json_encode([
            'success' => true,
            'data' => [],
            'count' => 0,
            'message' => 'No sitemap files found. Run generate_solar_sitemap.php to generate sitemaps.'
        ]);
        exit;
    }
    
    foreach ($files as $file) {
        $sitemap = json_decode(file_get_contents($file), true);
        if (!$sitemap) {
            continue;
        }
        
        // Apply filters
        if ($sourceFilter && $sitemap['source'] !== $sourceFilter) {
            continue;
        }
        
        if ($instrumentFilter && $sitemap['instrument'] !== $instrumentFilter) {
            continue;
        }
        
        // Filter paths by date if specified
        if ($dateFilter) {
            $filteredPaths = [];
            foreach ($sitemap['paths'] ?? [] as $path) {
                if ($path['pattern'] === 'date_based' && isset($path['date_range'])) {
                    $dateStr = str_replace('-', '', $dateFilter);
                    if ($dateStr >= $path['date_range']['start'] && $dateStr <= $path['date_range']['end']) {
                        $filteredPaths[] = $path;
                    }
                } elseif ($path['pattern'] === 'static') {
                    // Include static paths
                    $filteredPaths[] = $path;
                }
            }
            $sitemap['paths'] = $filteredPaths;
        }
        
        $sitemaps[] = $sitemap;
    }
    
    echo json_encode([
        'success' => true,
        'data' => $sitemaps,
        'count' => count($sitemaps)
    ]);
    
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage()
    ]);
}


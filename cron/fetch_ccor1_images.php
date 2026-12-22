<?php
/**
 * Fetch NOAA CCor1 Solar Images
 * Runs every hour via cron
 */

require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/solar_image_helper.php';

$config = getConfig();

logMessage("Starting NOAA CCor1 images fetch");

try {
    $baseUrl = rtrim($config['noaa_ccor1_base'], '/') . '/';
    $listUrl = $baseUrl . '?limit=10';
    $inserted = 0;
    $skipped = 0;

    logMessage("Fetching CCor1 directory listing: {$listUrl}");

    $html = httpRequest($listUrl);
    $imageUrl = null;

    if ($html && preg_match_all('/href=["\']([^"\']*\.(?:jpg|jpeg|gif|png))["\']/i', $html, $matches)) {
        $imageFiles = array_unique($matches[1]);
        $latestImage = end($imageFiles);
        if ($latestImage) {
            $imageUrl = strpos($latestImage, 'http') === 0
                ? $latestImage
                : $baseUrl . ltrim($latestImage, '/');
        }
    }

    if (!$imageUrl) {
        $directUrl = $baseUrl . 'jpegs/latest.jpg';
        logMessage("Falling back to direct CCor1 URL: {$directUrl}");
        $imageUrl = $directUrl;
    }

    if (!$imageUrl) {
        logMessage("No CCor1 image URLs discovered", 'WARNING');
    } else {
        $label = 'NOAA CCor1';
        $result = cacheRemoteSolarImage(
            'noaa_ccor1',
            'ccor1',
            $imageUrl,
            [
                'subdir' => 'assets/images/solar/ccor1',
                'metadata' => [
                    'label' => $label,
                    'directory_url' => $listUrl,
                ],
            ]
        );

        if ($result['success']) {
            if (!empty($result['skipped'])) {
                $skipped++;
            } else {
                $inserted++;
                logMessage(sprintf(
                    'Cached CCor1 image at %s -> %s',
                    $result['timestamp'] ?? 'unknown time',
                    $result['local_path'] ?? 'n/a'
                ));
            }
        } else {
            logMessage(
                sprintf('Failed caching CCor1 image: %s', $result['error'] ?? 'Unknown error'),
                'WARNING'
            );
        }
    }

    logMessage(sprintf('CCor1 images fetch complete: %d updated, %d skipped (cached)', $inserted, $skipped));

} catch (Exception $e) {
    logMessage("Error fetching CCor1 images: " . $e->getMessage(), 'ERROR');
    exit(1);
}


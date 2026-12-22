<?php
/**
 * Fetch NOAA WSA-Enlil solar wind prediction media (image + video).
 */

require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/solar_image_helper.php';

logMessage('Starting WSA-Enlil fetch');

$baseUrl = 'https://services.swpc.noaa.gov/images/animations/enlil/';

$mediaItems = [
    [
        'type' => 'wsa_enlil_snapshot',
        'label' => 'WSA-Enlil Prediction Snapshot',
        'url' => $baseUrl . 'latest.png',
        'media_type' => 'image',
    ],
    [
        'type' => 'wsa_enlil_animation_mp4',
        'label' => 'WSA-Enlil Forecast Animation',
        'url' => $baseUrl . 'latest.mp4',
        'media_type' => 'video',
    ],
    [
        'type' => 'wsa_enlil_animation_webm',
        'label' => 'WSA-Enlil Forecast Animation (WebM)',
        'url' => $baseUrl . 'latest.webm',
        'media_type' => 'video',
    ],
];

$inserted = 0;
$skipped = 0;
$failures = 0;

foreach ($mediaItems as $item) {
    $result = cacheRemoteSolarImage(
        'wsa_enlil',
        $item['type'],
        $item['url'],
        [
            'subdir' => 'assets/images/solar/wsa_enlil',
            'metadata' => [
                'label' => $item['label'],
                'media_type' => $item['media_type'],
                'original_url' => $item['url'],
                'source_page' => 'https://www.swpc.noaa.gov/products/wsa-enlil-solar-wind-prediction',
            ],
        ]
    );

    if ($result['success']) {
        if (!empty($result['skipped'])) {
            $skipped++;
        } else {
            $inserted++;
            logMessage(sprintf(
                'Cached WSA-Enlil media %s -> %s',
                $item['type'],
                $result['local_path'] ?? 'n/a'
            ));
        }
    } else {
        $failures++;
        logMessage(
            sprintf('Failed caching WSA-Enlil media %s: %s', $item['type'], $result['error'] ?? 'Unknown error'),
            'WARNING'
        );
    }
}

logMessage(sprintf(
    'WSA-Enlil fetch complete: %d updated, %d skipped (cached), %d failures',
    $inserted,
    $skipped,
    $failures
));



<?php
/**
 * Fetch NOAA D-RAP (D-Region Absorption Predictions) images.
 * Adds key absorption maps to the local cache for dashboard use.
 */

require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/solar_image_helper.php';

logMessage('Starting D-RAP product fetch');

$products = [
    [
        'type' => 'drap_global_1db',
        'label' => 'Global 1 dB (HF Absorption)',
        'url' => 'https://services.swpc.noaa.gov/images/animations/d-rap/global/d-rap/latest.png',
    ],
    [
        'type' => 'drap_north_10db',
        'label' => 'North Polar 10 dB',
        'url' => 'https://services.swpc.noaa.gov/images/animations/d-rap/north-pole/d-rap/latest.png',
    ],
    [
        'type' => 'drap_south_10db',
        'label' => 'South Polar 10 dB',
        'url' => 'https://services.swpc.noaa.gov/images/animations/d-rap/south-pole/d-rap/latest.png',
    ],
    [
        'type' => 'drap_global_f05',
        'label' => 'Global 5 MHz Absorption',
        'url' => 'https://services.swpc.noaa.gov/images/animations/d-rap/global_f05/d-rap/latest.png',
    ],
    [
        'type' => 'drap_global_f10',
        'label' => 'Global 10 MHz Absorption',
        'url' => 'https://services.swpc.noaa.gov/images/animations/d-rap/global_f10/d-rap/latest.png',
    ],
];

$inserted = 0;
$skipped = 0;

foreach ($products as $product) {
    $url = $product['url'];
    $result = cacheRemoteSolarImage(
        'drap',
        $product['type'],
        $url,
        [
            'subdir' => 'assets/images/solar/drap',
            'metadata' => [
                'label' => $product['label'],
                'product_type' => $product['type'],
                'original_url' => $url,
                'source_page' => 'https://www.swpc.noaa.gov/products/d-region-absorption-predictions-d-rap',
            ],
        ]
    );

    if ($result['success']) {
        if (!empty($result['skipped'])) {
            $skipped++;
        } else {
            $inserted++;
            logMessage(sprintf(
                'Cached D-RAP product %s -> %s',
                $product['type'],
                $result['local_path'] ?? 'n/a'
            ));
        }
    } else {
        logMessage(
            sprintf('Failed caching D-RAP product %s: %s', $product['type'], $result['error'] ?? 'Unknown error'),
            'WARNING'
        );
    }
}

logMessage(sprintf('D-RAP product fetch complete: %d updated, %d skipped (cached)', $inserted, $skipped));



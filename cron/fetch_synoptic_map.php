<?php
/**
 * Fetch NOAA SWPC Synoptic Map (daily)
 */

require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/solar_image_helper.php';

logMessage('Starting NOAA synoptic map fetch');

try {
    $synopticUrl = 'https://services.swpc.noaa.gov/images/synoptic-map.jpg';

    $result = cacheRemoteSolarImage(
        'noaa_synoptic',
        'synoptic_map',
        $synopticUrl,
        [
            'subdir' => 'assets/images/solar/noaa_synoptic',
            'metadata' => [
                'label' => 'NOAA Synoptic Map',
                'source_url' => $synopticUrl,
            ],
        ]
    );

    if ($result['success']) {
        if (!empty($result['skipped'])) {
            logMessage('Synoptic map already up to date (cached copy valid)');
        } else {
            logMessage(sprintf(
                'Cached synoptic map snapshot %s -> %s',
                $result['timestamp'] ?? 'unknown time',
                $result['local_path'] ?? 'n/a'
            ));
        }
    } else {
        logMessage(
            sprintf('Failed caching synoptic map: %s', $result['error'] ?? 'Unknown error'),
            'WARNING'
        );
    }

    logMessage('NOAA synoptic map fetch complete');

} catch (Exception $e) {
    logMessage('Error fetching synoptic map: ' . $e->getMessage(), 'ERROR');
    exit(1);
}



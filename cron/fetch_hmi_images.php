<?php
/**
 * Refresh the latest HMI stills.
 * Older frames are not archived. A copy is replaced when Stanford publishes a newer image.
 */

require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/latest_solar_media.php';

logMessage('Starting latest HMI stills refresh');

try {
    $images = ensureLatestSolarImages(false, 'HMI');
    logMessage(sprintf('Latest HMI stills ready: %d', count($images)));
} catch (Exception $e) {
    logMessage('Error refreshing latest HMI stills: ' . $e->getMessage(), 'ERROR');
    exit(1);
}

<?php
/**
 * Refresh the latest SOHO stills.
 * Older frames are not archived. A copy is replaced when NASA publishes a newer image.
 */

require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/latest_solar_media.php';

logMessage('Starting latest SOHO stills refresh');

try {
    $images = ensureLatestSolarImages(false, 'SOHO');
    logMessage(sprintf('Latest SOHO stills ready: %d', count($images)));
} catch (Exception $e) {
    logMessage('Error refreshing latest SOHO stills: ' . $e->getMessage(), 'ERROR');
    exit(1);
}

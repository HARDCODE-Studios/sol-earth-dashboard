<?php
/**
 * Latest SOHO and HMI stills.
 * One current frame per channel. A local copy is kept until the source
 * publishes a newer image, or for a day when the source sends no modification time.
 */

header('Content-Type: application/json');
header('Cache-Control: no-store');
require_once __DIR__ . '/../includes/latest_solar_media.php';

$fresh = isset($_GET['fresh']) && $_GET['fresh'] === '1';

try {
    $images = ensureLatestSolarImages($fresh);
    $soho = array_values(array_filter($images, static function (array $image): bool {
        return $image['group'] === 'SOHO';
    }));
    $hmi = array_values(array_filter($images, static function (array $image): bool {
        return $image['group'] === 'HMI';
    }));

    echo json_encode([
        'success' => $images !== [],
        'latest' => true,
        'images' => $images,
        'soho' => ['all' => $soho],
        'hmi' => ['all' => $hmi],
        'count' => [
            'soho' => count($soho),
            'hmi' => count($hmi),
            'total' => count($images),
        ],
        'error' => $images === [] ? 'Latest solar images are unavailable.' : null,
    ]);
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => 'Latest solar images are unavailable.',
    ]);
}

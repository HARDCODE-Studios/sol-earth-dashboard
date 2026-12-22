<?php
declare(strict_types=1);
require_once __DIR__ . '/../includes/solar-media.php';

$url = $_GET['url'] ?? null;
if (!solarMediaUrlAllowed($url)) {
    solarMediaError(400, 'A supported HTTPS solar image URL is required.');
}

$maxBytes = 16 * 1024 * 1024;
[$status, $data] = fetchSolarMedia($url, $maxBytes);
if ($status !== 200 || $data === '') {
    solarMediaError(match ($status) {
        404 => 404,
        503 => 503,
        default => 502,
    }, 'The upstream solar image is unavailable.');
}

$type = solarImageMime($data);
if ($type === null) {
    solarMediaError(502, 'The upstream response was not a supported solar image.');
}
if ($type === 'image/jp2') {
    $png = solarJp2ToPng($data, $maxBytes);
    if ($png !== null) {
        $type = 'image/png';
        $data = $png;
    } elseif (($_GET['convert'] ?? null) === 'true') {
        solarMediaError(501, 'JP2-to-PNG conversion is unavailable on this host.');
    }
}

header('Content-Type: ' . $type);
header('Content-Length: ' . strlen($data));
header('X-Content-Type-Options: nosniff');
header('Access-Control-Allow-Origin: *');
echo $data;

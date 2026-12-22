<?php
$surveys = [
    'DSS2 Red' => true,
    'DSS2 Blue' => true,
    'DSS2 IR' => true,
];
$survey = $_GET['survey'] ?? 'DSS2 Red';
$ra = filter_var($_GET['ra'] ?? null, FILTER_VALIDATE_FLOAT);
$dec = filter_var($_GET['dec'] ?? null, FILTER_VALIDATE_FLOAT);
$size = filter_var($_GET['size'] ?? 0.25, FILTER_VALIDATE_FLOAT);
if (!isset($surveys[$survey]) || $ra === false || $dec === false || $size === false
    || $ra < 0 || $ra > 360 || $dec < -90 || $dec > 90 || $size < 0.05 || $size > 2) {
    http_response_code(400);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'Cutout request is out of range.';
    exit;
}
$query = http_build_query([
    'Position' => $ra . ',' . $dec,
    'Survey' => $survey,
    'Coordinates' => 'J2000',
    'Projection' => 'Tan',
    'Pixels' => 400,
    'Size' => $size,
    'Return' => 'JPEG',
]);
$cacheDir = dirname(__DIR__) . '/data/cache/skyview-jpeg';
$cacheFile = $cacheDir . '/' . hash('sha256', $query) . '.jpg';
if (is_file($cacheFile) && filesize($cacheFile) > 500) {
    header('Content-Type: image/jpeg');
    header('Cache-Control: public, max-age=86400');
    readfile($cacheFile);
    exit;
}
$context = stream_context_create(['http' => ['timeout' => 40, 'follow_location' => 1]]);
$body = @file_get_contents('https://skyview.gsfc.nasa.gov/current/cgi/runquery.pl?' . $query, false, $context);
if ($body === false || strncmp($body, "\xFF\xD8", 2) !== 0) {
    http_response_code(502);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'SkyView did not return a JPEG.';
    exit;
}
if (!is_dir($cacheDir)) {
    mkdir($cacheDir, 0755, true);
}
file_put_contents($cacheFile, $body);
header('Content-Type: image/jpeg');
header('Cache-Control: public, max-age=86400');
echo $body;

<?php
declare(strict_types=1);

/**
 * All-sky optical & satellite sky-survey panorama proxy for Sky Chart Photos layer.
 * Uses CDS HiPS2FITS (same optical/IR surveys used by SIMBAD & Radio Galaxy Explorer)
 * with local disk caching in data/constellations/cache/.
 */

$surveys = [
    'mellinger'  => 'CDS/P/Mellinger/color',
    'dss2_color' => 'CDS/P/DSS2/color',
    'dss2_red'   => 'CDS/P/DSS2/red',
    '2mass'      => 'CDS/P/2MASS/color',
    'wise'       => 'CDS/P/allWISE/color',
];

$surveyKey = strtolower(trim((string)($_GET['survey'] ?? 'mellinger')));
if (!isset($surveys[$surveyKey])) {
    http_response_code(400);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'Invalid sky survey.';
    exit;
}

$reqW = (int)($_GET['w'] ?? 4096);
$width = ($reqW <= 2048) ? 2048 : 4096;
$height = (int)($width / 2);

$cacheDir = dirname(__DIR__) . '/data/constellations/cache';
if (!is_dir($cacheDir)) {
    @mkdir($cacheDir, 0775, true);
}
$cacheFile = $cacheDir . '/pano_' . $surveyKey . '_' . $width . '.jpg';
$ttl = 30 * 86400;

if (is_file($cacheFile) && filesize($cacheFile) > 8192 && (time() - filemtime($cacheFile)) < $ttl) {
    header('Content-Type: image/jpeg');
    header('Content-Length: ' . filesize($cacheFile));
    header('Cache-Control: public, max-age=2592000');
    header('X-Sky-Cache: HIT');
    readfile($cacheFile);
    exit;
}

$hips = $surveys[$surveyKey];
$url = 'https://alasky.cds.unistra.fr/hips-image-services/hips2fits?' . http_build_query([
    'hips'       => $hips,
    'projection' => 'CAR',
    'ra'         => '180',
    'dec'        => '0',
    'fov'        => '360',
    'width'      => (string)$width,
    'height'     => (string)$height,
    'format'     => 'jpg',
]);

$body = null;
$code = 0;

if (function_exists('curl_init')) {
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_MAXREDIRS      => 3,
        CURLOPT_CONNECTTIMEOUT => 10,
        CURLOPT_TIMEOUT        => 35,
        CURLOPT_USERAGENT      => 'SolEarthDashboard/1.0 (+https://hardcode-studios.com)',
        CURLOPT_HTTPHEADER     => ['Accept: image/jpeg,*/*'],
    ]);
    $raw = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if (is_string($raw) && $code >= 200 && $code < 300) {
        $body = $raw;
    }
} else {
    $ctx = stream_context_create([
        'http' => [
            'timeout'    => 35,
            'user_agent' => 'SolEarthDashboard/1.0 (+https://hardcode-studios.com)',
            'header'     => "Accept: image/jpeg,*/*\r\n",
        ],
    ]);
    $raw = @file_get_contents($url, false, $ctx);
    if (is_string($raw)) {
        $body = $raw;
        $code = 200;
    }
}

$isJpeg = is_string($body) && strlen($body) > 8192 && substr($body, 0, 2) === "\xFF\xD8";
if (!$isJpeg) {
    // Serve stale cache if available
    if (is_file($cacheFile) && filesize($cacheFile) > 8192) {
        header('Content-Type: image/jpeg');
        header('Content-Length: ' . filesize($cacheFile));
        header('Cache-Control: public, max-age=3600');
        header('X-Sky-Cache: STALE');
        readfile($cacheFile);
        exit;
    }
    http_response_code(502);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'Could not fetch sky survey panorama.';
    exit;
}

$tmp = $cacheFile . '.part.' . getmypid();
if (@file_put_contents($tmp, $body, LOCK_EX) !== false) {
    @rename($tmp, $cacheFile);
}

header('Content-Type: image/jpeg');
header('Content-Length: ' . strlen($body));
header('Cache-Control: public, max-age=2592000');
header('X-Sky-Cache: MISS');
echo $body;

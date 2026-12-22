<?php
$allowed = [
    'DSS2 Red' => true,
    'DSS2 Blue' => true,
    'DSS2 IR' => true,
    '2MASS-J' => true,
    '2MASS-H' => true,
    '2MASS-K' => true,
    'WISE 3.4' => true,
    'PanSTARRS DR1 g' => true,
    'VLASS' => true,
    'NVSS' => true,
    'SUMSS' => true,
    'TGSS ADR1' => true,
    'VLA FIRST' => true,
];
$survey = $_GET['survey'] ?? '';
$ra = filter_var($_GET['ra'] ?? null, FILTER_VALIDATE_FLOAT);
$dec = filter_var($_GET['dec'] ?? null, FILTER_VALIDATE_FLOAT);
$size = filter_var($_GET['size'] ?? null, FILTER_VALIDATE_FLOAT);
if (!isset($allowed[$survey]) || $ra === false || $dec === false || $size === false
    || $ra < 0 || $ra > 360 || $dec < -90 || $dec > 90 || $size < 0.03 || $size > 2) {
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
    'Pixels' => 512,
    'Size' => $size,
    'Return' => 'FITS',
]);
$cacheDir = dirname(__DIR__) . '/data/radio-galaxy/cache';
$cacheFile = $cacheDir . '/' . hash('sha256', $query) . '.fits';
if (is_file($cacheFile)) {
    header('Content-Type: application/fits');
    header('Content-Length: ' . filesize($cacheFile));
    header('Cache-Control: public, max-age=86400');
    readfile($cacheFile);
    exit;
}
$context = stream_context_create([
    'http' => ['timeout' => 50, 'follow_location' => 1],
]);
$url = 'https://skyview.gsfc.nasa.gov/current/cgi/runquery.pl?' . $query;
if (!is_dir($cacheDir)) @mkdir($cacheDir, 0775, true);
$busy = false;
for ($attempt = 0; $attempt < 4; $attempt++) {
    if ($attempt > 0) sleep(4);
    $in = @fopen($url, 'rb', false, $context);
    if (!$in) { $busy = false; continue; }
    $head = '';
    while (strlen($head) < 240 && !feof($in)) {
        $bit = fread($in, 240 - strlen($head));
        if ($bit === false || $bit === '') break;
        $head .= $bit;
    }
    $fits = strncmp($head, 'SIMPLE', 6) === 0 && !str_contains($head, 'No data found');
    if (!$fits) {
        $rest = stream_get_contents($in, 800);
        fclose($in);
        $busy = str_contains($head . (string) $rest, 'Too Many Processes');
        if (!$busy) break;
        continue;
    }
    @ini_set('zlib.output_compression', '0');
    while (ob_get_level() > 0) ob_end_flush();
    header('Content-Type: application/fits');
    header('Cache-Control: public, max-age=86400');
    header('X-Accel-Buffering: no');
    $part = $cacheFile . '.part';
    $out = @fopen($part, 'wb');
    echo $head;
    if ($out) fwrite($out, $head);
    flush();
    while (!feof($in)) {
        $chunk = fread($in, 16384);
        if ($chunk === false || $chunk === '') break;
        echo $chunk;
        if ($out) fwrite($out, $chunk);
        flush();
    }
    fclose($in);
    if ($out) fclose($out);
    if (is_file($part)) @rename($part, $cacheFile);
    exit;
}
http_response_code($busy ? 429 : 502);
header('Content-Type: text/plain; charset=utf-8');
echo $busy ? 'SkyView is busy.' : 'SkyView did not return a FITS cutout.';

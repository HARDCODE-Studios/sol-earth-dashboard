<?php
header('Content-Type: application/json; charset=utf-8');
$ra = filter_var($_GET['ra'] ?? null, FILTER_VALIDATE_FLOAT);
$dec = filter_var($_GET['dec'] ?? null, FILTER_VALIDATE_FLOAT);
if ($ra === false || $dec === false || $ra < 0 || $ra > 360 || $dec < -90 || $dec > 90) {
    http_response_code(400);
    echo '{"error":"out of range"}';
    exit;
}
$radius = filter_var($_GET['radius'] ?? 1, FILTER_VALIDATE_FLOAT);
if ($radius === false || $radius < 0.5 || $radius > 30) {
    $radius = 1;
}
$ra = round($ra, 2);
$dec = round($dec, 2);
$radius = round($radius, 0);
$query = sprintf('%.2f,%.2f,%.0f,n3', $ra, $dec, $radius);
$cacheDir = dirname(__DIR__) . '/data/radio-galaxy/cache/ned';
$cacheFile = $cacheDir . '/' . hash('sha256', $query) . '.json';
if (is_file($cacheFile) && filesize($cacheFile) > 20) {
    $age = time() - filemtime($cacheFile);
    $cached = (string) file_get_contents($cacheFile);
    $failed = str_contains($cached, '"error"');
    if ((!$failed && $age < 86400) || ($failed && $age < 600)) {
        header('Cache-Control: public, max-age=' . ($failed ? 60 : 3600));
        echo $cached;
        exit;
    }
}
$url = 'https://ned.ipac.caltech.edu/cgi-bin/objsearch?' . http_build_query([
    'search_type' => 'Near Position Search',
    'in_csys' => 'Equatorial',
    'in_equinox' => 'J2000.0',
    'lon' => $ra . 'd',
    'lat' => $dec . 'd',
    'radius' => $radius,
    'of' => 'ascii_bar',
    'list_limit' => $radius <= 1 ? 20 : 60,
]);
$ch = curl_init($url);
curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT => 8,
    CURLOPT_CONNECTTIMEOUT => 5,
    CURLOPT_FOLLOWLOCATION => true,
    CURLOPT_HTTPHEADER => ['User-Agent: sol-geo-radio-galaxy'],
]);
$body = curl_exec($ch);
$code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
if (!is_string($body) || $code !== 200 || !str_contains($body, 'Object Name')) {
    $payload = '{"source":"NED","objects":[],"error":"NED unavailable"}';
    if (!is_dir($cacheDir)) {
        mkdir($cacheDir, 0775, true);
    }
    file_put_contents($cacheFile, $payload);
    header('Cache-Control: public, max-age=60');
    echo $payload;
    exit;
}
$rows = [];
$header = false;
foreach (preg_split('/\r\n|\n|\r/', $body) as $line) {
    if (!str_contains($line, '|')) {
        continue;
    }
    $cols = array_map('trim', explode('|', $line));
    if (!$header) {
        $header = in_array('Object Name', $cols, true);
        continue;
    }
    if (!isset($cols[9]) || !is_numeric($cols[0] ?? '') || ($cols[1] ?? '') === '') {
        continue;
    }
    $rows[] = [
        'name' => $cols[1],
        'ra' => (float) $cols[2],
        'dec' => (float) $cols[3],
        'type' => $cols[4],
        'redshift' => is_numeric($cols[6]) ? (float) $cols[6] : null,
        'mag' => $cols[8] !== '' ? $cols[8] : null,
        'separation' => is_numeric($cols[9]) ? (float) $cols[9] : null,
    ];
}
$rank = ['G' => 0, 'GPair' => 0, 'GTrpl' => 0, 'GGroup' => 1, 'GClstr' => 1, 'RadioS' => 2, 'QSO' => 3, 'UvS' => 4];
usort($rows, function ($a, $b) use ($rank) {
    $ra = $rank[$a['type']] ?? 9;
    $rb = $rank[$b['type']] ?? 9;
    if ($ra !== $rb) {
        return $ra <=> $rb;
    }
    return ($a['separation'] ?? 99) <=> ($b['separation'] ?? 99);
});
$picked = [];
foreach ($rows as $row) {
    if (($rank[$row['type']] ?? 9) < 9) {
        $picked[] = $row;
    }
}
if (count($picked) < 4) {
    foreach ($rows as $row) {
        if (($rank[$row['type']] ?? 9) >= 9) {
            $picked[] = $row;
        }
        if (count($picked) >= 6) {
            break;
        }
    }
}
$payload = json_encode([
    'source' => 'NED',
    'radiusArcmin' => $radius,
    'objects' => array_slice($picked, 0, $radius <= 1 ? 6 : 24),
], JSON_UNESCAPED_UNICODE);
if (!is_dir($cacheDir)) {
    mkdir($cacheDir, 0775, true);
}
file_put_contents($cacheFile, $payload);
header('Cache-Control: public, max-age=86400');
echo $payload;

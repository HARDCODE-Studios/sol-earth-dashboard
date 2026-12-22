<?php
header('Content-Type: application/json; charset=utf-8');
$name = trim((string) ($_GET['name'] ?? ''));
$name = preg_replace('/[\x00-\x1F]/', '', $name);
$name = function_exists('mb_substr') ? mb_substr($name, 0, 120) : substr($name, 0, 120);
$ra = filter_var($_GET['ra'] ?? null, FILTER_VALIDATE_FLOAT);
$dec = filter_var($_GET['dec'] ?? null, FILTER_VALIDATE_FLOAT);
if ($name === '' || $ra === false || $dec === false || $ra < 0 || $ra > 360 || $dec < -90 || $dec > 90) {
    http_response_code(400);
    echo '{"error":"out of range"}';
    exit;
}
$legacy = 'https://www.legacysurvey.org/viewer/jpeg-cutout?' . http_build_query([
    'ra' => sprintf('%.5f', $ra),
    'dec' => sprintf('%.5f', $dec),
    'layer' => 'ls-dr10',
    'pixscale' => '0.4',
    'size' => '320',
]);
$legacyPage = 'https://www.legacysurvey.org/viewer?' . http_build_query([
    'ra' => sprintf('%.5f', $ra),
    'dec' => sprintf('%.5f', $dec),
    'layer' => 'ls-dr10',
    'zoom' => '14',
]);
$payload = [
    'kind' => 'legacy',
    'image' => $legacy,
    'fallback' => $legacy,
    'page' => $legacyPage,
    'fallbackPage' => $legacyPage,
    'credit' => 'Legacy Surveys DR10',
];
$token = searchToken($name);
$cacheDir = dirname(__DIR__) . '/data/radio-galaxy/cache/objects';
$cacheFile = $cacheDir . '/' . hash('sha256', $token) . '.json';
if (is_file($cacheFile) && filesize($cacheFile) > 20) {
    $cached = json_decode((string) file_get_contents($cacheFile), true);
    if (is_array($cached) && !empty($cached['image'])) {
        $cached['fallback'] = $legacy;
        $cached['fallbackPage'] = $legacyPage;
        if (($cached['kind'] ?? '') !== 'commons') {
            $cached['image'] = $legacy;
            $cached['page'] = $legacyPage;
        }
        header('Cache-Control: public, max-age=86400');
        echo json_encode($cached, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }
}
$commons = commonsImage($token);
if ($commons) {
    $payload = $commons;
    $payload['fallback'] = $legacy;
    $payload['fallbackPage'] = $legacyPage;
}
if (!is_dir($cacheDir)) {
    mkdir($cacheDir, 0775, true);
}
file_put_contents($cacheFile, json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
header('Cache-Control: public, max-age=86400');
echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

function searchToken($name) {
    if (preg_match('/\b((?:NGC|IC|UGC|PGC|MCG|ESO|Mrk|3C|PKS)\s*\d+[A-Za-z]?)/i', $name, $match)) {
        return preg_replace('/\s+/', ' ', strtoupper($match[1]));
    }
    if (preg_match('/\bM\s*(\d{1,3})\b/', $name, $match)) {
        return 'M' . $match[1];
    }
    $stripped = preg_replace('/^(WISEA|GALEXASC|2MASS|2MASX|NVSS|SUMSS|MRSS|SDSS|APMUKS)\s+/i', '', $name);
    return trim($stripped) !== '' ? trim($stripped) : $name;
}

function commonsImage($token) {
    if ($token === '') {
        return null;
    }
    $url = 'https://commons.wikimedia.org/w/api.php?' . http_build_query([
        'action' => 'query',
        'format' => 'json',
        'generator' => 'search',
        'gsrnamespace' => 6,
        'gsrlimit' => 6,
        'gsrsearch' => 'intitle:"' . $token . '"',
        'prop' => 'imageinfo',
        'iiprop' => 'url|mime|extmetadata',
        'iiurlwidth' => 640,
    ]);
    $context = stream_context_create([
        'http' => [
            'timeout' => 12,
            'follow_location' => 1,
            'header' => "User-Agent: SolEarthDashboard/1.0 (radio-galaxy-explorer; educational)\r\n",
        ],
    ]);
    $body = @file_get_contents($url, false, $context);
    $data = is_string($body) ? json_decode($body, true) : null;
    $pages = $data['query']['pages'] ?? null;
    if (!is_array($pages)) {
        return null;
    }
    $needle = strtolower(preg_replace('/\s+/', '', $token));
    $best = null;
    $bestScore = -1;
    foreach ($pages as $page) {
        $title = (string) ($page['title'] ?? '');
        $flat = strtolower(preg_replace('/[\s_\-]+/', '', $title));
        if ($needle === '' || !str_contains($flat, $needle)) {
            continue;
        }
        if (preg_match('/\b(chart|diagram|map|spectrum|plot|lightcurve|logo|icon|illustration|drawing|graph)\b/i', $title)) {
            continue;
        }
        $info = $page['imageinfo'][0] ?? null;
        if (!is_array($info)) {
            continue;
        }
        $mime = (string) ($info['mime'] ?? '');
        $thumb = (string) ($info['thumburl'] ?? '');
        $allowedHost = str_starts_with($thumb, 'https://upload.wikimedia.org/') || str_starts_with($thumb, 'https://thumb.wikimedia.org/');
        if (!$allowedHost || !in_array($mime, ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/tiff'], true)) {
            continue;
        }
        $meta = $info['extmetadata'] ?? [];
        $artist = trim(preg_replace('/\s+/', ' ', strip_tags((string) ($meta['Artist']['value'] ?? ''))));
        $license = trim(strip_tags((string) ($meta['LicenseShortName']['value'] ?? '')));
        if (strlen($artist) > 90) {
            $artist = substr($artist, 0, 87) . '...';
        }
        $credit = $artist !== '' ? $artist : 'Wikimedia Commons';
        if ($license !== '') {
            $credit .= ' · ' . $license;
        }
        $score = ($mime === 'image/jpeg' || $mime === 'image/png' || $mime === 'image/webp') ? 5 : 1;
        if (preg_match('/annotated|wide-field|wide field|surrounding|sky around/i', $title)) {
            $score -= 3;
        }
        if ($score <= $bestScore) {
            continue;
        }
        $wiki = 'https://commons.wikimedia.org/wiki/' . rawurlencode(str_replace(' ', '_', $title));
        $bestScore = $score;
        $best = [
            'kind' => 'commons',
            'image' => $thumb,
            'page' => $wiki,
            'credit' => $credit,
        ];
    }
    return $best;
}

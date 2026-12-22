<?php
header('Content-Type: application/json; charset=utf-8');

$ra = filter_var($_GET['ra'] ?? null, FILTER_VALIDATE_FLOAT);
$dec = filter_var($_GET['dec'] ?? null, FILTER_VALIDATE_FLOAT);
$id = preg_replace('/\D/', '', (string) ($_GET['id'] ?? ''));
if ($ra === false || $dec === false || $ra < 0 || $ra >= 360 || $dec < -90 || $dec > 90) {
    http_response_code(400);
    echo '{"error":"out of range"}';
    exit;
}

$cacheDir = dirname(__DIR__) . '/data/radio-galaxy/cache/gaia-object';
if (!is_dir($cacheDir)) {
    mkdir($cacheDir, 0775, true);
}
$key = $id !== '' ? $id : sprintf('%.5f_%.5f', $ra, $dec);
$cacheFile = $cacheDir . '/' . $key . '.json';
$cutoutFile = $cacheDir . '/' . $key . '.jpg';

if (isset($_GET['cutout'])) {
    if (!is_file($cutoutFile)) {
        gaia_cutout($ra, $dec, $cutoutFile);
    }
    if (!is_file($cutoutFile)) {
        http_response_code(404);
        header('Content-Type: application/json; charset=utf-8');
        echo '{"error":"no cutout"}';
        exit;
    }
    header('Content-Type: image/jpeg');
    header('Cache-Control: public, max-age=86400');
    readfile($cutoutFile);
    exit;
}

if (is_file($cacheFile) && (time() - filemtime($cacheFile)) < 7 * 86400) {
    header('Cache-Control: public, max-age=3600');
    readfile($cacheFile);
    exit;
}

$match = gaia_simbad($ra, $dec);
$name = $match['name'] ?? '';
$type = $match['type'] ?? '';
$simbad = $match['url'] ?? ('https://simbad.cds.unistra.fr/simbad/sim-coo?Coord=' . rawurlencode($ra . ' ' . $dec) . '&Radius=3&Radius.unit=arcsec');
$wiki = $name !== '' ? gaia_wikipedia($name) : null;
$image = '';
$credit = '';
if ($wiki && gaia_photo_ok($wiki['image'] ?? '')) {
    $image = $wiki['image'];
    $credit = 'Wikipedia';
} elseif ($name !== '') {
    $photo = gaia_commons($name);
    if ($photo) {
        $image = $photo['image'];
        $credit = $photo['credit'];
    }
}
$cutout = '';
if ($image === '') {
    if (gaia_cutout($ra, $dec, $cutoutFile)) {
        $cutout = 'api/gaia_object.php?cutout=1&id=' . rawurlencode($id) . '&ra=' . rawurlencode(sprintf('%.6f', $ra)) . '&dec=' . rawurlencode(sprintf('%.6f', $dec));
    }
}

$payload = [
    'name' => $name,
    'type' => $type,
    'extract' => $wiki['extract'] ?? '',
    'image' => $image,
    'page' => $wiki['page'] ?? '',
    'credit' => $credit !== '' ? $credit : ($cutout !== '' ? 'DSS2 Red' : ''),
    'cutout' => $cutout,
    'simbad' => $simbad,
];
$json = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
file_put_contents($cacheFile, $json);
header('Cache-Control: public, max-age=3600');
echo $json;

function gaia_http($url, $timeout, $form = null)
{
    $ch = curl_init($url);
    $headers = [
        'Accept: application/json',
        'User-Agent: SolEarthDashboard/1.0 (radio-galaxy-explorer; educational)',
    ];
    if ($form !== null) {
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, $form);
        $headers[] = 'Content-Type: application/x-www-form-urlencoded';
    }
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => $timeout,
        CURLOPT_CONNECTTIMEOUT => 8,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_HTTPHEADER => $headers,
    ]);
    $body = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    return [$code, is_string($body) ? $body : ''];
}

function gaia_tap($query)
{
    $form = http_build_query([
        'REQUEST' => 'doQuery',
        'LANG' => 'ADQL',
        'FORMAT' => 'json',
        'QUERY' => $query,
    ]);
    $mirrors = [
        'https://simbad.cfa.harvard.edu/simbad/sim-tap/sync',
        'https://simbad.idia.ac.za/simbad/sim-tap/sync',
        'https://simbad.cds.unistra.fr/simbad/sim-tap/sync',
    ];
    foreach ($mirrors as $url) {
        [$code, $raw] = gaia_http($url, 16, $form);
        $json = json_decode($raw, true);
        if ($code === 200 && is_array($json['data'] ?? null)) {
            return $json;
        }
    }
    return null;
}

function gaia_rows($json)
{
    $columns = [];
    foreach (($json['metadata'] ?? []) as $column) {
        if (isset($column['name'])) {
            $columns[] = $column['name'];
        }
    }
    $records = [];
    foreach (($json['data'] ?? []) as $row) {
        $value = is_array($row) && array_key_exists('value', $row) ? $row['value'] : $row;
        if (!is_array($value)) {
            continue;
        }
        $record = [];
        foreach ($columns as $index => $column) {
            $record[$column] = $value[$index] ?? '';
        }
        $records[] = $record;
    }
    return $records;
}

function gaia_simbad($ra, $dec)
{
    $radius = 3 / 3600;
    $query = sprintf(
        "SELECT TOP 8 oid, main_id, otype, ra, dec FROM basic WHERE CONTAINS(POINT('ICRS', ra, dec), CIRCLE('ICRS', %.6f, %.6f, %.6f)) = 1",
        $ra,
        $dec,
        $radius
    );
    $json = gaia_tap($query);
    if (!$json) {
        return [];
    }
    $best = null;
    $bestScore = INF;
    foreach (gaia_rows($json) as $record) {
        $main = trim(preg_replace('/\s+/', ' ', (string) ($record['main_id'] ?? '')));
        if ($main === '' || !is_numeric($record['ra'] ?? null) || !is_numeric($record['dec'] ?? null)) {
            continue;
        }
        $type = trim((string) ($record['otype'] ?? ''));
        $sep = gaia_sep($ra, $dec, (float) $record['ra'], (float) $record['dec']);
        $star = (bool) preg_match('/\*|Star/i', $type) && !preg_match('/Gal|ClG|Cl\*|Neb|PN|SNR|AGN|QSO|HII/i', $type);
        $score = $sep + ($star ? 0 : 5);
        if ($score < $bestScore) {
            $best = ['oid' => $record['oid'], 'main' => $main, 'type' => $star ? 'Star' : ($type !== '' ? $type : 'Object')];
            $bestScore = $score;
        }
    }
    if (!$best) {
        return [];
    }
    $name = '';
    if (is_numeric($best['oid'])) {
        $names = gaia_tap('SELECT TOP 20 id FROM ident WHERE oidref = ' . (int) $best['oid'] . " AND id LIKE 'NAME %'");
        $picked = '';
        foreach ($names ? gaia_rows($names) : [] as $record) {
            $ident = trim(preg_replace('/\s+/', ' ', (string) ($record['id'] ?? '')));
            if (stripos($ident, 'NAME ') !== 0) {
                continue;
            }
            $label = trim(substr($ident, 5));
            if ($label !== '' && ($picked === '' || strlen($label) < strlen($picked))) {
                $picked = $label;
            }
        }
        $name = $picked;
    }
    if ($name === '' && !preg_match('/^(Gaia|2MASS|WISE|GALEX|\*)/i', $best['main'])) {
        $name = $best['main'];
    }
    return [
        'name' => $name,
        'type' => $best['type'],
        'url' => 'https://simbad.cfa.harvard.edu/simbad/sim-id?Ident=' . rawurlencode($best['main']),
    ];
}

function gaia_sep($ra1, $dec1, $ra2, $dec2)
{
    $r = M_PI / 180;
    $a = sin(($dec2 - $dec1) * $r / 2) ** 2 + cos($dec1 * $r) * cos($dec2 * $r) * sin(($ra2 - $ra1) * $r / 2) ** 2;
    return 2 * asin(min(1, sqrt($a))) / $r * 3600;
}

function gaia_wikipedia($name)
{
    $title = gaia_wiki_title($name);
    if ($title === '') {
        return null;
    }
    $summary = gaia_wiki_summary($title);
    if ($summary) {
        return $summary;
    }
    $url = 'https://en.wikipedia.org/w/api.php?' . http_build_query([
        'action' => 'query',
        'list' => 'search',
        'srsearch' => $title,
        'srlimit' => 4,
        'srnamespace' => 0,
        'format' => 'json',
    ]);
    [$code, $raw] = gaia_http($url, 12);
    $hits = json_decode($raw, true)['query']['search'] ?? null;
    if ($code !== 200 || !is_array($hits)) {
        return null;
    }
    $needle = strtolower(preg_replace('/[^a-z0-9]+/', '', $title));
    foreach ($hits as $hit) {
        $found = (string) ($hit['title'] ?? '');
        $flat = strtolower(preg_replace('/[^a-z0-9]+/', '', $found));
        $matched = $needle !== '' && (str_contains($flat, $needle) || str_contains($needle, $flat));
        if (!$matched && preg_match('/\d+/', $title, $digits)) {
            $matched = str_contains($found, $digits[0]);
        }
        if (!$matched) {
            continue;
        }
        $summary = gaia_wiki_summary($found);
        if ($summary) {
            return $summary;
        }
    }
    return null;
}

function gaia_wiki_title($name)
{
    $name = trim(preg_replace('/^(NAME|V\*|Cl\*|EM\*|R\*)\s+/i', '', $name));
    $name = trim($name, "* \t");
    if ($name === '' || preg_match('/^(Gaia|2MASS|WISE)/i', $name)) {
        return '';
    }
    return $name;
}

function gaia_wiki_summary($title)
{
    $url = 'https://en.wikipedia.org/api/rest_v1/page/summary/' . rawurlencode(str_replace(' ', '_', $title));
    [$code, $raw] = gaia_http($url, 12);
    $data = json_decode($raw, true);
    if ($code !== 200 || !is_array($data) || ($data['type'] ?? '') === 'disambiguation') {
        return null;
    }
    $extract = trim((string) ($data['extract'] ?? ''));
    if ($extract === '') {
        return null;
    }
    if (strlen($extract) > 420) {
        $cut = substr($extract, 0, 420);
        $stop = strrpos($cut, '. ');
        $extract = $stop > 180 ? substr($cut, 0, $stop + 1) : rtrim($cut) . '...';
    }
    $thumb = (string) ($data['thumbnail']['source'] ?? '');
    $page = (string) ($data['content_urls']['desktop']['page'] ?? '');
    return [
        'extract' => $extract,
        'image' => $thumb,
        'page' => $page,
    ];
}

function gaia_photo_ok($url)
{
    if (!is_string($url) || $url === '') {
        return false;
    }
    if (preg_match('/\.(svg|gif)(\?|$)/i', $url)) {
        return false;
    }
    if (preg_match('/(chart|diagram|map|spectrum|plot|lightcurve|logo|icon|illustration|drawing|graph|constellation)/i', $url)) {
        return false;
    }
    return (bool) preg_match('/\.(jpe?g|png|webp)(\?|$)/i', $url);
}

function gaia_commons($name)
{
    $url = 'https://commons.wikimedia.org/w/api.php?' . http_build_query([
        'action' => 'query',
        'format' => 'json',
        'generator' => 'search',
        'gsrnamespace' => 6,
        'gsrlimit' => 8,
        'gsrsearch' => 'intitle:"' . $name . '"',
        'prop' => 'imageinfo',
        'iiprop' => 'url|mime|extmetadata',
        'iiurlwidth' => 640,
    ]);
    [$code, $raw] = gaia_http($url, 12);
    $pages = json_decode($raw, true)['query']['pages'] ?? null;
    if ($code !== 200 || !is_array($pages)) {
        return null;
    }
    $needle = strtolower(preg_replace('/[^a-z0-9]+/', '', $name));
    $best = null;
    $bestScore = -1;
    foreach ($pages as $page) {
        $title = (string) ($page['title'] ?? '');
        $flat = strtolower(preg_replace('/[^a-z0-9]+/', '', $title));
        if ($needle === '' || !str_contains($flat, $needle)) {
            continue;
        }
        if (preg_match('/\b(chart|diagram|map|spectrum|plot|lightcurve|logo|icon|illustration|drawing|graph|constellation)\b/i', $title)) {
            continue;
        }
        $info = $page['imageinfo'][0] ?? null;
        $thumb = is_array($info) ? (string) ($info['thumburl'] ?? '') : '';
        $mime = is_array($info) ? (string) ($info['mime'] ?? '') : '';
        if (!gaia_photo_ok($thumb) || !in_array($mime, ['image/jpeg', 'image/png', 'image/webp'], true)) {
            continue;
        }
        $score = 5;
        if (preg_match('/annotated|wide-field|wide field|surrounding|sky around/i', $title)) {
            $score -= 3;
        }
        if ($score <= $bestScore) {
            continue;
        }
        $artist = trim(preg_replace('/\s+/', ' ', strip_tags((string) ($info['extmetadata']['Artist']['value'] ?? ''))));
        if (strlen($artist) > 80) {
            $artist = substr($artist, 0, 77) . '...';
        }
        $bestScore = $score;
        $best = [
            'image' => $thumb,
            'credit' => $artist !== '' ? $artist : 'Wikimedia Commons',
        ];
    }
    return $best;
}

function gaia_cutout($ra, $dec, $file)
{
    if (is_file($file) && filesize($file) > 800) {
        return true;
    }
    $url = 'https://skyview.gsfc.nasa.gov/current/cgi/runquery.pl?' . http_build_query([
        'Survey' => 'DSS2 Red',
        'position' => sprintf('%.5f,%.5f', $ra, $dec),
        'coordinates' => 'J2000',
        'projection' => 'Tan',
        'pixels' => 320,
        'size' => 0.03,
        'Return' => 'JPEG',
    ]);
    [$code, $raw] = gaia_http($url, 20);
    if ($code !== 200 || strlen($raw) < 800 || substr($raw, 0, 2) !== "\xFF\xD8") {
        return false;
    }
    file_put_contents($file, $raw);
    return true;
}

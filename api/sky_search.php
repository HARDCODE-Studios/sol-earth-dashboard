<?php
/**
 * Live sky-name resolver for Sky Chart search.
 * Resolves unmatched queries through SIMBAD TAP and CDS Sesame.
 */
header('Content-Type: application/json; charset=utf-8');

$q = trim((string) ($_GET['q'] ?? ''));
$q = preg_replace('/[\x00-\x1F]/', '', $q);
$q = function_exists('mb_substr') ? mb_substr($q, 0, 80) : substr($q, 0, 80);
if ($q === '' || strlen($q) < 2) {
    echo json_encode(['ok' => true, 'results' => []]);
    exit;
}

$cacheDir = dirname(__DIR__) . '/data/constellations/cache';
if (!is_dir($cacheDir)) {
    mkdir($cacheDir, 0775, true);
}
$cacheFile = $cacheDir . '/search_' . hash('sha256', strtolower($q)) . '.json';
if (is_file($cacheFile) && (time() - filemtime($cacheFile)) < 7 * 86400) {
    $cached = json_decode((string) file_get_contents($cacheFile), true);
    if (is_array($cached) && !empty($cached['results'])) {
        header('Cache-Control: public, max-age=3600');
        echo json_encode($cached, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }
}

$aliases = sky_search_aliases($q);
$results = [];
$seen = [];

foreach ($aliases as $alias) {
    foreach (sky_search_sesame($alias) as $row) {
        $key = strtolower($row['id'] . '|' . sprintf('%.4f|%.4f', $row['ra'], $row['dec']));
        if (isset($seen[$key])) {
            continue;
        }
        $seen[$key] = true;
        $results[] = $row;
    }
}

if (count($results) < 4) {
    foreach (sky_search_simbad($aliases) as $row) {
        $key = strtolower($row['id'] . '|' . sprintf('%.4f|%.4f', $row['ra'], $row['dec']));
        if (isset($seen[$key])) {
            continue;
        }
        $seen[$key] = true;
        $results[] = $row;
    }
}

$payload = ['ok' => true, 'query' => $q, 'results' => array_slice($results, 0, 12)];
$json = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
if ($results) {
    file_put_contents($cacheFile, $json);
}
header('Cache-Control: public, max-age=1800');
echo $json;

function sky_search_aliases($q)
{
    $aliases = [$q];
    $compact = preg_replace('/\s+/', '', $q);
    if ($compact !== '' && strcasecmp($compact, $q) !== 0) {
        $aliases[] = $compact;
    }
    if (preg_match('/^j\s*(\d{4})\s*([a-z])?$/i', $q, $m) || preg_match('/^j(\d{4})([a-z])?$/i', $compact, $m)) {
        $letter = isset($m[2]) ? strtolower($m[2]) : '';
        $aliases[] = 'J' . $m[1] . $letter;
        $aliases[] = '[KLK2015] J' . $m[1] . $letter;
        $aliases[] = '1SWASP J' . $m[1];
        if ($letter !== '') {
            $aliases[] = 'J' . $m[1] . ' ' . strtoupper($letter);
        }
    }
    if (preg_match('/^m\s*(\d{1,3})$/i', $compact, $m)) {
        $aliases[] = 'M ' . $m[1];
        $aliases[] = 'M' . $m[1];
    }
    $out = [];
    foreach ($aliases as $alias) {
        $alias = trim($alias);
        if ($alias !== '' && !in_array($alias, $out, true)) {
            $out[] = $alias;
        }
    }
    return $out;
}

function sky_search_http($url, $timeout = 10, $postForm = null)
{
    $ch = curl_init($url);
    $headers = [
        'Accept: application/json, text/plain;q=0.8',
        'User-Agent: SolEarthDashboard/1.0 (sky-chart; educational)',
    ];
    if ($postForm !== null) {
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, $postForm);
        $headers[] = 'Content-Type: application/x-www-form-urlencoded';
    }
    $opts = [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => $timeout,
        CURLOPT_CONNECTTIMEOUT => 6,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_HTTPHEADER => $headers,
    ];
    curl_setopt_array($ch, $opts);
    $body = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err = curl_error($ch);
    if (($body === false || $code === 0) && stripos($err, 'SSL') !== false) {
        curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
        curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, 0);
        $body = curl_exec($ch);
        $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    }
    curl_close($ch);
    return [$code, is_string($body) ? $body : ''];
}

function sky_search_kind($otype)
{
    $t = strtolower((string) $otype);
    if ($t === '' || str_contains($t, '*') || str_contains($t, 'star') || str_contains($t, 'y*o') || str_contains($t, 'pl?') || str_contains($t, 'bd')) {
        return 'star';
    }
    return 'dso';
}

function sky_search_sesame($name)
{
    $url = 'https://cds.unistra.fr/cgi-bin/nph-sesame/-oI/SNVA?' . rawurlencode($name);
    [$code, $raw] = sky_search_http($url, 8);
    if ($code !== 200 || $raw === '' || str_contains($raw, 'catalogue name is unknown') || str_contains($raw, 'not correctly written')) {
        return [];
    }
    if (!preg_match('/%J\s+([0-9.+-]+)\s+([0-9.+-]+)/', $raw, $m)) {
        return [];
    }
    $id = $name;
    if (preg_match('/^#\s+(.+?)\s+#/m', $raw, $hm)) {
        $id = trim($hm[1]);
    }
    $otype = '';
    if (preg_match('/%C\.0\s+(\S+)/', $raw, $cm)) {
        $otype = $cm[1];
    }
    $mag = null;
    if (preg_match('/%M\.V\s+([0-9.+-]+)/', $raw, $mm)) {
        $mag = (float) $mm[1];
    }
    return [[
        'id' => $id,
        'name' => $id,
        'ra' => (float) $m[1],
        'dec' => (float) $m[2],
        'mag' => $mag,
        'otype' => $otype,
        'kind' => sky_search_kind($otype),
        'source' => 'Sesame',
    ]];
}

function sky_search_simbad($aliases)
{
    $safe = [];
    foreach ($aliases as $alias) {
        $clean = preg_replace("/[^A-Za-z0-9 \-\+\.\[\]\*]/", '', $alias);
        if ($clean !== '') {
            $safe[] = $clean;
        }
    }
    if (!$safe) {
        return [];
    }

    $likes = [];
    foreach ($safe as $alias) {
        $token = preg_replace('/\s+/', '%', $alias);
        if (strlen(str_replace('%', '', $token)) >= 8) {
            $likes[] = "i.id LIKE '%" . str_replace("'", "''", $token) . "%'";
        }
    }
    $inList = implode(',', array_map(fn($s) => "'" . str_replace("'", "''", $s) . "'", $safe));
    $where = "i.id IN ($inList)";
    if ($likes) {
        $where .= ' OR ' . implode(' OR ', array_slice($likes, 0, 4));
    }
    $query = "SELECT TOP 12 b.main_id, b.otype, b.ra, b.dec, f.V AS vmag " .
        "FROM ident AS i JOIN basic AS b ON i.oidref = b.oid " .
        "LEFT JOIN allfluxes AS f ON f.oidref = b.oid WHERE $where";

    $form = http_build_query([
        'REQUEST' => 'doQuery',
        'LANG' => 'ADQL',
        'FORMAT' => 'json',
        'QUERY' => $query,
    ]);
    $mirrors = [
        'https://simbad.cfa.harvard.edu/simbad/sim-tap/sync',
        'https://simbad.cds.unistra.fr/simbad/sim-tap/sync',
        'https://simbad.idia.ac.za/simbad/sim-tap/sync',
    ];
    $json = null;
    foreach ($mirrors as $url) {
        [$code, $raw] = sky_search_http($url, 12, $form);
        $decoded = json_decode($raw, true);
        if ($code === 200 && is_array($decoded['data'] ?? null)) {
            $json = $decoded;
            break;
        }
    }
    if (!$json) {
        return [];
    }

    $cols = [];
    foreach (($json['metadata'] ?? []) as $col) {
        $cols[] = $col['name'] ?? '';
    }
    $out = [];
    $seen = [];
    foreach ($json['data'] as $row) {
        if (!is_array($row)) {
            continue;
        }
        $rec = [];
        foreach ($cols as $i => $colName) {
            $rec[$colName] = $row[$i] ?? null;
        }
        if (!is_numeric($rec['ra'] ?? null) || !is_numeric($rec['dec'] ?? null)) {
            continue;
        }
        $id = (string) ($rec['main_id'] ?? '');
        if ($id === '' || isset($seen[$id])) {
            continue;
        }
        $seen[$id] = true;
        $mag = is_numeric($rec['vmag'] ?? null) ? (float) $rec['vmag'] : null;
        $otype = (string) ($rec['otype'] ?? '');
        $out[] = [
            'id' => $id,
            'name' => $id,
            'ra' => (float) $rec['ra'],
            'dec' => (float) $rec['dec'],
            'mag' => $mag,
            'otype' => $otype,
            'kind' => sky_search_kind($otype),
            'source' => 'SIMBAD',
        ];
    }
    return $out;
}

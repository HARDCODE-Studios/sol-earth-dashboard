<?php
header('Content-Type: application/json; charset=utf-8');

$ra = filter_var($_GET['ra'] ?? null, FILTER_VALIDATE_FLOAT);
$dec = filter_var($_GET['dec'] ?? null, FILTER_VALIDATE_FLOAT);
if ($ra === false || $dec === false || $ra < 0 || $ra >= 360 || $dec < -90 || $dec > 90) {
    http_response_code(400);
    echo '{"error":"out of range"}';
    exit;
}
$radius = filter_var($_GET['radius'] ?? 10, FILTER_VALIDATE_FLOAT);
if ($radius === false) {
    $radius = 10;
}
$radius = max(3, min(30, $radius));

$cacheDir = dirname(__DIR__) . '/data/radio-galaxy/cache/field';
$cacheFile = $cacheDir . '/' . hash('sha256', sprintf('%.3f %.3f %.0f', $ra, $dec, $radius)) . '.json';
if (is_file($cacheFile) && (time() - filemtime($cacheFile)) < 6 * 3600) {
    header('Cache-Control: public, max-age=3600');
    readfile($cacheFile);
    exit;
}

$gaiaRadius = $radius / 60;
$gaiaQuery = sprintf(
    "SELECT TOP 40 source_id, ra, dec, phot_g_mean_mag, parallax FROM gaiadr4.gaia_source WHERE phot_g_mean_mag IS NOT NULL AND 1=CONTAINS(POINT('ICRS', ra, dec), CIRCLE('ICRS', %.6f, %.6f, %.5f)) ORDER BY phot_g_mean_mag",
    $ra,
    $dec,
    $gaiaRadius
);
$gaiaUrl = 'https://gea.esac.esa.int/tap-server/tap/sync?REQUEST=doQuery&LANG=ADQL&FORMAT=json&QUERY=' . rawurlencode($gaiaQuery);
$romanBody = json_encode([
    'target' => [sprintf('%.6f %.6f', $ra, $dec)],
    'radius' => $radius,
    'radius_units' => 'arcminutes',
    'limit' => 40,
    'skip_count' => true,
    'select_cols' => ['fileSetName', 'program', 'optical_element', 'productLevel', 'detector', 's_region'],
    'conditions' => [['program_category' => 'COM']],
]);

$roman = curl_handle('https://mast.stsci.edu/search/roman/api/v0.1/search', $romanBody, 28);
$gaia = curl_handle($gaiaUrl, null, 22);
$mh = curl_multi_init();
curl_multi_add_handle($mh, $roman);
curl_multi_add_handle($mh, $gaia);
do {
    $status = curl_multi_exec($mh, $running);
    if ($running) {
        curl_multi_select($mh, 1.0);
    }
} while ($running && $status === CURLM_OK);
$romanRaw = curl_multi_getcontent($roman);
$gaiaRaw = curl_multi_getcontent($gaia);
$romanCode = curl_getinfo($roman, CURLINFO_HTTP_CODE);
$gaiaCode = curl_getinfo($gaia, CURLINFO_HTTP_CODE);
curl_multi_remove_handle($mh, $roman);
curl_multi_remove_handle($mh, $gaia);
curl_multi_close($mh);

$products = [];
$romanError = null;
$romanJson = json_decode($romanRaw ?: '', true);
$rows = is_array($romanJson['results'] ?? null) ? $romanJson['results'] : null;
if ($romanCode !== 200 || $rows === null) {
    $romanError = 'MAST did not answer';
} else {
    $seen = [];
    foreach ($rows as $row) {
        if (!is_array($row)) {
            continue;
        }
        $name = trim((string) ($row['fileSetName'] ?? ''));
        $polygon = roman_polygon($row['s_region'] ?? '');
        if ($name === '' || $polygon === null || isset($seen[$name])) {
            continue;
        }
        $seen[$name] = true;
        $detector = trim((string) ($row['detector'] ?? ''));
        $products[] = [
            'name' => $name,
            'program' => (int) ($row['program'] ?? 0),
            'filter' => trim((string) ($row['optical_element'] ?? '')),
            'level' => trim((string) ($row['productLevel'] ?? '')),
            'detector' => $detector,
            'sep' => isset($row['ang_sep']) && is_numeric($row['ang_sep']) ? (float) $row['ang_sep'] : null,
            'polygon' => $polygon,
        ];
    }
    $skycells = array_values(array_filter($products, function ($item) {
        return $item['detector'] === '';
    }));
    $products = $skycells ?: $products;
    usort($products, function ($a, $b) {
        return ($a['sep'] ?? 99) <=> ($b['sep'] ?? 99);
    });
    $products = array_slice($products, 0, 16);
    foreach ($products as &$item) {
        unset($item['detector'], $item['sep']);
    }
    unset($item);
}

$stars = [];
$gaiaError = null;
$gaiaJson = json_decode($gaiaRaw ?: '', true, 512, JSON_BIGINT_AS_STRING);
$gaiaRows = is_array($gaiaJson['data'] ?? null) ? $gaiaJson['data'] : null;
$names = [];
foreach (($gaiaJson['metadata'] ?? []) as $column) {
    if (isset($column['name'])) {
        $names[] = $column['name'];
    }
}
if ($gaiaCode !== 200 || $gaiaRows === null || !$names) {
    $gaiaError = 'Gaia did not answer';
} else {
    foreach ($gaiaRows as $row) {
        $value = $row['value'] ?? $row;
        if (!is_array($value)) {
            continue;
        }
        $record = [];
        foreach ($names as $index => $name) {
            $record[$name] = $value[$index] ?? null;
        }
        if (!is_numeric($record['ra'] ?? null) || !is_numeric($record['dec'] ?? null) || !is_numeric($record['phot_g_mean_mag'] ?? null)) {
            continue;
        }
        $stars[] = [
            'id' => (string) $record['source_id'],
            'ra' => (float) $record['ra'],
            'dec' => (float) $record['dec'],
            'g' => round((float) $record['phot_g_mean_mag'], 2),
            'parallax' => is_numeric($record['parallax'] ?? null) ? round((float) $record['parallax'], 3) : null,
        ];
    }
}

if ($romanError && $gaiaError) {
    http_response_code(502);
    echo json_encode(['error' => 'Roman and Gaia did not answer']);
    exit;
}

$payload = [
    'ra' => $ra,
    'dec' => $dec,
    'radiusArcmin' => $radius,
    'roman' => [
        'products' => $products,
        'error' => $romanError,
        'search' => 'https://mast.stsci.edu/search/#/roman',
    ],
    'gaia' => [
        'release' => 'DR4',
        'sources' => $stars,
        'error' => $gaiaError,
        'archive' => 'https://gea.esac.esa.int/archive/',
    ],
];
$json = json_encode($payload, JSON_UNESCAPED_SLASHES);
if (!$romanError && !$gaiaError) {
    if (!is_dir($cacheDir)) {
        mkdir($cacheDir, 0775, true);
    }
    file_put_contents($cacheFile, $json);
}
header('Cache-Control: public, max-age=600');
echo $json;

function roman_polygon($stcs)
{
    if (!is_string($stcs) || !preg_match('/POLYGON\s+ICRS\s+(.+)$/i', trim($stcs), $match)) {
        return null;
    }
    $nums = preg_split('/\s+/', trim($match[1]));
    $points = [];
    for ($i = 0; $i + 1 < count($nums); $i += 2) {
        if (!is_numeric($nums[$i]) || !is_numeric($nums[$i + 1])) {
            return null;
        }
        $points[] = [round((float) $nums[$i], 6), round((float) $nums[$i + 1], 6)];
    }
    return count($points) >= 3 ? $points : null;
}

function curl_handle($url, $body, $timeout)
{
    $ch = curl_init($url);
    $headers = ['Accept: application/json', 'User-Agent: sol-geo-radio-galaxy'];
    if ($body !== null) {
        $headers[] = 'Content-Type: application/json';
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
    }
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => $timeout,
        CURLOPT_CONNECTTIMEOUT => 8,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_HTTPHEADER => $headers,
    ]);
    return $ch;
}

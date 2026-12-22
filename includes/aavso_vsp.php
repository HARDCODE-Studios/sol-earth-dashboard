<?php
/**
 * AAVSO Variable Star Plotter (VSP) REST client.
 * Public API: https://www.aavso.org/api-vsp
 */

function aavsoVspBase() {
    return rtrim(getConfig('aavso_vsp_base') ?: 'https://apps.aavso.org', '/');
}

function aavsoSexagesimalToDeg($value, $isRa) {
    $value = trim((string) $value);
    if ($value === '') {
        return null;
    }
    if (is_numeric($value)) {
        $n = (float) $value;
        return $isRa ? $n : $n;
    }
    $sign = 1;
    if ($value[0] === '-' || $value[0] === '+') {
        $sign = $value[0] === '-' ? -1 : 1;
        $value = substr($value, 1);
    }
    $parts = array_map('floatval', explode(':', $value));
    if (count($parts) < 2) {
        return null;
    }
    $deg = $parts[0] + ($parts[1] / 60);
    if (isset($parts[2])) {
        $deg += ($parts[2] / 3600);
    }
    if (!$isRa) {
        $deg *= $sign;
    }
    return $isRa ? ($deg * 15) : $deg;
}

function aavsoVspBandMag($bands, $band = 'V') {
    if (!is_array($bands)) {
        return null;
    }
    foreach ($bands as $row) {
        if (($row['band'] ?? '') === $band && isset($row['mag']) && is_numeric($row['mag'])) {
            return [
                'mag' => (float) $row['mag'],
                'error' => isset($row['error']) && is_numeric($row['error']) ? (float) $row['error'] : null,
            ];
        }
    }
    return null;
}

function aavsoVspNormalizeStar($row) {
    $ra = aavsoSexagesimalToDeg($row['ra'] ?? '', true);
    $dec = aavsoSexagesimalToDeg($row['dec'] ?? '', false);
    if ($ra === null && isset($row['ra']) && is_numeric($row['ra'])) {
        $ra = (float) $row['ra'];
    }
    if ($dec === null && isset($row['dec']) && is_numeric($row['dec'])) {
        $dec = (float) $row['dec'];
    }
    $v = aavsoVspBandMag($row['bands'] ?? [], 'V');
    return [
        'auid' => $row['auid'] ?? '',
        'label' => isset($row['label']) ? (string) $row['label'] : '',
        'ra' => $ra,
        'dec' => $dec,
        'vmag' => $v ? $v['mag'] : null,
        'verror' => $v ? $v['error'] : null,
        'comments' => trim((string) ($row['comments'] ?? '')),
        'bands' => $row['bands'] ?? [],
    ];
}

function aavsoVspRequest($query, $cacheSeconds = 86400) {
    $base = aavsoVspBase();
    $query['format'] = 'json';
    $url = $base . '/vsp/api/chart/?' . http_build_query($query);

    $cacheDir = __DIR__ . '/../data/cache/vsp';
    if (!is_dir($cacheDir)) {
        mkdir($cacheDir, 0755, true);
    }
    $cacheFile = $cacheDir . '/' . hash('sha256', $url) . '.json';
    if ($cacheSeconds > 0 && is_file($cacheFile) && (time() - filemtime($cacheFile)) < $cacheSeconds) {
        $cached = json_decode((string) file_get_contents($cacheFile), true);
        if (is_array($cached)) {
            $cached['cached'] = true;
            return ['ok' => true, 'data' => $cached, 'cached' => true];
        }
    }

    $context = stream_context_create(['http' => ['timeout' => 45, 'follow_location' => 1]]);
    $body = @file_get_contents($url, false, $context);
    if ($body === false) {
        return ['ok' => false, 'error' => 'VSP chart request failed'];
    }
    $data = json_decode($body, true);
    if (!is_array($data) || empty($data['chartid'])) {
        return ['ok' => false, 'error' => 'VSP did not return a chart'];
    }
    file_put_contents($cacheFile, $body);
    return ['ok' => true, 'data' => $data, 'cached' => false];
}

function aavsoVspChartById($chartId) {
    $chartId = preg_replace('/[^A-Za-z0-9]/', '', (string) $chartId);
    if ($chartId === '' || strlen($chartId) > 24) {
        return ['ok' => false, 'error' => 'Invalid chart ID'];
    }
    $base = aavsoVspBase();
    $url = $base . '/vsp/api/chart/' . rawurlencode($chartId) . '/?format=json';
    $cacheDir = __DIR__ . '/../data/cache/vsp';
    if (!is_dir($cacheDir)) {
        mkdir($cacheDir, 0755, true);
    }
    $cacheFile = $cacheDir . '/id-' . hash('sha256', $chartId) . '.json';
    if (is_file($cacheFile) && (time() - filemtime($cacheFile)) < 86400 * 7) {
        $cached = json_decode((string) file_get_contents($cacheFile), true);
        if (is_array($cached)) {
            return ['ok' => true, 'data' => $cached, 'cached' => true];
        }
    }
    $context = stream_context_create(['http' => ['timeout' => 45, 'follow_location' => 1]]);
    $body = @file_get_contents($url, false, $context);
    if ($body === false) {
        return ['ok' => false, 'error' => 'VSP chart lookup failed'];
    }
    $data = json_decode($body, true);
    if (!is_array($data) || empty($data['chartid'])) {
        return ['ok' => false, 'error' => 'Chart ID not found on VSP'];
    }
    file_put_contents($cacheFile, $body);
    return ['ok' => true, 'data' => $data, 'cached' => false];
}

function aavsoVspPayload($raw) {
    $targetRa = aavsoSexagesimalToDeg($raw['ra'] ?? '', true);
    $targetDec = aavsoSexagesimalToDeg($raw['dec'] ?? '', false);
    if ($targetRa === null && isset($raw['ra']) && is_numeric($raw['ra'])) {
        $targetRa = (float) $raw['ra'];
    }
    if ($targetDec === null && isset($raw['dec']) && is_numeric($raw['dec'])) {
        $targetDec = (float) $raw['dec'];
    }
    $comps = [];
    foreach ($raw['photometry'] ?? [] as $row) {
        $star = aavsoVspNormalizeStar($row);
        if ($star['ra'] === null || $star['dec'] === null || $star['label'] === '') {
            continue;
        }
        $comps[] = $star;
    }
    usort($comps, function ($a, $b) {
        $va = $a['vmag'] ?? 99;
        $vb = $b['vmag'] ?? 99;
        if ($va === $vb) {
            return strcmp($a['label'], $b['label']);
        }
        return $va <=> $vb;
    });
    $imageUri = (string) ($raw['image_uri'] ?? '');
    if ($imageUri !== '' && strpos($imageUri, 'http') !== 0) {
        $imageUri = aavsoVspBase() . $imageUri;
    }
    return [
        'chartid' => $raw['chartid'] ?? '',
        'star' => $raw['star'] ?? '',
        'auid' => $raw['auid'] ?? '',
        'fov_arcmin' => isset($raw['fov']) ? (float) $raw['fov'] : null,
        'maglimit' => isset($raw['maglimit']) ? (float) $raw['maglimit'] : null,
        'image_uri' => $imageUri,
        'target' => [
            'name' => $raw['star'] ?? '',
            'auid' => $raw['auid'] ?? '',
            'ra' => $targetRa,
            'dec' => $targetDec,
        ],
        'comparison' => $comps,
        'vsp_url' => aavsoVspBase() . '/vsp/chart/?star=' . rawurlencode((string) ($raw['star'] ?? ''))
            . '&fov=' . rawurlencode((string) ($raw['fov'] ?? 30))
            . '&maglimit=' . rawurlencode((string) ($raw['maglimit'] ?? 14)),
    ];
}

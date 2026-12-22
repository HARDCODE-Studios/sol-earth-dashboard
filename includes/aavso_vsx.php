<?php
/**
 * VSX cone search for variable stars near a chart field.
 */

function aavsoVsxFirstNames() {
    return [
        'bet Lyr', 'bet Per', 'del Cep', 'eta Aql',
        'W Sgr', 'kap Pav', 'bet Dor', 'V Pup', 'V Puppis',
    ];
}

function aavsoVsxFilterNamed($name) {
    $name = trim((string) $name);
    if ($name === '') {
        return false;
    }
    if (preg_match('/^(Gaia|ZTF|AT\s|ASASSN|VSX J|GSC|2MASS|USNO|TYC|SDSS|PS1|Pan-STARRS|MLS|MASTER OT|PGIR)/i', $name)) {
        return false;
    }
    if (preg_match('/^J\d{4}/', $name)) {
        return false;
    }
    return true;
}

function aavsoVsxRequest($url, $cacheSeconds = 86400) {
    $cacheDir = __DIR__ . '/../data/cache/vsx';
    if (!is_dir($cacheDir)) {
        mkdir($cacheDir, 0755, true);
    }
    $cacheFile = $cacheDir . '/' . hash('sha256', $url) . '.json';
    if ($cacheSeconds > 0 && is_file($cacheFile) && (time() - filemtime($cacheFile)) < $cacheSeconds) {
        $cached = json_decode((string) file_get_contents($cacheFile), true);
        if (is_array($cached)) {
            return ['ok' => true, 'data' => $cached, 'cached' => true];
        }
    }
    $context = stream_context_create(['http' => ['timeout' => 45, 'follow_location' => 1]]);
    $body = @file_get_contents($url, false, $context);
    if ($body === false) {
        return ['ok' => false, 'error' => 'VSX request failed'];
    }
    $data = json_decode($body, true);
    if (!is_array($data)) {
        return ['ok' => false, 'error' => 'VSX returned invalid JSON'];
    }
    file_put_contents($cacheFile, $body);
    return ['ok' => true, 'data' => $data, 'cached' => false];
}

function aavsoVsxObject($ident) {
    $url = 'https://vsx.aavso.org/index.php?view=api.object&format=json&ident=' . rawurlencode($ident);
    $result = aavsoVsxRequest($url, 86400 * 30);
    if (!$result['ok']) {
        return null;
    }
    $obj = $result['data']['VSXObject'] ?? null;
    if (!is_array($obj)) {
        return null;
    }
    return aavsoVsxNormalizeObject($obj);
}

function aavsoVsxNormalizeObject($obj) {
    return [
        'name' => $obj['Name'] ?? '',
        'auid' => $obj['AUID'] ?? '',
        'ra' => isset($obj['RA2000']) ? (float) $obj['RA2000'] : null,
        'dec' => isset($obj['Declination2000']) ? (float) $obj['Declination2000'] : null,
        'type' => $obj['VariabilityType'] ?? '',
        'maxmag' => $obj['MaxMag'] ?? '',
        'minmag' => $obj['MinMag'] ?? '',
        'period' => $obj['Period'] ?? '',
        'category' => $obj['Category'] ?? '',
        'oid' => $obj['OID'] ?? '',
        'constellation' => $obj['Constellation'] ?? '',
        'spectral' => $obj['SpectralType'] ?? '',
        'epoch' => $obj['Epoch'] ?? '',
    ];
}

function aavsoVsxList($ra, $dec, $radiusDeg, $limit = 120) {
    $url = 'https://vsx.aavso.org/index.php?view=api.list&format=json&ra=' . rawurlencode((string) $ra)
        . '&dec=' . rawurlencode((string) $dec)
        . '&radius=' . rawurlencode((string) $radiusDeg);
    $result = aavsoVsxRequest($url, 3600);
    if (!$result['ok']) {
        return $result;
    }
    $raw = $result['data']['VSXObjects']['VSXObject'] ?? [];
    if (isset($raw['Name'])) {
        $raw = [$raw];
    }
    $rows = [];
    foreach ($raw as $obj) {
        if (!is_array($obj)) {
            continue;
        }
        $rows[] = aavsoVsxNormalizeObject($obj);
    }
    if (count($rows) > $limit) {
        $rows = array_slice($rows, 0, $limit);
    }
    return ['ok' => true, 'stars' => $rows, 'cached' => !empty($result['cached'])];
}

function aavsoVsxFirstPositions() {
    $cacheDir = __DIR__ . '/../data/cache/vsx';
    $cacheFile = $cacheDir . '/first-targets.json';
    if (is_file($cacheFile) && (time() - filemtime($cacheFile)) < 86400 * 30) {
        $cached = json_decode((string) file_get_contents($cacheFile), true);
        if (is_array($cached)) {
            return ['ok' => true, 'stars' => $cached, 'cached' => true];
        }
    }
    $stars = [];
    foreach (aavsoVsxFirstNames() as $name) {
        $row = aavsoVsxObject($name);
        if ($row && $row['ra'] != null) {
            $row['firstTarget'] = true;
            $stars[] = $row;
        }
    }
    if (!is_dir($cacheDir)) {
        mkdir($cacheDir, 0755, true);
    }
    file_put_contents($cacheFile, json_encode($stars));
    return ['ok' => true, 'stars' => $stars, 'cached' => false];
}

function aavsoVsxInRadius($star, $ra, $dec, $radiusDeg) {
    if ($star['ra'] === null || $star['dec'] === null) {
        return false;
    }
    $rad = M_PI / 180;
    $a = sin(($star['dec'] - $dec) * $rad / 2) ** 2
        + cos($dec * $rad) * cos($star['dec'] * $rad) * sin(($star['ra'] - $ra) * $rad / 2) ** 2;
    $dist = 2 * asin(min(1, sqrt($a))) / $rad;
    return $dist <= $radiusDeg;
}

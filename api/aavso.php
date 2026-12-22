<?php
header('Content-Type: application/json');
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/aavso.php';

$action = $_GET['action'] ?? 'overview';

function aavsoMapPoints($rows) {
    $bands = aavsoBands();
    $points = [];
    foreach ($rows as $row) {
        $band = (string) ($row['band'] ?? '');
        $points[] = [
            'jd' => isset($row['jd_dbl']) ? (float) $row['jd_dbl'] : null,
            'when' => aavsoJdToIso($row['jd_dbl'] ?? null),
            'magnitude' => $row['magnitude'] ?? null,
            'uncertainty' => $row['uncertainty'] ?? null,
            'band' => $bands[$band] ?? $band,
            'fainterthan' => !empty($row['fainterthan']),
            'obscode' => $row['obscode'] ?? '',
        ];
    }
    return $points;
}

function aavsoStarError($result, $name) {
    if (($result['status'] ?? 0) === 404) {
        return 'No AAVSO variable star named "' . $name . '". Try a catalog name such as SS Cyg or RU Peg.';
    }
    return $result['error'] ?? 'Star lookup failed';
}

if ($action === 'overview') {
    $notices = aavsoRequest('/v2/api/notices', [], 900);
    $campaigns = aavsoRequest('/v2/api/campaigns', ['page' => 1], 900);
    if (!$notices['ok'] && !$campaigns['ok']) {
        echo json_encode(['success' => false, 'error' => $notices['error'] ?? $campaigns['error']]);
        exit;
    }
    $rows = [];
    foreach (array_slice($campaigns['ok'] ? ($campaigns['data']['results'] ?? []) : [], 0, 20) as $row) {
        $rows[] = [
            'id' => $row['id'] ?? null,
            'title' => $row['title'] ?? '',
            'state' => $row['state'] ?? '',
            'abstract' => $row['abstract'] ?? '',
            'target' => $row['target'] ?? [],
            'start_date' => $row['start_date'] ?? null,
            'end_date' => $row['end_date'] ?? null,
            'requested_data_types' => $row['requested_data_types'] ?? '',
            'forum_url' => $row['forum_url'] ?? null,
        ];
    }
    echo json_encode([
        'success' => true,
        'notices' => $notices['ok'] ? ($notices['data']['results'] ?? []) : [],
        'campaigns' => $rows,
        'campaign_count' => $campaigns['ok'] ? (int) ($campaigns['data']['count'] ?? 0) : 0,
    ]);
    exit;
}

if ($action === 'coords') {
    $name = trim((string) ($_GET['name'] ?? ''));
    if ($name === '' || strlen($name) > 40) {
        echo json_encode(['success' => false, 'error' => 'Enter a star name']);
        exit;
    }
    $star = aavsoRequest('/v2/api/stars/search/', ['name' => $name], 86400);
    if (!$star['ok']) {
        echo json_encode(['success' => false, 'error' => aavsoStarError($star, $name)]);
        exit;
    }
    echo json_encode(['success' => true, 'star' => $star['data']]);
    exit;
}

if ($action === 'star') {
    $name = trim((string) ($_GET['name'] ?? ''));
    if ($name === '' || strlen($name) > 40) {
        echo json_encode(['success' => false, 'error' => 'Enter a star name']);
        exit;
    }
    $star = aavsoRequest('/v2/api/stars/search/', ['name' => $name], 86400);
    if (!$star['ok']) {
        echo json_encode(['success' => false, 'error' => aavsoStarError($star, $name)]);
        exit;
    }
    $raw = $star['data'];
    $history = (($_GET['history'] ?? '') === '1');
    $public = [
        'name' => $raw['name'] ?? $name,
        'vartype' => $raw['vartype'] ?? '',
        'ra' => $raw['ra'] ?? null,
        'dec' => $raw['dec'] ?? null,
        'magmax' => $raw['magmax'] ?? null,
        'magmin' => $raw['magmin'] ?? null,
    ];
    if (($_GET['scope'] ?? '') === '70') {
        $public['reach70'] = aavsoReach70($raw);
    }
    $points = [];
    $observationCount = null;
    $observationsError = null;
    if ($history) {
        $public['magmax'] = $raw['magmax'] ?? null;
        $public['magmin'] = $raw['magmin'] ?? null;
        $obs = aavsoRequest('/v2/api/observations/photometry/', ['target' => $name, 'page' => 1], 180);
        $points = $obs['ok'] ? aavsoMapPoints(array_slice($obs['data']['results'] ?? [], 0, 60)) : [];
        $observationCount = $obs['ok'] ? (int) ($obs['data']['count'] ?? 0) : 0;
        $observationsError = $obs['ok'] ? null : $obs['error'];
    }
    echo json_encode([
        'success' => true,
        'star' => $public,
        'observations' => $points,
        'observation_count' => $observationCount,
        'observations_error' => $observationsError,
        'history' => $history,
        'note' => $history
            ? 'Other observers, newest AAVSO page only. The finder image is a historical DSS plate, not tonight and not a magnitude.'
            : 'Catalogue magnitudes and other observers are omitted until you open research history.',
    ]);
    exit;
}

function aavsoReach70($star) {
    if (!isset($star['magmax'], $star['magmin']) || !is_numeric($star['magmax']) || !is_numeric($star['magmin'])) {
        return 'unknown';
    }
    $bright = (float) $star['magmax'];
    $faint = (float) $star['magmin'];
    if ($bright > 11.5) {
        return 'faint';
    }
    if ($faint > 11.5) {
        return 'partial';
    }
    return 'in';
}

echo json_encode(['success' => false, 'error' => 'Unknown action']);

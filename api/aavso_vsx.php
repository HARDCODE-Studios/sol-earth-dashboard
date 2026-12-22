<?php
header('Content-Type: application/json');
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/aavso_vsx.php';

$action = $_GET['action'] ?? 'cone';

if ($action === 'object') {
    $ident = trim((string) ($_GET['name'] ?? ''));
    if ($ident === '' || strlen($ident) > 40) {
        echo json_encode(['success' => false, 'error' => 'Enter a star name']);
        exit;
    }
    $star = aavsoVsxObject($ident);
    if (!$star) {
        echo json_encode(['success' => false, 'error' => 'No VSX record']);
        exit;
    }
    $oid = preg_replace('/\D/', '', (string) ($star['oid'] ?? ''));
    $star['vsx_url'] = $oid !== ''
        ? 'https://vsx.aavso.org/index.php?view=detail.top&oid=' . $oid
        : 'https://vsx.aavso.org/index.php?view=search.top';
    echo json_encode(['success' => true, 'star' => $star]);
    exit;
}

if ($action === 'first') {
    $result = aavsoVsxFirstPositions();
    echo json_encode([
        'success' => $result['ok'],
        'stars' => $result['stars'] ?? [],
        'cached' => !empty($result['cached']),
        'error' => $result['error'] ?? null,
    ]);
    exit;
}

$ra = filter_var($_GET['ra'] ?? null, FILTER_VALIDATE_FLOAT);
$dec = filter_var($_GET['dec'] ?? null, FILTER_VALIDATE_FLOAT);
$radius = filter_var($_GET['radius'] ?? 0.35, FILTER_VALIDATE_FLOAT);
$mode = strtolower(trim((string) ($_GET['mode'] ?? 'named')));

if ($ra === false || $dec === false || $ra < 0 || $ra > 360 || $dec < -90 || $dec > 90) {
    echo json_encode(['success' => false, 'error' => 'Coordinates out of range']);
    exit;
}
if ($radius === false || $radius < 0.02 || $radius > 2) {
    $radius = 0.35;
}

if ($mode === 'first') {
    $result = aavsoVsxFirstPositions();
    if (!$result['ok']) {
        echo json_encode(['success' => false, 'error' => $result['error'] ?? 'First targets failed']);
        exit;
    }
    $stars = array_values(array_filter($result['stars'], function ($row) use ($ra, $dec, $radius) {
        return aavsoVsxInRadius($row, $ra, $dec, $radius);
    }));
    echo json_encode(['success' => true, 'stars' => $stars, 'mode' => 'first', 'count' => count($stars)]);
    exit;
}

$list = aavsoVsxList($ra, $dec, $radius, 200);
if (!$list['ok']) {
    echo json_encode(['success' => false, 'error' => $list['error'] ?? 'VSX list failed']);
    exit;
}

$stars = $list['stars'];
if ($mode === 'named') {
    $stars = array_values(array_filter($stars, function ($row) {
        return aavsoVsxFilterNamed($row['name'] ?? '');
    }));
}
if (count($stars) > 80) {
    $stars = array_slice($stars, 0, 80);
}

echo json_encode([
    'success' => true,
    'stars' => $stars,
    'mode' => $mode,
    'count' => count($stars),
    'cached' => !empty($list['cached']),
]);

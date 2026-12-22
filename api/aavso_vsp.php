<?php
header('Content-Type: application/json');
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/aavso_vsp.php';

$chartId = trim((string) ($_GET['chartid'] ?? ''));
$star = trim((string) ($_GET['star'] ?? ''));
$fov = filter_var($_GET['fov'] ?? 30, FILTER_VALIDATE_FLOAT);
$maglimit = filter_var($_GET['maglimit'] ?? 14, FILTER_VALIDATE_FLOAT);

if ($fov === false || $fov < 5 || $fov > 120) {
    $fov = 30;
}
if ($maglimit === false || $maglimit < 6 || $maglimit > 18) {
    $maglimit = 14;
}

if ($chartId !== '') {
    $result = aavsoVspChartById($chartId);
} elseif ($star !== '' && strlen($star) <= 40) {
    $result = aavsoVspRequest([
        'star' => $star,
        'fov' => $fov,
        'maglimit' => $maglimit,
    ]);
} else {
    echo json_encode(['success' => false, 'error' => 'Enter a star name or chart ID']);
    exit;
}

if (!$result['ok']) {
    echo json_encode(['success' => false, 'error' => $result['error'] ?? 'VSP failed']);
    exit;
}

echo json_encode([
    'success' => true,
    'chart' => aavsoVspPayload($result['data']),
    'cached' => !empty($result['cached']),
]);

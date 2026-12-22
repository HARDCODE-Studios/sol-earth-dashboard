<?php
/**
 * Compact comet positions for Sky Chart.
 * Uses the dashboard comet tables and latest stored ephemeris.
 */
header('Content-Type: application/json; charset=utf-8');
require_once dirname(__DIR__) . '/includes/functions.php';

$limit = isset($_GET['limit']) ? max(1, min(40, (int) $_GET['limit'])) : 24;

try {
    $db = getDB();
    $stmt = $db->prepare("
        SELECT c.id, c.designation, c.name,
               e.ra, e.`dec`, e.magnitude, e.date_utc
        FROM comets c
        INNER JOIN comet_ephemeris e ON e.id = (
            SELECT e2.id FROM comet_ephemeris e2
            WHERE e2.comet_id = c.id AND e2.ra IS NOT NULL AND e2.`dec` IS NOT NULL
            ORDER BY e2.date_utc DESC
            LIMIT 1
        )
        WHERE c.designation NOT LIKE '3I/%'
        ORDER BY (e.magnitude IS NULL), e.magnitude ASC, e.date_utc DESC
        LIMIT ?
    ");
    $stmt->execute([$limit]);
    $rows = $stmt->fetchAll();
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'error' => 'comet lookup failed', 'comets' => []]);
    exit;
}

$comets = [];
foreach ($rows as $row) {
    $ra = isset($row['ra']) ? (float) $row['ra'] : null;
    $dec = isset($row['dec']) ? (float) $row['dec'] : null;
    if ($ra === null || $dec === null || $dec < -90 || $dec > 90) {
        continue;
    }
    if ($ra >= 0 && $ra <= 24.0) {
        $ra *= 15.0;
    }
    $ra = fmod($ra + 360.0, 360.0);
    $comets[] = [
        'id' => (int) $row['id'],
        'designation' => (string) ($row['designation'] ?? ''),
        'name' => (string) (($row['name'] ?? '') !== '' ? $row['name'] : $row['designation']),
        'ra' => round($ra, 5),
        'dec' => round($dec, 5),
        'mag' => is_numeric($row['magnitude'] ?? null) ? (float) $row['magnitude'] : null,
        'epoch' => (string) ($row['date_utc'] ?? ''),
    ];
}

echo json_encode(['ok' => true, 'comets' => $comets], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

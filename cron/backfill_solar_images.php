<?php

/**
 * Backfill solar flare images
 *
 * Usage:
 *   php cron/backfill_solar_images.php             # fetch for all flares
 *   php cron/backfill_solar_images.php 171 200     # optional channel and limit
 */

require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/solar_image_helper.php';

$channel = $argv[1] ?? '171';
$limit = isset($argv[2]) ? (int)$argv[2] : null;
$windowMinutes = $argv[3] ?? 120; // how close image timestamp must be to flare (default ±2h)

$db = getDB();

$query = "SELECT id, event_type, COALESCE(peak_time, start_time) AS flare_time
          FROM solar_events
          WHERE event_type = 'solar_flare' AND COALESCE(peak_time, start_time) IS NOT NULL
          ORDER BY COALESCE(peak_time, start_time) DESC";

if ($limit !== null && $limit > 0) {
    $query .= " LIMIT " . (int)$limit;
}

$stmt = $db->query($query);
$flares = $stmt->fetchAll(PDO::FETCH_ASSOC);

if (!$flares) {
    echo "No solar flares found.\n";
    exit(0);
}

$processed = 0;
$downloaded = 0;
$skipped = 0;
$failed = 0;

foreach ($flares as $flare) {
    $processed++;
    $flareTime = $flare['flare_time'];
    $flareId = $flare['id'];

    // Skip if we already have an image within ± windowMinutes
    $checkStmt = $db->prepare("
        SELECT id
        FROM solar_images
        WHERE timestamp BETWEEN DATE_SUB(?, INTERVAL ? MINUTE) AND DATE_ADD(?, INTERVAL ? MINUTE)
        AND source = 'helioviewer_api'
        ORDER BY timestamp DESC
        LIMIT 1
    ");
    $checkStmt->execute([$flareTime, $windowMinutes, $flareTime, $windowMinutes]);
    $existing = $checkStmt->fetch(PDO::FETCH_ASSOC);

    if ($existing) {
        $skipped++;
        echo "[{$processed}] Flare {$flareId} @ {$flareTime}: already has cached image.\n";
        continue;
    }

    echo "[{$processed}] Fetching image for flare {$flareId} @ {$flareTime}... ";
    $result = downloadSolarImage($flareTime, $channel);

    if ($result['success']) {
        $downloaded++;
        echo "done (" . ($result['cached'] ? 'cached' : 'fetched') . ")\n";
    } else {
        $failed++;
        $error = $result['error'] ?? 'Unknown error';
        echo "failed: {$error}\n";
    }
}

echo "\nSummary:\n";
echo "  Total flares processed: {$processed}\n";
echo "  Downloaded/cached:      {$downloaded}\n";
echo "  Already present:        {$skipped}\n";
echo "  Failed:                 {$failed}\n";

if ($failed > 0) {
    exit(1);
}

exit(0);


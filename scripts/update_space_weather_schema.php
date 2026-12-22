<?php
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
if (!is_callable('passthru')) {
    fwrite(STDERR, "This legacy local CLI utility needs passthru and is not used by the hosted schedule.\n");
    exit(1);
}

/**
 * Local helper to bring the space_weather_conditions table up to date,
 * trigger a fresh proton flux ingestion, and print a quick verification.
 *
 * Usage: php scripts/update_space_weather_schema.php
 */

require_once __DIR__ . '/../includes/functions.php';

$db = getDB();

$columnDefinitions = [
    'proton_flux_50mev' => [
        'definition' => "ADD COLUMN proton_flux_50mev DECIMAL(12,4) NULL AFTER proton_flux_10mev",
        'note' => 'Added ≥50 MeV proton flux column',
    ],
    'proton_flux_100mev' => [
        'definition' => "ADD COLUMN proton_flux_100mev DECIMAL(12,4) NULL AFTER proton_flux_50mev",
        'note' => 'Added ≥100 MeV proton flux column',
    ],
    'proton_flux_500mev' => [
        'definition' => "ADD COLUMN proton_flux_500mev DECIMAL(12,4) NULL AFTER proton_flux_100mev",
        'note' => 'Added ≥500 MeV proton flux column',
    ],
    'solar_r_scale' => [
        'definition' => "ADD COLUMN solar_r_scale VARCHAR(5) NULL AFTER geomagnetic_storm",
        'note' => 'Added NOAA R-scale classification column',
    ],
    'solar_s_scale' => [
        'definition' => "ADD COLUMN solar_s_scale VARCHAR(5) NULL AFTER solar_r_scale",
        'note' => 'Added NOAA S-scale classification column',
    ],
    'solar_g_scale' => [
        'definition' => "ADD COLUMN solar_g_scale VARCHAR(5) NULL AFTER solar_s_scale",
        'note' => 'Added NOAA G-scale classification column',
    ],
    'gle_flag' => [
        'definition' => "ADD COLUMN gle_flag TINYINT(1) DEFAULT 0 AFTER solar_g_scale",
        'note' => 'Added Ground Level Enhancement flag',
    ],
];

echo "=== Proton Flux Schema + Ingestion Helper ===\n\n";
echo "Checking schema for space_weather_conditions…\n";

foreach ($columnDefinitions as $columnName => $meta) {
    $columnNameSafe = preg_replace('/[^a-zA-Z0-9_]/', '', $columnName);
    $stmt = $db->query("SHOW COLUMNS FROM space_weather_conditions LIKE '" . $columnNameSafe . "'");
    $exists = $stmt ? $stmt->fetch(PDO::FETCH_ASSOC) : false;

    if ($exists) {
        echo " • {$columnName} already exists\n";
        continue;
    }

    $sql = "ALTER TABLE space_weather_conditions {$meta['definition']}";
    echo " + Adding {$columnName} ({$meta['note']})… ";
    try {
        $db->exec($sql);
        echo "done\n";
    } catch (PDOException $e) {
        echo "failed: {$e->getMessage()}\n";
    }
}

echo "\nCurrent columns:\n";
$columns = $db->query('SHOW COLUMNS FROM space_weather_conditions')->fetchAll(PDO::FETCH_COLUMN, 0);
echo '   ' . implode(', ', $columns) . "\n\n";

echo "Running space weather fetch (this may take a moment)…\n";
$phpBinary = escapeshellcmd(PHP_BINARY);
$fetchScript = escapeshellarg(__DIR__ . '/../cron/fetch_space_weather.php');
passthru("{$phpBinary} {$fetchScript}", $fetchExitCode);
if ($fetchExitCode !== 0) {
    echo "⚠️  Space weather fetch exited with code {$fetchExitCode}. Check logs for details.\n\n";
} else {
    echo "Space weather fetch completed.\n\n";
}

echo "Latest rows (any proton flux values):\n";
$latestWithFlux = $db->query("
    SELECT timestamp,
           proton_flux_10mev,
           proton_flux_50mev,
           proton_flux_100mev,
           proton_flux_500mev,
           solar_s_scale,
           solar_g_scale
    FROM space_weather_conditions
    WHERE proton_flux_10mev IS NOT NULL
    ORDER BY timestamp DESC
    LIMIT 10
");

$rowsFound = false;
foreach ($latestWithFlux as $row) {
    $rowsFound = true;
    echo sprintf(
        " • %s | ≥10: %s | ≥50: %s | ≥100: %s | ≥500: %s | S: %s | G: %s\n",
        $row['timestamp'],
        $row['proton_flux_10mev'] ?? '-',
        $row['proton_flux_50mev'] ?? '-',
        $row['proton_flux_100mev'] ?? '-',
        $row['proton_flux_500mev'] ?? '-',
        $row['solar_s_scale'] ?? '-',
        $row['solar_g_scale'] ?? '-'
    );
}

if (!$rowsFound) {
    echo " • No proton flux data present yet. Try rerunning the fetch in a few minutes.\n";
}

echo "\nAll done.\n";


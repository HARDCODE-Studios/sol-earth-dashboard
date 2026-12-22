<?php
/**
 * Read-only audit utility to review recent solar, space weather, and seismic activity.
 * Usage: php cron/audit_recent_activity.php [--hours=72]
 */

require_once __DIR__ . '/../includes/functions.php';

$db = getDB();

$options = getopt('', ['hours::']);
$hours = isset($options['hours']) && is_numeric($options['hours']) ? (int)$options['hours'] : 72;
$hours = max(1, min($hours, 720)); // Clamp between 1 hour and 30 days

$endTime = new DateTime('now', new DateTimeZone('UTC'));
$startTime = clone $endTime;
$startTime->modify("-{$hours} hours");

$startStr = $startTime->format('Y-m-d H:i:s');
$endStr = $endTime->format('Y-m-d H:i:s');

echo "=== Solar Damage Report Audit ===\n";
echo "Window: {$startStr} to {$endStr} UTC ({$hours}h)\n\n";

/**
 * Fetch a single scalar value.
 */
$fetchScalar = static function (PDO $db, string $sql, array $params = []) {
    $stmt = $db->prepare($sql);
    $stmt->execute($params);
    return $stmt->fetchColumn();
};

/**
 * Fetch rows helper.
 */
$fetchRows = static function (PDO $db, string $sql, array $params = []) {
    $stmt = $db->prepare($sql);
    $stmt->execute($params);
    return $stmt->fetchAll(PDO::FETCH_ASSOC);
};

// Solar events overview
echo "--- Solar Events ---\n";
$eventCount = $fetchScalar(
    $db,
    "SELECT COUNT(*) FROM solar_events WHERE (start_time BETWEEN ? AND ?) OR (peak_time BETWEEN ? AND ?)",
    [$startStr, $endStr, $startStr, $endStr]
);
echo "Total events: {$eventCount}\n";

$eventTypeCounts = $fetchRows(
    $db,
    "SELECT event_type, COUNT(*) AS cnt
     FROM solar_events
     WHERE (start_time BETWEEN ? AND ?) OR (peak_time BETWEEN ? AND ?)
     GROUP BY event_type
     ORDER BY cnt DESC",
    [$startStr, $endStr, $startStr, $endStr]
);

foreach ($eventTypeCounts as $row) {
    printf("  %-20s %5d\n", $row['event_type'] ?? 'unknown', $row['cnt']);
}

$topFlares = $fetchRows(
    $db,
    "SELECT peak_time, intensity, location, source
     FROM solar_events
     WHERE event_type = 'solar_flare'
       AND peak_time BETWEEN ? AND ?
       AND intensity IS NOT NULL
     ORDER BY peak_time DESC
     LIMIT 5",
    [$startStr, $endStr]
);

if ($topFlares) {
    echo "\nRecent flares:\n";
    foreach ($topFlares as $flare) {
        printf(
            "  %s | %-6s | %-15s | %s\n",
            $flare['peak_time'] ?? 'n/a',
            $flare['intensity'] ?? 'n/a',
            $flare['location'] ?? 'unknown',
            $flare['source'] ?? 'unknown'
        );
    }
} else {
    echo "\nNo flare entries with intensity in window.\n";
}

$cmeEvents = $fetchRows(
    $db,
    "SELECT COALESCE(peak_time, start_time) AS time, intensity, location, source, description
     FROM solar_events
     WHERE event_type = 'cme'
       AND ((start_time BETWEEN ? AND ?) OR (peak_time BETWEEN ? AND ?))
     ORDER BY time DESC
     LIMIT 5",
    [$startStr, $endStr, $startStr, $endStr]
);

if ($cmeEvents) {
    echo "\nRecent CME entries:\n";
    foreach ($cmeEvents as $cme) {
        printf(
            "  %s | %-10s | %-20s | %s\n",
            $cme['time'] ?? 'n/a',
            $cme['intensity'] ?? 'n/a',
            $cme['location'] ?? 'unknown',
            $cme['source'] ?? 'unknown'
        );
    }
} else {
    echo "\nNo CME entries in window.\n";
}

// Space weather overview
echo "\n--- Space Weather Conditions ---\n";
$latestSw = $fetchRows(
    $db,
    "SELECT timestamp, kp_index, kp_index_3h, solar_wind_speed, bz_component,
            proton_flux_10mev, proton_flux_100mev, proton_flux_500mev
     FROM space_weather_conditions
     WHERE timestamp BETWEEN ? AND ?
     ORDER BY timestamp DESC
     LIMIT 1",
    [$startStr, $endStr]
);

if ($latestSw) {
    $row = $latestSw[0];
    printf(
        "Latest: %s | Kp %.1f (3h %.1f) | Wind %.0f km/s | Bz %.1f nT\n",
        $row['timestamp'],
        $row['kp_index'] ?? 0,
        $row['kp_index_3h'] ?? 0,
        $row['solar_wind_speed'] ?? 0,
        $row['bz_component'] ?? 0
    );
    printf(
        "Proton flux >10 / >100 / >500 MeV: %s / %s / %s pfu\n",
        $row['proton_flux_10mev'] ?? 'n/a',
        $row['proton_flux_100mev'] ?? 'n/a',
        $row['proton_flux_500mev'] ?? 'n/a'
    );
} else {
    echo "No space weather records in window.\n";
}

$kpMax = $fetchScalar(
    $db,
    "SELECT MAX(kp_index) FROM space_weather_conditions WHERE timestamp BETWEEN ? AND ?",
    [$startStr, $endStr]
);
$bzMin = $fetchScalar(
    $db,
    "SELECT MIN(bz_component) FROM space_weather_conditions WHERE timestamp BETWEEN ? AND ?",
    [$startStr, $endStr]
);

printf("Max Kp: %s | Min Bz: %s nT\n", $kpMax ?? 'n/a', $bzMin ?? 'n/a');

// Earthquake overview
echo "\n--- Earthquakes ---\n";
$eqCount = $fetchScalar(
    $db,
    "SELECT COUNT(*) FROM earthquakes WHERE event_time BETWEEN ? AND ?",
    [$startStr, $endStr]
);
echo "Total earthquakes: {$eqCount}\n";

$strongQuakes = $fetchRows(
    $db,
    "SELECT event_time, magnitude, place, sun_facing_daylight, sun_facing_subsolar
     FROM earthquakes
     WHERE event_time BETWEEN ? AND ?
       AND magnitude >= 4.5
     ORDER BY magnitude DESC
     LIMIT 5",
    [$startStr, $endStr]
);

if ($strongQuakes) {
    echo "Significant quakes:\n";
    foreach ($strongQuakes as $eq) {
        printf(
            "  M%.1f | %s | Daylight:%d Subsolar:%d | %s\n",
            $eq['magnitude'],
            $eq['event_time'],
            $eq['sun_facing_daylight'],
            $eq['sun_facing_subsolar'],
            $eq['place']
        );
    }
} else {
    echo "No M4.5+ quakes in window.\n";
}

echo "\nAudit complete.\n";



<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/../includes/functions.php';

function hostedJobs(string $group): array
{
    return match ($group) {
        'two-hourly' => [
            'earthquakes' => 'fetch_earthquakes.php',
            'space_weather' => 'fetch_space_weather.php',
            'solar_flares' => 'fetch_solar_flares.php',
            'comprehensive_flares' => 'fetch_comprehensive_flares.php',
            'nasa_donki' => 'fetch_nasa_donki.php',
            'drap_products' => 'fetch_drap_products.php',
            'swpc_headlines' => 'fetch_swpc_headlines.php',
            'hmi_images' => 'fetch_hmi_images.php',
            'soho_images' => 'fetch_soho_images.php',
            'soho_gifs' => 'fetch_soho_gifs.php',
            'ccor1_images' => 'fetch_ccor1_images.php',
            'wsa_enlil' => 'fetch_wsa_enlil.php',
            'swpc_images' => 'fetch_swpc_images.php',
            'cache_swpc_images' => 'cache_swpc_images.php',
        ],
        'daily' => [
            'comet_atlas' => 'fetch_comet_atlas.php',
            'cobs_comets' => 'fetch_cobs_comets.php',
            'visible_comets_ephemeris' => 'fetch_visible_comets_ephemeris.php',
            'synoptic_map' => 'fetch_synoptic_map.php',
        ],
        'swpc-products' => [
            'swpc_animations' => 'scan_swpc_animations.php',
            'swpc_products' => 'fetch_swpc_products.php',
        ],
        default => throw new InvalidArgumentException('Unknown hosted schedule group'),
    };
}

function recordHostedJob(string $key, int $exitCode, int $duration): void
{
    $allowed = hostedJobs('two-hourly') + hostedJobs('daily') + hostedJobs('swpc-products');
    if (!isset($allowed[$key]) || $exitCode < 0 || $exitCode > 255 || $duration < 0) {
        throw new InvalidArgumentException('Invalid hosted job status');
    }

    $success = $exitCode === 0;
    $stmt = getDB()->prepare("
        INSERT INTO cron_status (cron_key, cron_name, last_run_at, last_run_duration, last_run_status, last_error, run_count)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
            cron_name = VALUES(cron_name),
            last_run_at = COALESCE(VALUES(last_run_at), last_run_at),
            last_run_duration = VALUES(last_run_duration),
            last_run_status = VALUES(last_run_status),
            last_error = VALUES(last_error),
            run_count = run_count + VALUES(run_count),
            updated_at = CURRENT_TIMESTAMP
    ");
    if ($stmt === false || !$stmt->execute([
        $key, ucwords(str_replace('_', ' ', $key)), $success ? getCurrentUTC() : null,
        $duration, $success ? 'success' : 'error',
        $success ? null : "Scheduled job exited with code $exitCode; check private cron output.",
        $success ? 1 : 0,
    ])) {
        throw new RuntimeException('Could not persist the hosted cron status');
    }
}

try {
    if (($argv[1] ?? '') === 'plan' && count($argv) === 3) {
        foreach (hostedJobs($argv[2]) as $key => $file) {
            if (!is_file(__DIR__ . '/' . $file)) {
                throw new RuntimeException("Missing hosted worker: $file");
            }
            echo "$key $file\n";
        }
        exit;
    }
    if (($argv[1] ?? '') === 'record' && count($argv) === 5
        && ctype_digit($argv[3]) && ctype_digit($argv[4])) {
        recordHostedJob($argv[2], (int)$argv[3], (int)$argv[4]);
        exit;
    }
    fwrite(STDERR, "Usage: hosted-refresh.php plan <group> | record <key> <exit-code> <seconds>\n");
    exit(2);
} catch (Throwable $e) {
    fwrite(STDERR, 'Hosted refresh setup or status failed: ' . $e->getMessage() . "\n");
    exit(1);
}

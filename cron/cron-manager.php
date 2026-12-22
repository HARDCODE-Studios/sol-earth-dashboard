<?php
/**
 * Unified Cron Manager
 *
 * Provides a single entry point for running any combination of cron scripts.
 * Legacy local CLI only. Shared hosting uses cron/hosted-refresh.sh.
 *
 * Usage examples:
 *   php cron/cron-manager.php                      # Run groups when schedules say they are due
 *   php cron/cron-manager.php --force              # Run every script regardless of schedule
 *   php cron/cron-manager.php --group=hourly       # Run only hourly group (if due, or use --force)
 *   php cron/cron-manager.php --script=earthquakes # Run an individual script by key name
 */

require_once __DIR__ . '/../includes/functions.php';

class CronManager
{
    /**
     * Run cron scripts based on supplied options.
     *
     * @param array $options {
     *     @type array       $groups           Group keys to consider. Defaults to all groups.
     *     @type array       $scripts          Specific script keys to run (overrides group membership).
     *     @type bool        $force            Ignore scheduling windows and run regardless.
     *     @type bool        $respect_schedule Whether to enforce scheduling windows (default true).
     *     @type string|null $log_label        Label included in log output.
     * }
     *
     * @return array Normalised options and run results.
     */
    public static function run(array $options = []): array
    {
        if (PHP_SAPI !== 'cli' || !is_callable('exec')) {
            throw new RuntimeException('Legacy PHP cron runner unavailable. Use the native hosting scheduler.');
        }
        $options = self::normaliseOptions($options);

        $groups = self::getGroups();
        $scriptFilter = $options['scripts'];
        $filterActive = !empty($scriptFilter);

        $logLabel = $options['log_label'];
        $forceRun = $options['force'];
        $respectSchedule = $options['respect_schedule'];

        logMessage(sprintf(
            '[%s] Cron manager starting (force=%s, respectSchedule=%s, groups=%s%s)',
            $logLabel,
            $forceRun ? 'true' : 'false',
            $respectSchedule ? 'true' : 'false',
            implode(',', $options['groups']),
            $filterActive ? ', scripts=' . implode(',', $scriptFilter) : ''
        ));

        $runResults = [];
        foreach ($options['groups'] as $groupKey) {
            if (!isset($groups[$groupKey])) {
                $runResults[$groupKey] = [
                    'label' => $groupKey,
                    'skipped' => true,
                    'reason' => 'Unknown group',
                    'scripts' => [],
                ];
                continue;
            }

            $group = $groups[$groupKey];
            $shouldRun = $forceRun || !$respectSchedule || call_user_func($group['condition'], $options);

            if (!$shouldRun) {
                $runResults[$groupKey] = [
                    'label' => $group['label'],
                    'skipped' => true,
                    'reason' => 'Schedule window not met',
                    'scripts' => [],
                ];
                continue;
            }

            logMessage(sprintf('[%s] Running group: %s', $logLabel, $group['label']));
            $groupResults = [];
            $scriptCount = 0;
            foreach ($group['scripts'] as $scriptKey => $scriptFile) {
                if ($filterActive && !in_array($scriptKey, $scriptFilter, true)) {
                    continue;
                }

                // Add a delay between script executions to reduce database connection pressure
                // Skip delay for the first script in each group
                if ($scriptCount > 0) {
                    sleep(3); // 3 second delay between scripts to allow connections to close
                }

                $groupResults[$scriptKey] = self::runScript($scriptKey, $scriptFile, $logLabel);
                
                // Small delay after script execution to allow its database connection to close
                // before the next script starts or before we record status
                usleep(500000); // 0.5 second delay
                
                $scriptCount++;
            }

            if ($filterActive && empty($groupResults)) {
                // The filter excluded every script in this group.
                $runResults[$groupKey] = [
                    'label' => $group['label'],
                    'skipped' => true,
                    'reason' => 'No matching scripts in this group',
                    'scripts' => [],
                ];
                continue;
            }

            $runResults[$groupKey] = [
                'label' => $group['label'],
                'skipped' => false,
                'scripts' => $groupResults,
            ];
        }

        logMessage(sprintf('[%s] Cron manager finished', $logLabel));

        return [
            'options' => $options,
            'groups' => $runResults,
        ];
    }

    /**
     * Provide metadata about available groups and scripts.
     */
    public static function describe(): array
    {
        $groups = self::getGroups();
        $summary = [];
        foreach ($groups as $key => $group) {
            $summary[$key] = [
                'label' => $group['label'],
                'scripts' => array_keys($group['scripts']),
            ];
        }
        return $summary;
    }

    /**
     * Normalise run options, applying defaults.
     */
    private static function normaliseOptions(array $options): array
    {
        $groups = self::getGroups();
        $requestedGroups = $options['groups'] ?? array_keys($groups);
        $requestedGroups = array_values(array_unique($requestedGroups));

        $scripts = $options['scripts'] ?? [];
        $scripts = array_values(array_unique($scripts));

        $force = !empty($options['force']);
        $respectSchedule = array_key_exists('respect_schedule', $options)
            ? (bool)$options['respect_schedule']
            : true;

        $logLabel = $options['log_label'] ?? 'Cron Manager';

        return [
            'groups' => $requestedGroups,
            'scripts' => $scripts,
            'force' => $force,
            'respect_schedule' => $respectSchedule,
            'log_label' => $logLabel,
        ];
    }

    /**
     * Execute a single script and capture result metadata.
     */
    private static function runScript(string $scriptKey, string $scriptFile, string $logLabel): array
    {
        $scriptPath = self::resolveScriptPath($scriptFile);
        $startTime = microtime(true);

        if (!file_exists($scriptPath)) {
            $message = sprintf('[%s] Script not found: %s', $logLabel, $scriptPath);
            logMessage($message, 'ERROR');

            self::recordCronStatus($scriptKey, false, 0, 'Script not found');

            return [
                'success' => false,
                'exit_code' => null,
                'output' => '',
                'error' => 'Script not found',
            ];
        }

        logMessage(sprintf('[%s] Running script: %s', $logLabel, $scriptKey));

        $output = [];
        $exitCode = 0;
        exec('php ' . escapeshellarg($scriptPath) . ' 2>&1', $output, $exitCode);
        $outputString = implode("\n", $output);
        $duration = (int)(microtime(true) - $startTime);

        if ($exitCode !== 0) {
            logMessage(sprintf('[%s] Script failed (%s): %s', $logLabel, $scriptKey, $outputString), 'ERROR');
            self::recordCronStatus($scriptKey, false, $duration, $outputString);
        } else {
            logMessage(sprintf('[%s] Script completed: %s', $logLabel, $scriptKey));
            self::recordCronStatus($scriptKey, true, $duration);
        }

        return [
            'success' => $exitCode === 0,
            'exit_code' => $exitCode,
            'output' => $outputString,
        ];
    }

    /**
     * Record cron execution status in the database.
     */
    private static function recordCronStatus(string $scriptKey, bool $success, int $duration, ?string $error = null): void
    {
        try {
            // Small delay before recording to reduce connection pressure
            usleep(250000); // 0.25 second delay
            
            $db = getDB();
            
            // Get friendly name from groups
            $groups = self::getGroups();
            $friendlyName = ucwords(str_replace(['_', '-'], ' ', $scriptKey));
            foreach ($groups as $group) {
                if (isset($group['scripts'][$scriptKey])) {
                    $friendlyName = ucwords(str_replace(['_', '-'], ' ', $scriptKey));
                    break;
                }
            }
            
            $status = $success ? 'success' : 'error';
            $now = getCurrentUTC();
            
            $stmt = $db->prepare("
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
            
            $stmt->execute([
                $scriptKey,
                $friendlyName,
                $success ? $now : null,
                $duration,
                $status,
                $error,
                $success ? 1 : 0
            ]);
        } catch (PDOException $e) {
            // Legacy runner reports logging failures separately.
            logMessage("Failed to record cron status for $scriptKey: " . $e->getMessage(), 'WARNING');
        }
    }

    /**
     * Resolve a script file relative to the cron directory.
     */
    private static function resolveScriptPath(string $scriptFile): string
    {
        if (strpos($scriptFile, DIRECTORY_SEPARATOR) === 0 || preg_match('/^[A-Za-z]:\\\\/', $scriptFile)) {
            return $scriptFile;
        }

        return __DIR__ . DIRECTORY_SEPARATOR . $scriptFile;
    }

    /**
     * Define cron groups and associated scripts.
     */
    private static function getGroups(): array
    {
        return [
            'frequent' => [
                'label' => 'Every 2 Hours',
                'scripts' => [
                    'earthquakes' => 'fetch_earthquakes.php',
                    'space_weather' => 'fetch_space_weather.php',
                    'solar_flares' => 'fetch_solar_flares.php',
                    'comprehensive_flares' => 'fetch_comprehensive_flares.php',
                    'nasa_donki' => 'fetch_nasa_donki.php',
                    'drap_products' => 'fetch_drap_products.php',
                    'swpc_headlines' => 'fetch_swpc_headlines.php',
                    'fill_solar_event_gaps' => 'fill_solar_event_gaps.php',
                ],
                'condition' => static function (): bool {
                    return true; // Run every time (every 2 hours)
                },
            ],
            'hourly' => [
                'label' => 'Every 2 Hours',
                'scripts' => [
                    'hmi_images' => 'fetch_hmi_images.php',
                    'soho_images' => 'fetch_soho_images.php',
                    'soho_gifs' => 'fetch_soho_gifs.php',
                    'ccor1_images' => 'fetch_ccor1_images.php',
                    'wsa_enlil' => 'fetch_wsa_enlil.php',
                    'swpc_images' => 'fetch_swpc_images.php',
                    'cache_swpc_images' => 'cache_swpc_images.php',
                ],
                'condition' => static function (): bool {
                    return true; // Run every time (every 2 hours) - adjusted for 2-hour cron schedule
                },
            ],
            'daily' => [
                'label' => 'Daily',
                'scripts' => [
                    'comet_atlas' => 'fetch_comet_atlas.php',
                    'cobs_comets' => 'fetch_cobs_comets.php',
                    'visible_comets_ephemeris' => 'fetch_visible_comets_ephemeris.php',
                    'synoptic_map' => 'fetch_synoptic_map.php',
                ],
                'condition' => static function (): bool {
                    return (int) date('H') === 2;
                },
            ],
            'maintenance' => [
                'label' => 'Maintenance / On-Demand',
                'scripts' => [
                    'nasa_flares' => 'fetch_nasa_flares.php',
                    'historical_flares' => 'fetch_historical_flares.php',
                    'solar_images_by_time' => 'fetch_solar_images_by_time.php',
                    'calculate_sun_facing' => 'calculate_sun_facing.php',
                    'cleanup_old_cached_images' => 'cleanup_old_cached_images.php',
                    'fetch_meteor_showers' => 'fetch_meteor_showers.php',
                    'astronomers_telegram' => 'fetch_astronomers_telegram.php',
                ],
                'condition' => static function (): bool {
                    return false; // Run only when forced or explicitly requested.
                },
            ],
        ];
    }

    /**
     * Parse CLI-style arguments into options.
     */
    private static function parseCliArguments(array $argv): array
    {
        $options = [
            'groups' => [],
            'scripts' => [],
            'force' => false,
            'respect_schedule' => true,
            'log_label' => 'Cron Manager',
        ];

        foreach (array_slice($argv, 1) as $arg) {
            if ($arg === '--force') {
                $options['force'] = true;
                $options['respect_schedule'] = false;
            } elseif ($arg === '--all') {
                $options['force'] = true;
                $options['respect_schedule'] = false;
            } elseif (strpos($arg, '--group=') === 0) {
                $options['groups'][] = substr($arg, 8);
            } elseif (strpos($arg, '--script=') === 0) {
                $options['scripts'][] = substr($arg, 9);
            } elseif (strpos($arg, '--label=') === 0) {
                $options['log_label'] = substr($arg, 8);
            }
        }

        if (empty($options['groups'])) {
            $options['groups'] = array_keys(self::getGroups());
        }

        return $options;
    }

    /**
     * Entry point when the file is executed directly.
     */
    public static function main(array $argv): void
    {
        $cliOptions = self::parseCliArguments($argv);
        $result = self::run($cliOptions);

        // Echo a summary for CLI usage.
        $flatResults = [];
        foreach ($result['groups'] as $groupKey => $groupData) {
            $flatResults[$groupKey] = [
                'label' => $groupData['label'],
                'skipped' => $groupData['skipped'],
                'reason' => $groupData['skipped'] ? ($groupData['reason'] ?? '') : '',
                'scripts' => $groupData['scripts'],
            ];
        }

        echo json_encode(
            [
                'options' => $result['options'],
                'groups' => $flatResults,
            ],
            JSON_PRETTY_PRINT
        ) . PHP_EOL;
    }
}

if (php_sapi_name() === 'cli' && basename(__FILE__) === basename($_SERVER['SCRIPT_FILENAME'])) {
    CronManager::main($argv);
}


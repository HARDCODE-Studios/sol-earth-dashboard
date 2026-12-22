<?php
/**
 * Master Cron Script - retained for backwards compatibility.
 * Delegates scheduling to the unified cron manager.
 *
 * Cron schedule example:
 * Every 5 minutes: 0,5,10,15,20,25,30,35,40,45,50,55 * * * * php /path/to/cron/fetch_all_data.php >> /path/to/logs/cron.log 2>&1
 */

require_once __DIR__ . '/cron-manager.php';

CronManager::run([
    'groups' => ['frequent', 'hourly', 'daily'],
    'respect_schedule' => true,
    'log_label' => 'fetch_all_data',
]);


<?php
/**
 * Database configuration.
 * Local defaults can be overridden with environment variables.
 */

$host = $_SERVER['HTTP_HOST'] ?? '';
$isLocal = php_sapi_name() === 'cli'
    || $host === ''
    || $host === 'localhost'
    || $host === '127.0.0.1'
    || $host === 'solar-damage-report.hc'
    || str_ends_with($host, '.hc');

if ($isLocal) {
    if (php_sapi_name() === 'cli') {
        $BASE_URL = getenv('SOL_BASE_URL') ?: 'http://solar-damage-report.hc';
    } else {
        $protocol = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] === 'on') ? 'https' : 'http';
        $BASE_URL = $protocol . '://' . ($host !== '' ? $host : 'localhost');
    }
} else {
    $BASE_URL = getenv('SOL_BASE_URL') ?: ('https://' . $host);
}

$DB_CONFIG = [
    'servername' => getenv('SOL_DB_HOST') ?: 'localhost',
    'username' => getenv('SOL_DB_USER') ?: 'root',
    'password' => getenv('SOL_DB_PASS') !== false ? (string) getenv('SOL_DB_PASS') : '',
    'dbname' => getenv('SOL_DB_NAME') ?: 'solar_damage_report',
    'port' => (int) (getenv('SOL_DB_PORT') ?: 3306),
];

return [
    'host'     => $DB_CONFIG['servername'],
    'port'     => $DB_CONFIG['port'],
    'username' => $DB_CONFIG['username'],
    'password' => $DB_CONFIG['password'],
    'database' => $DB_CONFIG['dbname'],
    'charset'  => 'utf8mb4',
    'options'  => [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false
    ]
];

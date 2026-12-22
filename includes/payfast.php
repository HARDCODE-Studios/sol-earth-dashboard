<?php
/**
 * PayFast custom checkout helpers.
 * Field order follows the custom integration attribute list, not alphabetical API order.
 */

function payfastConfig(): array {
    $config = function_exists('getConfig') ? getConfig('payfast') : null;
    return is_array($config) ? $config : [];
}

function payfastProcessHost(array $config): string {
    return !empty($config['sandbox']) ? 'sandbox.payfast.co.za' : 'www.payfast.co.za';
}

function payfastOrigin(): string {
    $host = strtolower((string)($_SERVER['HTTP_HOST'] ?? ''));
    $host = preg_replace('/:\d+$/', '', $host);

    if ($host === 'www.hardcode-studios.com' || $host === 'hardcode-studios.com') {
        return 'https://www.hardcode-studios.com/sol-earth-dashboard';
    }

    $local = ['sol-geo-dashboard.hc', 'solar-damage-report.hc', 'localhost', '127.0.0.1'];
    if (!in_array($host, $local, true)) {
        return 'https://www.hardcode-studios.com/sol-earth-dashboard';
    }

    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (int)($_SERVER['SERVER_PORT'] ?? 0) === 443;

    return ($https ? 'https' : 'http') . '://' . $host;
}

function payfastSignature(array $data, string $passphrase): string {
    $pairs = '';
    foreach ($data as $key => $val) {
        if ($val === '' || $val === null) {
            continue;
        }
        $pairs .= $key . '=' . urlencode(trim((string)$val)) . '&';
    }
    $pairs = substr($pairs, 0, -1);
    if ($passphrase !== '') {
        $pairs .= '&passphrase=' . urlencode(trim($passphrase));
    }
    return md5($pairs);
}

function payfastSafeReturnPath($path): string {
    if (!is_string($path) || $path === '') {
        return '/';
    }
    $path = str_replace(["\r", "\n", "\\"], '', $path);
    if ($path[0] !== '/' || strncmp($path, '//', 2) === 0 || strpos($path, '..') !== false) {
        return '/';
    }
    $parts = parse_url($path);
    if ($parts === false || isset($parts['scheme']) || isset($parts['host'])) {
        return '/';
    }
    $rel = $parts['path'] ?? '/';
    if ($rel === '' || $rel[0] !== '/') {
        return '/';
    }
    $query = [];
    if (!empty($parts['query'])) {
        parse_str($parts['query'], $query);
    }
    unset($query['donate']);
    return $rel . ($query ? '?' . http_build_query($query) : '');
}

function payfastWithFlag(string $origin, string $path, string $flag): string {
    $sep = strpos($path, '?') !== false ? '&' : '?';
    return $origin . $path . $sep . 'donate=' . rawurlencode($flag);
}

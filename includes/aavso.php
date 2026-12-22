<?php
/**
 * AAVSO v2 API client. Token stays on the server.
 * Docs ask for at most one request every 10 seconds.
 */

function aavsoBands() {
    return [
        '0' => 'Vis', '1' => 'Unk', '2' => 'V', '3' => 'B', '4' => 'Rc', '5' => 'Ic',
        '6' => 'Or', '7' => 'U', '8' => 'CV', '9' => 'CR', '10' => 'R', '11' => 'I',
        '13' => 'Ha', '21' => 'TB', '22' => 'TG', '23' => 'TR', '24' => 'TY',
        '40' => 'u', '41' => 'g', '42' => 'r', '43' => 'i', '29' => 'z',
    ];
}

function aavsoRequest($path, $query = [], $cacheSeconds = 900) {
    $token = getConfig('aavso_api_token');
    if (!$token) {
        return ['ok' => false, 'error' => 'AAVSO token is not configured'];
    }

    $base = rtrim(getConfig('aavso_api_base') ?: 'https://apps.aavso.org', '/');
    $url = $base . $path;
    if ($query) {
        $url .= (strpos($path, '?') === false ? '?' : '&') . http_build_query($query);
    }

    $cacheDir = __DIR__ . '/../data/cache';
    if (!is_dir($cacheDir)) {
        mkdir($cacheDir, 0755, true);
    }
    $cacheFile = $cacheDir . '/aavso-' . md5($url) . '.json';
    if ($cacheSeconds > 0 && is_file($cacheFile) && (time() - filemtime($cacheFile)) < $cacheSeconds) {
        $cached = json_decode((string) file_get_contents($cacheFile), true);
        if (is_array($cached)) {
            $cached['cached'] = true;
            return $cached;
        }
    }

    $gate = $cacheDir . '/aavso-gate.txt';
    $last = is_file($gate) ? (int) file_get_contents($gate) : 0;
    $wait = 10 - (time() - $last);
    if ($wait > 0) {
        sleep($wait);
    }

    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 30,
        CURLOPT_HTTPHEADER => [
            'Authorization: Token ' . $token,
            'Accept: application/json',
        ],
    ]);
    $body = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $error = curl_error($ch);
    curl_close($ch);
    file_put_contents($gate, (string) time());

    if ($error) {
        return ['ok' => false, 'error' => 'AAVSO request failed'];
    }

    $data = json_decode((string) $body, true);
    if ($code !== 200 || !is_array($data)) {
        $message = 'AAVSO returned HTTP ' . $code;
        if (is_array($data)) {
            $message = $data['detail'] ?? $data['__all__'][0] ?? $message;
        }
        return ['ok' => false, 'error' => $message, 'status' => $code];
    }

    $payload = ['ok' => true, 'data' => $data, 'cached' => false];
    file_put_contents($cacheFile, json_encode($payload));
    return $payload;
}

function aavsoJdToIso($jd) {
    if (!is_numeric($jd)) {
        return null;
    }
    $unix = ((float) $jd - 2440587.5) * 86400;
    return gmdate('Y-m-d H:i', (int) round($unix)) . ' UTC';
}

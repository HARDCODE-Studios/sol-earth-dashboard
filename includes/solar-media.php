<?php
declare(strict_types=1);

/** Only public, documented solar media sources are fetched by this proxy. */
function solarMediaUrlAllowed(mixed $url): bool
{
    if (!is_string($url) || strlen($url) > 2048 || preg_match('/[\x00-\x20\x7f\\\\]/', $url)) {
        return false;
    }
    $parts = parse_url($url);
    if (!is_array($parts) || ($parts['scheme'] ?? '') !== 'https'
        || isset($parts['user']) || isset($parts['pass']) || isset($parts['fragment'])
        || (isset($parts['port']) && $parts['port'] !== 443)) {
        return false;
    }
    $host = strtolower($parts['host'] ?? '');
    return in_array($host, [
        'sdo.gsfc.nasa.gov',
        'soho.nascom.nasa.gov',
        'stereo-ssc.nascom.nasa.gov',
        'stereo.gsfc.nasa.gov',
        'services.swpc.noaa.gov',
        'www.swpc.noaa.gov',
        'api.helioviewer.org',
        'helioviewer.org',
        'www.sidc.be',
        'jsoc1.stanford.edu',
        'sdowww.lmsal.com',
        'cruiser.lmsal.com',
        'solar.jhuapl.edu',
        'assets.science.nasa.gov',
    ], true);
}

/** No automatic redirects: validate every hop before connecting. */
function fetchSolarMedia(string $url, int $limit, int $timeout = 15): array
{
    if (!function_exists('curl_init')) {
        return [503, ''];
    }
    $deadline = microtime(true) + $timeout;
    for ($hop = 0; $hop <= 3 && solarMediaUrlAllowed($url); $hop++) {
        $remaining = (int) floor(($deadline - microtime(true)) * 1000);
        if ($remaining <= 0) {
            break;
        }
        $data = '';
        $ch = curl_init($url);
        if ($ch === false) {
            break;
        }
        curl_setopt_array($ch, [
            (defined('CURLOPT_PROTOCOLS_STR') ? CURLOPT_PROTOCOLS_STR : CURLOPT_PROTOCOLS) => defined('CURLOPT_PROTOCOLS_STR') ? 'https' : CURLPROTO_HTTPS,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_TIMEOUT_MS => $remaining,
            CURLOPT_CONNECTTIMEOUT_MS => min(5000, $remaining),
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_SSL_VERIFYHOST => 2,
            CURLOPT_USERAGENT => 'Sol Earth Dashboard/1.0',
            CURLOPT_WRITEFUNCTION => static function ($ch, string $chunk) use (&$data, $limit): int {
                if (strlen($data) + strlen($chunk) > $limit) {
                    return 0;
                }
                $data .= $chunk;
                return strlen($chunk);
            },
        ]);
        $ok = curl_exec($ch);
        $status = curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        $redirect = curl_getinfo($ch, CURLINFO_REDIRECT_URL);
        unset($ch);
        if (!$ok) {
            break;
        }
        if (in_array($status, [301, 302, 303, 307, 308], true) && is_string($redirect)) {
            $url = $redirect;
            continue;
        }
        return [$status, $data];
    }
    return [502, ''];
}

function solarImageMime(string $data): ?string
{
    if (str_starts_with($data, "\x89PNG\r\n\x1a\n")) return 'image/png';
    if (str_starts_with($data, "\xff\xd8\xff")) return 'image/jpeg';
    if (str_starts_with($data, 'GIF87a') || str_starts_with($data, 'GIF89a')) return 'image/gif';
    if (substr($data, 0, 4) === 'RIFF' && substr($data, 8, 4) === 'WEBP') return 'image/webp';
    if (str_starts_with($data, "\x00\x00\x00\x0cjP  \r\n\x87\n")) return 'image/jp2';
    return null;
}

function solarJp2ToPng(string $data, int $maxBytes): ?string
{
    if (!class_exists(Imagick::class)) {
        return null;
    }
    try {
        $image = new Imagick();
        if (!$image->pingImageBlob($data)
            || !in_array(strtoupper($image->getImageFormat()), ['JP2', 'J2K'], true)
            || $image->getNumberImages() !== 1
            || $image->getImageWidth() < 1 || $image->getImageWidth() > 4096
            || $image->getImageHeight() < 1 || $image->getImageHeight() > 4096) {
            return null;
        }
        $image->clear();
        $image->readImageBlob($data);
        $image->setImageFormat('png');
        $output = $image->getImageBlob();
        return strlen($output) <= $maxBytes && solarImageMime($output) === 'image/png' ? $output : null;
    } catch (Throwable $e) {
        return null;
    } finally {
        if (isset($image)) {
            $image->clear();
        }
    }
}

function solarMediaError(int $status, string $error): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: no-store');
    echo json_encode(['error' => $error]);
    exit;
}

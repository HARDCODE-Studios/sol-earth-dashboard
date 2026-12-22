<?php
declare(strict_types=1);

require_once __DIR__ . '/functions.php';
require_once __DIR__ . '/solar-media.php';

/**
 * Latest public stills. These URLs always point at the current frame.
 * Copies are kept until the source publishes a newer Last-Modified,
 * and discarded after a day when the source does not send that header.
 */
function latestSolarImageCatalog(?string $group = null): array
{
    $catalog = [
        ['group' => 'SOHO', 'source' => 'soho_latest', 'type' => 'eit_171', 'name' => 'EIT 171A', 'url' => 'https://soho.nascom.nasa.gov/data/realtime/eit_171/1024/latest.jpg'],
        ['group' => 'SOHO', 'source' => 'soho_latest', 'type' => 'eit_195', 'name' => 'EIT 195A', 'url' => 'https://soho.nascom.nasa.gov/data/realtime/eit_195/1024/latest.jpg'],
        ['group' => 'SOHO', 'source' => 'soho_latest', 'type' => 'eit_284', 'name' => 'EIT 284A', 'url' => 'https://soho.nascom.nasa.gov/data/realtime/eit_284/1024/latest.jpg'],
        ['group' => 'SOHO', 'source' => 'soho_latest', 'type' => 'eit_304', 'name' => 'EIT 304A', 'url' => 'https://soho.nascom.nasa.gov/data/realtime/eit_304/1024/latest.jpg'],
        ['group' => 'SOHO', 'source' => 'soho_latest', 'type' => 'lasco_c2', 'name' => 'LASCO C2', 'url' => 'https://soho.nascom.nasa.gov/data/realtime/c2/1024/latest.jpg'],
        ['group' => 'SOHO', 'source' => 'soho_latest', 'type' => 'lasco_c3', 'name' => 'LASCO C3', 'url' => 'https://soho.nascom.nasa.gov/data/realtime/c3/1024/latest.jpg'],
        ['group' => 'HMI', 'source' => 'hmi_latest', 'type' => 'intensity', 'name' => 'HMI Intensity', 'url' => 'https://jsoc1.stanford.edu/data/hmi/images/latest/HMI_latest_Int_1024x1024.gif'],
        ['group' => 'HMI', 'source' => 'hmi_latest', 'type' => 'magnetogram', 'name' => 'HMI Magnetogram', 'url' => 'https://jsoc1.stanford.edu/data/hmi/images/latest/HMI_latest_Mag_1024x1024.gif'],
        ['group' => 'HMI', 'source' => 'hmi_latest', 'type' => 'continuum', 'name' => 'HMI Continuum', 'url' => 'https://jsoc1.stanford.edu/data/hmi/images/latest/HMI_latest_colInt_1024x1024.jpg'],
    ];

    if ($group === null) {
        return $catalog;
    }

    return array_values(array_filter($catalog, static function (array $item) use ($group): bool {
        return strcasecmp($item['group'], $group) === 0;
    }));
}

function ensureLatestSolarImages(bool $force = false, ?string $group = null): array
{
    $catalog = latestSolarImageCatalog($group);
    foreach ($catalog as $item) {
        if (!solarMediaUrlAllowed($item['url'])) {
            throw new RuntimeException('Latest solar catalog contains a blocked URL');
        }
    }

    $db = getDB();
    $projectRoot = realpath(__DIR__ . '/..');
    if ($projectRoot === false) {
        throw new RuntimeException('Unable to resolve project root');
    }

    $now = new DateTimeImmutable('now', new DateTimeZone('UTC'));
    $stored = [];
    $needsProbe = [];

    foreach ($catalog as $item) {
        $row = latestSolarRow($db, $item['source'], $item['type']);
        $meta = latestSolarMeta($row);
        $fileOk = latestSolarFileOk($projectRoot, $row['local_path'] ?? null);
        $checkedAt = isset($meta['checked_at']) ? strtotime((string) $meta['checked_at']) : false;
        $freshCheck = $fileOk && $checkedAt !== false && ($now->getTimestamp() - $checkedAt) < 600;
        $entry = ['item' => $item, 'row' => $row, 'meta' => $meta, 'file_ok' => $fileOk];
        if (!$force && $freshCheck && !empty($meta['last_modified'])) {
            $stored[] = latestSolarPayload($item, $row, $meta);
            continue;
        }
        $needsProbe[] = $entry;
    }

    $probes = latestSolarRequest(array_map(static function (array $entry): string {
        return $entry['item']['url'];
    }, $needsProbe), true);

    $downloads = [];
    foreach ($needsProbe as $index => $entry) {
        $probe = $probes[$index] ?? null;
        $remoteModified = ($probe['last_modified'] ?? null) instanceof DateTimeInterface
            ? $probe['last_modified']->format(DateTimeInterface::ATOM)
            : null;
        $knownModified = isset($entry['meta']['last_modified']) ? (string) $entry['meta']['last_modified'] : '';
        $downloadedAt = isset($entry['meta']['downloaded_at']) ? strtotime((string) $entry['meta']['downloaded_at']) : false;
        $withinDay = $downloadedAt !== false && ($now->getTimestamp() - $downloadedAt) < 86400;

        if ($entry['file_ok'] && $remoteModified && $knownModified !== '' && hash_equals($knownModified, $remoteModified)) {
            $entry['meta']['checked_at'] = $now->format(DateTimeInterface::ATOM);
            latestSolarTouch($db, (int) $entry['row']['id'], $entry['meta']);
            $stored[] = latestSolarPayload($entry['item'], $entry['row'], $entry['meta']);
            continue;
        }

        if ($entry['file_ok'] && $remoteModified === null && $withinDay && !$force) {
            $stored[] = latestSolarPayload($entry['item'], $entry['row'], $entry['meta']);
            continue;
        }

        $downloads[] = $entry;
    }

    if ($downloads) {
        $bodies = latestSolarRequest(array_map(static function (array $entry): string {
            return $entry['item']['url'];
        }, $downloads), false);

        foreach ($downloads as $index => $entry) {
            $body = $bodies[$index] ?? null;
            $saved = is_array($body) ? latestSolarStore($db, $projectRoot, $entry, $body, $now) : null;
            if ($saved) {
                $stored[] = $saved;
                continue;
            }
            if ($entry['file_ok']) {
                $stored[] = latestSolarPayload($entry['item'], $entry['row'], $entry['meta']);
            }
        }
    }

    $order = [];
    foreach ($catalog as $index => $item) {
        $order[$item['source'] . ':' . $item['type']] = $index;
    }
    usort($stored, static function (array $a, array $b) use ($order): int {
        return ($order[$a['sourceKey']] ?? 0) <=> ($order[$b['sourceKey']] ?? 0);
    });

    return array_map(static function (array $image): array {
        unset($image['sourceKey']);
        return $image;
    }, $stored);
}

function latestSolarRow(PDO $db, string $source, string $type): ?array
{
    $stmt = $db->prepare('SELECT id, local_path, timestamp, metadata FROM solar_images WHERE source = ? AND image_type = ? ORDER BY id DESC');
    $stmt->execute([$source, $type]);
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
    if (!$rows) {
        return null;
    }
    $keep = array_shift($rows);
    if ($rows) {
        $drop = $db->prepare('DELETE FROM solar_images WHERE id = ?');
        foreach ($rows as $extra) {
            $drop->execute([(int) $extra['id']]);
        }
    }
    return $keep;
}

function latestSolarMeta(?array $row): array
{
    if (!$row || empty($row['metadata'])) {
        return [];
    }
    $decoded = json_decode((string) $row['metadata'], true);
    return is_array($decoded) ? $decoded : [];
}

function latestSolarFileOk(string $projectRoot, ?string $relative): bool
{
    if (!$relative) {
        return false;
    }
    $full = $projectRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, ltrim($relative, '/'));
    return is_file($full) && filesize($full) > 0;
}

function latestSolarTouch(PDO $db, int $id, array $meta): void
{
    $stmt = $db->prepare('UPDATE solar_images SET metadata = ? WHERE id = ?');
    $stmt->execute([json_encode($meta), $id]);
}

function latestSolarPayload(array $item, array $row, array $meta): array
{
    $base = function_exists('getBasePath') ? getBasePath() : '';
    $relative = ltrim((string) $row['local_path'], '/');
    $version = substr(hash('sha256', (string) ($meta['last_modified'] ?? $meta['downloaded_at'] ?? $row['timestamp'])), 0, 12);
    $url = ($base && $base !== '/' ? rtrim($base, '/') : '') . '/' . $relative . '?v=' . $version;

    return [
        'id' => (int) $row['id'],
        'group' => $item['group'],
        'source' => $item['source'],
        'sourceKey' => $item['source'] . ':' . $item['type'],
        'type' => $item['type'],
        'name' => $item['name'],
        'url' => $url,
        'originalUrl' => $item['url'],
        'timestamp' => $meta['snapshot_time'] ?? null,
    ];
}

function latestSolarStore(PDO $db, string $projectRoot, array $entry, array $download, DateTimeImmutable $now): ?array
{
    $mime = solarImageMime($download['body']);
    if (!in_array($mime, ['image/jpeg', 'image/gif', 'image/png', 'image/webp'], true)) {
        return null;
    }

    $item = $entry['item'];
    $extension = $mime === 'image/gif' ? 'gif' : ($mime === 'image/png' ? 'png' : ($mime === 'image/webp' ? 'webp' : 'jpg'));
    $relative = 'assets/images/solar/latest/' . $item['source'] . '_' . $item['type'] . '.' . $extension;
    $full = $projectRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $relative);
    $dir = dirname($full);
    if (!is_dir($dir) && !@mkdir($dir, 0775, true) && !is_dir($dir)) {
        return null;
    }
    if (file_put_contents($full, $download['body']) === false) {
        return null;
    }
    @chmod($full, 0664);

    $previous = $entry['row']['local_path'] ?? null;
    if ($previous && ltrim((string) $previous, '/') !== $relative) {
        $old = $projectRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, ltrim((string) $previous, '/'));
        if (is_file($old)) {
            @unlink($old);
        }
    }

    $modified = $download['last_modified'];
    $snapshot = $modified ?: $now;
    $meta = [
        'original_url' => $item['url'],
        'snapshot_time' => $snapshot->format(DateTimeInterface::ATOM),
        'downloaded_at' => $now->format(DateTimeInterface::ATOM),
        'checked_at' => $now->format(DateTimeInterface::ATOM),
        'last_modified' => $modified ? $modified->format(DateTimeInterface::ATOM) : null,
        'content_type' => $mime,
        'content_length' => strlen($download['body']),
    ];
    $meta = array_filter($meta, static function ($value) {
        return $value !== null && $value !== '';
    });
    $timestamp = $snapshot->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s');
    $encoded = json_encode($meta);

    if (!empty($entry['row']['id'])) {
        $stmt = $db->prepare('UPDATE solar_images SET image_url = ?, local_path = ?, timestamp = ?, metadata = ? WHERE id = ?');
        $stmt->execute([$item['url'], $relative, $timestamp, $encoded, (int) $entry['row']['id']]);
        $id = (int) $entry['row']['id'];
    } else {
        $stmt = $db->prepare('INSERT INTO solar_images (source, image_type, image_url, local_path, timestamp, metadata) VALUES (?, ?, ?, ?, ?, ?)');
        $stmt->execute([$item['source'], $item['type'], $item['url'], $relative, $timestamp, $encoded]);
        $id = (int) $db->lastInsertId();
    }

    return latestSolarPayload($item, ['id' => $id, 'local_path' => $relative, 'timestamp' => $timestamp], $meta);
}

function latestSolarRequest(array $urls, bool $headersOnly): array
{
    if (!$urls || !function_exists('curl_multi_init')) {
        return [];
    }

    $multi = curl_multi_init();
    $handles = [];
    $captured = [];

    foreach ($urls as $index => $url) {
        $captured[$index] = ['headers' => '', 'body' => ''];
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            (defined('CURLOPT_PROTOCOLS_STR') ? CURLOPT_PROTOCOLS_STR : CURLOPT_PROTOCOLS) => defined('CURLOPT_PROTOCOLS_STR') ? 'https' : CURLPROTO_HTTPS,
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_NOBODY => $headersOnly,
            CURLOPT_TIMEOUT => $headersOnly ? 12 : 25,
            CURLOPT_CONNECTTIMEOUT => 8,
            CURLOPT_SSL_VERIFYPEER => true,
            CURLOPT_SSL_VERIFYHOST => 2,
            CURLOPT_USERAGENT => 'Sol Earth Dashboard/1.0',
            CURLOPT_HEADERFUNCTION => static function ($ch, string $line) use (&$captured, $index): int {
                $captured[$index]['headers'] .= $line;
                return strlen($line);
            },
            CURLOPT_WRITEFUNCTION => static function ($ch, string $chunk) use (&$captured, $index, $headersOnly): int {
                if ($headersOnly) {
                    return strlen($chunk);
                }
                if (strlen($captured[$index]['body']) + strlen($chunk) > 3000000) {
                    return 0;
                }
                $captured[$index]['body'] .= $chunk;
                return strlen($chunk);
            },
        ]);
        curl_multi_add_handle($multi, $ch);
        $handles[$index] = $ch;
    }

    $running = null;
    do {
        $status = curl_multi_exec($multi, $running);
        if ($running) {
            curl_multi_select($multi, 1.0);
        }
    } while ($running && $status === CURLM_OK);

    $results = [];
    foreach ($handles as $index => $ch) {
        $code = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        $errno = curl_errno($ch);
        curl_multi_remove_handle($multi, $ch);
        unset($ch);
        $modified = null;
        $ok = $errno === 0 && $code >= 200 && $code < 300 && ($headersOnly || $captured[$index]['body'] !== '');
        if ($ok && preg_match('/^Last-Modified:\s*(.+)$/im', $captured[$index]['headers'], $match)) {
            try {
                $modified = new DateTimeImmutable(trim($match[1]));
            } catch (Exception $e) {
                $modified = null;
            }
        }
        $results[$index] = [
            'ok' => $ok,
            'last_modified' => $ok ? $modified : null,
            'body' => $ok ? $captured[$index]['body'] : '',
        ];
        if ($headersOnly) {
            $results[$index]['body'] = '';
        }
    }
    unset($multi);

    return $results;
}

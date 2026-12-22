<?php

require_once __DIR__ . '/functions.php';

/**
 * Extract source and instrument from image URL
 * Returns array with hostname, instrument, and formatted source string
 */
function extractSolarImageSourceInfo($url) {
    $parsed = parse_url($url);
    $hostname = $parsed['host'] ?? 'unknown';
    
    // Try to extract instrument from path
    $instrument = null;
    $path = strtolower($parsed['path'] ?? '');
    
    $instruments = ['lasco', 'ccor', 'eit', 'euvi', 'suvi', 'hmi', 'aia', 'fsi'];
    foreach ($instruments as $inst) {
        if (strpos($path, $inst) !== false) {
            $instrument = strtoupper($inst);
            break;
        }
    }
    
    return [
        'hostname' => $hostname,
        'instrument' => $instrument,
        'source' => $instrument ? "$hostname -> $instrument" : $hostname
    ];
}

/**
 * Download and cache a remote solar image or animation locally, updating database metadata.
 *
 * @param string $source    Identifier for the data source (e.g., 'soho', 'hmi', 'noaa_synoptic')
 * @param string $imageType Friendly image type key (e.g., 'soho_lasco_c2', 'synoptic_map')
 * @param string $imageUrl  Remote image URL to download
 * @param array  $options   {
 *     @type bool                   $force        Force re-download even if cached
 *     @type string                 $subdir       Base subdirectory under assets/images/ for storage
 *     @type DateTimeInterface|null $timestamp    Override snapshot timestamp
 *     @type array                  $metadata     Additional metadata to merge
 * }
 *
 * @return array {
 *   success: bool,
 *   cached: bool,
 *   image_url: string|null, // public URL (local path)
 *   local_path: string|null,
 *   timestamp: string|null, // MySQL datetime
 *   snapshot_time: string|null, // ISO8601
 *   skipped: bool,
 *   error: string|null,
 *   message: string|null,
 * }
 */
function cacheRemoteSolarImage(string $source, string $imageType, string $imageUrl, array $options = []): array
{
    $force = !empty($options['force']);
    $subdir = isset($options['subdir'])
        ? trim((string) $options['subdir'], "/\\")
        : 'assets/images/live/' . preg_replace('/[^A-Za-z0-9_-]+/', '-', strtolower($source));
    $metadataExtras = $options['metadata'] ?? [];
    $timestampOverride = $options['timestamp'] ?? null;

    $projectRoot = realpath(__DIR__ . '/..');
    if ($projectRoot === false) {
        return [
            'success' => false,
            'cached' => false,
            'skipped' => true,
            'error' => 'Unable to resolve project root',
        ];
    }

    $db = getDB();

    $stmt = $db->prepare("SELECT id, timestamp, local_path, metadata FROM solar_images WHERE source = ? AND image_type = ? AND image_url = ? ORDER BY timestamp DESC LIMIT 1");
    $stmt->execute([$source, $imageType, $imageUrl]);
    $existing = $stmt->fetch(PDO::FETCH_ASSOC) ?: null;

    $existingMeta = [];
    if ($existing && !empty($existing['metadata'])) {
        $decoded = json_decode($existing['metadata'], true);
        if (is_array($decoded)) {
            $existingMeta = $decoded;
        }
    }

    $existingLastModified = $existingMeta['last_modified'] ?? null;
    $existingLocalPath = $existing['local_path'] ?? null;
    if (!$force && $existingLocalPath) {
        $fullExisting = $projectRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, ltrim($existingLocalPath, '/'));
        if (is_file($fullExisting) && filesize($fullExisting) > 0) {
            // Optionally skip download if remote metadata indicates no change.
            // We will still attempt to verify remote headers but allow skip when requested.
            $existingSnapshotIso = $existingMeta['snapshot_time'] ?? null;
            if ($existingSnapshotIso && $timestampOverride instanceof DateTimeInterface) {
                $overrideIso = $timestampOverride->format(DateTimeInterface::ATOM);
                if ($overrideIso === $existingSnapshotIso) {
                    return [
                        'success' => true,
                        'cached' => true,
                        'skipped' => true,
                        'message' => 'Image already cached with matching snapshot time',
                        'local_path' => $existingLocalPath,
                        'image_url' => '/' . ltrim(str_replace('\\', '/', $existingLocalPath), '/'),
                        'timestamp' => $existing['timestamp'],
                        'snapshot_time' => $existingSnapshotIso,
                    ];
                }
            }
        }
    }

    $ch = curl_init($imageUrl);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_TIMEOUT => 45,
        CURLOPT_CONNECTTIMEOUT => 15,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_SSL_VERIFYHOST => 2,
        CURLOPT_HEADER => true,
        CURLOPT_USERAGENT => 'Solar Damage Report/1.0 (+https://solar-damage-report.hc)',
    ]);

    $response = curl_exec($ch);
    if ($response === false) {
        $error = curl_error($ch);
        curl_close($ch);
        return [
            'success' => false,
            'cached' => false,
            'skipped' => false,
            'error' => 'cURL error: ' . $error,
        ];
    }

    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $headerSize = curl_getinfo($ch, CURLINFO_HEADER_SIZE);
    $contentType = curl_getinfo($ch, CURLINFO_CONTENT_TYPE) ?: null;
    curl_close($ch);

    if ($httpCode < 200 || $httpCode >= 300) {
        return [
            'success' => false,
            'cached' => false,
            'skipped' => false,
            'error' => sprintf('HTTP %d response when fetching %s', $httpCode, $imageUrl),
        ];
    }

    $headerRaw = substr($response, 0, $headerSize);
    $body = substr($response, $headerSize);

    if ($body === false || strlen($body) === 0) {
        return [
            'success' => false,
            'cached' => false,
            'skipped' => false,
            'error' => 'Empty body received when downloading image.',
        ];
    }

    $lastModified = null;
    if (preg_match('/^Last-Modified:\s*(.+)$/im', $headerRaw, $matches)) {
        try {
            $lastModified = new DateTimeImmutable(trim($matches[1]));
        } catch (Exception $e) {
            $lastModified = null;
        }
    }

    if (!$force && $existing && $existingLastModified && $lastModified) {
        if (strcasecmp($existingLastModified, $lastModified->format(DateTimeInterface::ATOM)) === 0 && $existingLocalPath) {
            $fullExisting = $projectRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, ltrim($existingLocalPath, '/'));
            if (is_file($fullExisting) && filesize($fullExisting) > 0) {
                return [
                    'success' => true,
                    'cached' => true,
                    'skipped' => true,
                    'message' => 'Remote image unchanged (Last-Modified matches cached copy)',
                    'local_path' => $existingLocalPath,
                    'image_url' => '/' . ltrim(str_replace('\\', '/', $existingLocalPath), '/'),
                    'timestamp' => $existing['timestamp'],
                    'snapshot_time' => $existingMeta['snapshot_time'] ?? null,
                ];
            }
        }
    }

    $now = new DateTimeImmutable('now', new DateTimeZone('UTC'));
    $snapshotTime = null;
    if ($timestampOverride instanceof DateTimeInterface) {
        $snapshotTime = DateTimeImmutable::createFromInterface($timestampOverride);
    } elseif ($lastModified instanceof DateTimeImmutable) {
        $snapshotTime = $lastModified;
    } else {
        $snapshotTime = $now;
    }

    $pathInfo = pathinfo(parse_url($imageUrl, PHP_URL_PATH) ?? '');
    $extension = isset($pathInfo['extension']) ? strtolower($pathInfo['extension']) : '';
    if ($extension === '') {
        $extension = match ($contentType) {
            'image/png' => 'png',
            'image/gif' => 'gif',
            'image/webp' => 'webp',
            default => 'jpg',
        };
    }

    $safeSource = preg_replace('/[^A-Za-z0-9_-]+/', '-', strtolower($source));
    $safeType = preg_replace('/[^A-Za-z0-9_-]+/', '-', strtolower($imageType));

    $relativeDir = $subdir . '/' . $snapshotTime->format('Y/m/d');
    $normalizedDir = str_replace('\\', '/', $relativeDir);
    $fullDir = $projectRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $normalizedDir);

    if (!is_dir($fullDir)) {
        @mkdir($fullDir, 0775, true);
    }
    if (!is_dir($fullDir)) {
        return [
            'success' => false,
            'cached' => false,
            'skipped' => false,
            'error' => 'Failed to create directory for cached image: ' . $fullDir,
        ];
    }

    $fileHash = substr(md5($imageUrl . $snapshotTime->format(DateTimeInterface::ATOM)), 0, 10);
    $fileName = sprintf('%s_%s_%s_%s.%s', $safeSource, $safeType, $snapshotTime->format('Ymd_His'), $fileHash, $extension);
    $relativePath = $normalizedDir . '/' . $fileName;
    $fullPath = $projectRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $relativePath);

    if (file_put_contents($fullPath, $body) === false) {
        return [
            'success' => false,
            'cached' => false,
            'skipped' => false,
            'error' => 'Failed to write cached image to disk: ' . $fullPath,
        ];
    }
    @chmod($fullPath, 0664);

    $snapshotIso = $snapshotTime->format(DateTimeInterface::ATOM);
    $timestampMysql = $snapshotTime->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s');

    $metadata = array_merge(
        [
            'original_url' => $imageUrl,
            'snapshot_time' => $snapshotIso,
            'downloaded_at' => $now->format(DateTimeInterface::ATOM),
            'last_modified' => $lastModified ? $lastModified->format(DateTimeInterface::ATOM) : null,
            'content_type' => $contentType,
            'content_length' => strlen($body),
            'file_name' => $fileName,
            'hash' => substr(hash('sha256', $body), 0, 32),
        ],
        is_array($metadataExtras) ? $metadataExtras : []
    );

    // Remove null values from metadata
    $metadata = array_filter($metadata, static function ($value) {
        return $value !== null && $value !== '';
    });

    $storedRelativePath = ltrim(str_replace('\\', '/', $relativePath), '/');
    // Get base path for server subdirectory
    $basePath = function_exists('getBasePath') ? getBasePath() : '';
    $webPath = '/' . $storedRelativePath;
    // Prepend base path if on server
    if ($basePath && $basePath !== '/') {
        $webPath = rtrim($basePath, '/') . $webPath;
    }

    if ($existing && !empty($existing['local_path'])) {
        $previousStoredPath = ltrim(str_replace('\\', '/', $existing['local_path']), '/');
        if ($previousStoredPath && $previousStoredPath !== $storedRelativePath) {
            $previousFullPath = $projectRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $previousStoredPath);
            if (is_file($previousFullPath)) {
                @unlink($previousFullPath);
            }
        }
    }

    $stmt = $db->prepare("SELECT id FROM solar_images WHERE source = ? AND image_type = ? AND timestamp = ? LIMIT 1");
    $stmt->execute([$source, $imageType, $timestampMysql]);
    $matchingTimestamp = $stmt->fetch(PDO::FETCH_ASSOC) ?: null;

    if ($matchingTimestamp) {
        $updateStmt = $db->prepare("
            UPDATE solar_images
            SET image_url = ?, local_path = ?, metadata = ?
            WHERE id = ?
        ");
        $updateStmt->execute([
            $imageUrl,
            $storedRelativePath,
            json_encode($metadata),
            $matchingTimestamp['id'],
        ]);
    } elseif ($existing) {
        $updateStmt = $db->prepare("
            UPDATE solar_images
            SET timestamp = ?, image_url = ?, local_path = ?, metadata = ?
            WHERE id = ?
        ");
        $updateStmt->execute([
            $timestampMysql,
            $imageUrl,
            $storedRelativePath,
            json_encode($metadata),
            $existing['id'],
        ]);
    } else {
        $insertStmt = $db->prepare("
            INSERT INTO solar_images (source, image_type, image_url, local_path, timestamp, metadata)
            VALUES (?, ?, ?, ?, ?, ?)
        ");
        $insertStmt->execute([
            $source,
            $imageType,
            $imageUrl,
            $storedRelativePath,
            $timestampMysql,
            json_encode($metadata),
        ]);
    }

    return [
        'success' => true,
        'cached' => true,
        'skipped' => false,
        'local_path' => $storedRelativePath,
        'image_url' => $webPath,
        'timestamp' => $timestampMysql,
        'snapshot_time' => $snapshotIso,
    ];
}

/**
 * Fetches a solar image for the given timestamp using the Helioviewer API,
 * stores a cached copy under assets/images/solar/YYYY/MM/, and records
 * metadata in the database.
 *
 * @param string $timestamp ISO8601 or MySQL datetime (assumed UTC)
 * @param string $channel   AIA channel (e.g., 171, 193, etc.)
 * @param array  $options   ['force' => bool] to re-download when cached
 *
 * @return array {
 *   success: bool,
 *   cached: bool,
 *   image_url: string|null, // web-accessible path for cached image
 *   local_path: string|null,
 *   image_format: string|null,
 *   job_id: string|null,
 *   fallback_url: string|null,
 *   error: string|null
 * }
 */
function downloadSolarImage(string $timestamp, string $channel = '171', array $options = []): array
{
    $forceDownload = $options['force'] ?? false;

    try {
        $date = new DateTime($timestamp, new DateTimeZone('UTC'));
    } catch (Exception $e) {
        return [
            'success' => false,
            'error' => 'Invalid timestamp: ' . $e->getMessage()
        ];
    }

    $isoString = $date->format('Y-m-d\TH:i:s\Z');
    $sanitizedChannel = preg_replace('/[^0-9A-Za-z_-]/', '', $channel) ?: '171';

    $projectRoot = realpath(__DIR__ . '/..');
    if ($projectRoot === false) {
        return [
            'success' => false,
            'error' => 'Unable to resolve project root'
        ];
    }

    $cacheRelativeDir = sprintf('assets/images/solar/%s/%s', $date->format('Y'), $date->format('m'));
    $cacheDir = $projectRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $cacheRelativeDir);

    if (!is_dir($cacheDir)) {
        @mkdir($cacheDir, 0775, true);
    }

    $fileName = sprintf('solar_%s_%s.png', strtoupper($sanitizedChannel), $date->format('Ymd_His'));
    $relativePath = $cacheRelativeDir . '/' . $fileName;
    $fullPath = $projectRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $relativePath);
    // Get base path for server subdirectory
    $basePath = function_exists('getBasePath') ? getBasePath() : '';
    $webPath = '/' . str_replace('\\', '/', $relativePath);
    // Prepend base path if on server
    if ($basePath && $basePath !== '/') {
        $webPath = rtrim($basePath, '/') . $webPath;
    }

    $db = getDB();

    $persistSolarImage = static function (PDO $db, string $source, string $imageType, string $timestampUtc, ?string $imageUrl, string $localPath, array $metadata = []) {
        $stmt = $db->prepare("SELECT id, local_path FROM solar_images WHERE source = ? AND image_type = ? AND timestamp = ? LIMIT 1");
        $stmt->execute([$source, $imageType, $timestampUtc]);
        $existing = $stmt->fetch(PDO::FETCH_ASSOC);

        $encodedMetadata = !empty($metadata) ? json_encode($metadata) : null;

        if ($existing) {
            $updateFields = [];
            $updateValues = [];

            if ($existing['local_path'] !== $localPath) {
                $updateFields[] = 'local_path = ?';
                $updateValues[] = $localPath;
            }

            if ($imageUrl) {
                $updateFields[] = 'image_url = ?';
                $updateValues[] = $imageUrl;
            }

            if ($encodedMetadata) {
                $updateFields[] = 'metadata = ?';
                $updateValues[] = $encodedMetadata;
            }

            if (!empty($updateFields)) {
                $updateValues[] = $existing['id'];
                $sql = 'UPDATE solar_images SET ' . implode(', ', $updateFields) . ' WHERE id = ?';
                $updateStmt = $db->prepare($sql);
                $updateStmt->execute($updateValues);
            }
        } else {
            $sql = "INSERT INTO solar_images (source, image_type, image_url, local_path, timestamp, metadata)
                    VALUES (?, ?, ?, ?, ?, ?)";
            $insertStmt = $db->prepare($sql);
            $insertStmt->execute([$source, $imageType, $imageUrl, $localPath, $timestampUtc, $encodedMetadata]);
        }
    };

    if (!$forceDownload && file_exists($fullPath)) {
        $persistSolarImage(
            $db,
            'helioviewer_api',
            'aia_' . $sanitizedChannel,
            $date->format('Y-m-d H:i:s'),
            null,
            $relativePath,
            [
                'channel' => $sanitizedChannel,
                'cached' => true
            ]
        );

        return [
            'success' => true,
            'cached' => true,
            'image_url' => $webPath,
            'local_path' => $relativePath,
            'image_format' => 'png',
            'source' => 'cache',
            'timestamp' => $isoString
        ];
    }

    $layers = "[SDO,AIA,AIA,{$sanitizedChannel},1,100]";
    $imageScale = 2.4;
    $width = 1024;
    $height = 1024;

    $screenshotUrl = sprintf(
        "https://api.helioviewer.org/v2/takeScreenshot/?date=%s&layers=%s&imageScale=%.1f&width=%d&height=%d&x0=0&y0=0",
        urlencode($isoString),
        urlencode($layers),
        $imageScale,
        $width,
        $height
    );

    $ch = curl_init($screenshotUrl);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
    curl_setopt($ch, CURLOPT_TIMEOUT, 20);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);
    curl_setopt($ch, CURLOPT_HEADER, true);
    curl_setopt($ch, CURLOPT_USERAGENT, 'Solar Damage Report/1.0 (+https://solar-damage-report.hc)');

    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $headerSize = curl_getinfo($ch, CURLINFO_HEADER_SIZE);
    curl_close($ch);

    if ($httpCode === 200 && $response) {
        $jsonData = substr($response, $headerSize);
        $data = json_decode($jsonData, true);

        if ($data && isset($data['id'])) {
            $jobId = $data['id'];
            $downloadUrl = "https://api.helioviewer.org/v2/downloadScreenshot/?id={$jobId}";

            $chHead = curl_init($downloadUrl);
            curl_setopt($chHead, CURLOPT_RETURNTRANSFER, true);
            curl_setopt($chHead, CURLOPT_FOLLOWLOCATION, true);
            curl_setopt($chHead, CURLOPT_TIMEOUT, 20);
            curl_setopt($chHead, CURLOPT_HEADER, true);
            curl_setopt($chHead, CURLOPT_NOBODY, true);
            curl_setopt($chHead, CURLOPT_USERAGENT, 'Solar Damage Report/1.0 (+https://solar-damage-report.hc)');

            curl_exec($chHead);
            $downloadCode = curl_getinfo($chHead, CURLINFO_HTTP_CODE);
            $downloadContentType = curl_getinfo($chHead, CURLINFO_CONTENT_TYPE);
            curl_close($chHead);

            if ($downloadCode === 200 && ($downloadContentType === 'image/png' || $downloadContentType === 'image/jpeg')) {
                $chImage = curl_init($downloadUrl);
                curl_setopt($chImage, CURLOPT_RETURNTRANSFER, true);
                curl_setopt($chImage, CURLOPT_FOLLOWLOCATION, true);
                curl_setopt($chImage, CURLOPT_TIMEOUT, 20);
                curl_setopt($chImage, CURLOPT_SSL_VERIFYPEER, true);
                curl_setopt($chImage, CURLOPT_USERAGENT, 'Solar Damage Report/1.0 (+https://solar-damage-report.hc)');
                $imageBinary = curl_exec($chImage);
                $downloadImageCode = curl_getinfo($chImage, CURLINFO_HTTP_CODE);
                curl_close($chImage);

                if ($downloadImageCode === 200 && $imageBinary) {
                    if (file_put_contents($fullPath, $imageBinary) === false) {
                        return [
                            'success' => false,
                            'error' => 'Failed to write cached image to disk'
                        ];
                    }

                    @chmod($fullPath, 0664);

                    $persistSolarImage(
                        $db,
                        'helioviewer_api',
                        'aia_' . $sanitizedChannel,
                        $date->format('Y-m-d H:i:s'),
                        $downloadUrl,
                        $relativePath,
                        [
                            'channel' => $sanitizedChannel,
                            'cached' => true,
                            'source_url' => $downloadUrl,
                            'job_id' => $jobId
                        ]
                    );

                    return [
                        'success' => true,
                        'cached' => true,
                        'image_url' => $webPath,
                        'local_path' => $relativePath,
                        'image_format' => 'png',
                        'source' => 'helioviewer_screenshot',
                        'timestamp' => $isoString,
                        'job_id' => $jobId
                    ];
                }
            }
        }
    }

    $helioviewerWebUrl = "https://helioviewer.org/?action=play&startTime=" . urlencode($isoString) .
        "&endTime=" . urlencode($isoString) .
        "&imageScale=2&observatory=SDO&instrument=AIA&detector=AIA&measurement={$sanitizedChannel}";

    return [
        'success' => false,
        'error' => 'Could not fetch solar image from Helioviewer',
        'fallback_url' => $helioviewerWebUrl,
        'timestamp' => $isoString
    ];
}

/**
 * Fetches an HMI magnetogram image with active region overlays for the given timestamp
 * using the Helioviewer API.
 *
 * @param string $timestamp ISO8601 or MySQL datetime (assumed UTC)
 * @param array  $options   ['force' => bool] to re-download when cached
 *
 * @return array {
 *   success: bool,
 *   cached: bool,
 *   image_url: string|null,
 *   local_path: string|null,
 *   image_format: string|null,
 *   source: string|null,
 *   timestamp: string|null,
 *   error: string|null
 * }
 */
function downloadHMIMagnetogram(string $timestamp, array $options = []): array
{
    $forceDownload = $options['force'] ?? false;

    try {
        $date = new DateTime($timestamp, new DateTimeZone('UTC'));
    } catch (Exception $e) {
        return [
            'success' => false,
            'error' => 'Invalid timestamp: ' . $e->getMessage()
        ];
    }

    $isoString = $date->format('Y-m-d\TH:i:s\Z');

    $projectRoot = realpath(__DIR__ . '/..');
    if ($projectRoot === false) {
        return [
            'success' => false,
            'error' => 'Unable to resolve project root'
        ];
    }

    $cacheRelativeDir = sprintf('assets/images/solar/%s/%s', $date->format('Y'), $date->format('m'));
    $cacheDir = $projectRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $cacheRelativeDir);

    if (!is_dir($cacheDir)) {
        @mkdir($cacheDir, 0775, true);
    }

    $fileName = sprintf('hmi_magnetogram_ar_%s.png', $date->format('Ymd_His'));
    $relativePath = $cacheRelativeDir . '/' . $fileName;
    $fullPath = $projectRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $relativePath);
    
    // Get base path for server subdirectory
    $basePath = function_exists('getBasePath') ? getBasePath() : '';
    $webPath = '/' . str_replace('\\', '/', $relativePath);
    // Prepend base path if on server
    if ($basePath && $basePath !== '/') {
        $webPath = rtrim($basePath, '/') . $webPath;
    }

    $db = getDB();

    $persistSolarImage = static function (PDO $db, string $source, string $imageType, string $timestampUtc, ?string $imageUrl, string $localPath, array $metadata = []) {
        $stmt = $db->prepare("SELECT id, local_path FROM solar_images WHERE source = ? AND image_type = ? AND timestamp = ? LIMIT 1");
        $stmt->execute([$source, $imageType, $timestampUtc]);
        $existing = $stmt->fetch(PDO::FETCH_ASSOC);

        $encodedMetadata = !empty($metadata) ? json_encode($metadata) : null;

        if ($existing) {
            $updateFields = [];
            $updateValues = [];

            if ($existing['local_path'] !== $localPath) {
                $updateFields[] = 'local_path = ?';
                $updateValues[] = $localPath;
            }

            if ($imageUrl) {
                $updateFields[] = 'image_url = ?';
                $updateValues[] = $imageUrl;
            }

            if ($encodedMetadata) {
                $updateFields[] = 'metadata = ?';
                $updateValues[] = $encodedMetadata;
            }

            if (!empty($updateFields)) {
                $updateValues[] = $existing['id'];
                $sql = 'UPDATE solar_images SET ' . implode(', ', $updateFields) . ' WHERE id = ?';
                $updateStmt = $db->prepare($sql);
                $updateStmt->execute($updateValues);
            }
        } else {
            $sql = "INSERT INTO solar_images (source, image_type, image_url, local_path, timestamp, metadata)
                    VALUES (?, ?, ?, ?, ?, ?)";
            $insertStmt = $db->prepare($sql);
            $insertStmt->execute([$source, $imageType, $imageUrl, $localPath, $timestampUtc, $encodedMetadata]);
        }
    };

    if (!$forceDownload && file_exists($fullPath)) {
        $persistSolarImage(
            $db,
            'helioviewer_api',
            'hmi_magnetogram_ar',
            $date->format('Y-m-d H:i:s'),
            null,
            $relativePath,
            [
                'type' => 'magnetogram',
                'ar_overlay' => true,
                'cached' => true
            ]
        );

        return [
            'success' => true,
            'cached' => true,
            'image_url' => $webPath,
            'local_path' => $relativePath,
            'image_format' => 'png',
            'source' => 'cache',
            'timestamp' => $isoString
        ];
    }

    // Use Helioviewer takeScreenshot API with HMI magnetogram and events (AR overlays)
    // Format: [SDO,HMI,HMI,magnetogram,1,100] for magnetogram
    // Add events parameter to show active region overlays
    $layers = "[SDO,HMI,HMI,magnetogram,1,100]";
    $events = "[AR]"; // Active Region overlays
    $imageScale = 2.4;
    $width = 1024;
    $height = 1024;

    $screenshotUrl = sprintf(
        "https://api.helioviewer.org/v2/takeScreenshot/?date=%s&layers=%s&events=%s&imageScale=%.1f&width=%d&height=%d&x0=0&y0=0",
        urlencode($isoString),
        urlencode($layers),
        urlencode($events),
        $imageScale,
        $width,
        $height
    );

    $ch = curl_init($screenshotUrl);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
    curl_setopt($ch, CURLOPT_TIMEOUT, 20);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);
    curl_setopt($ch, CURLOPT_HEADER, true);
    curl_setopt($ch, CURLOPT_USERAGENT, 'Solar Damage Report/1.0 (+https://solar-damage-report.hc)');

    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $headerSize = curl_getinfo($ch, CURLINFO_HEADER_SIZE);
    curl_close($ch);

    if ($httpCode === 200 && $response) {
        $jsonData = substr($response, $headerSize);
        $data = json_decode($jsonData, true);

        if ($data && isset($data['id'])) {
            $jobId = $data['id'];
            $downloadUrl = "https://api.helioviewer.org/v2/downloadScreenshot/?id={$jobId}";
            
            // Try to download with retries (screenshot may need time to generate)
            $maxAttempts = 5;
            $attempt = 0;
            $success = false;
            
            while ($attempt < $maxAttempts && !$success) {
                if ($attempt > 0) {
                    sleep(2); // Wait 2 seconds between retries
                }
                $attempt++;
                
                $chImage = curl_init($downloadUrl);
                curl_setopt($chImage, CURLOPT_RETURNTRANSFER, true);
                curl_setopt($chImage, CURLOPT_FOLLOWLOCATION, true);
                curl_setopt($chImage, CURLOPT_TIMEOUT, 30);
                curl_setopt($chImage, CURLOPT_SSL_VERIFYPEER, true);
                curl_setopt($chImage, CURLOPT_USERAGENT, 'Solar Damage Report/1.0 (+https://solar-damage-report.hc)');
                $imageBinary = curl_exec($chImage);
                $downloadImageCode = curl_getinfo($chImage, CURLINFO_HTTP_CODE);
                curl_close($chImage);

                if ($downloadImageCode === 200 && $imageBinary && strlen($imageBinary) > 100) {
                    if (file_put_contents($fullPath, $imageBinary) === false) {
                        error_log("HMI magnetogram: Failed to write cached image to disk: {$fullPath}");
                        return [
                            'success' => false,
                            'error' => 'Failed to write cached image to disk'
                        ];
                    }

                    @chmod($fullPath, 0664);

                    $persistSolarImage(
                        $db,
                        'helioviewer_api',
                        'hmi_magnetogram_ar',
                        $date->format('Y-m-d H:i:s'),
                        $downloadUrl,
                        $relativePath,
                        [
                            'type' => 'magnetogram',
                            'ar_overlay' => true,
                            'cached' => true,
                            'source_url' => $downloadUrl,
                            'job_id' => $jobId
                        ]
                    );

                    $success = true;
                    return [
                        'success' => true,
                        'cached' => true,
                        'image_url' => $webPath,
                        'local_path' => $relativePath,
                        'image_format' => 'png',
                        'source' => 'helioviewer_screenshot',
                        'timestamp' => $isoString,
                        'job_id' => $jobId
                    ];
                } elseif ($downloadImageCode === 202) {
                    // Screenshot still processing, continue retrying
                    continue;
                } else {
                    error_log("HMI magnetogram download attempt {$attempt} failed: HTTP {$downloadImageCode}, size: " . strlen($imageBinary ?? ''));
                }
            }
            
            if (!$success) {
                error_log("HMI magnetogram: Failed to download after {$maxAttempts} attempts");
            }
        } else {
            $errorResponse = substr($jsonData ?? '', 0, 500);
            error_log("HMI magnetogram screenshot request failed: HTTP {$httpCode}, response: {$errorResponse}");
            if ($data && isset($data['error'])) {
                error_log("HMI magnetogram API error: " . $data['error']);
            }
        }
    } else {
        $responseBody = $response ? substr($response, $headerSize, 500) : '';
        $errorMsg = "HMI magnetogram screenshot API call failed: HTTP {$httpCode}";
        if ($curlError) {
            $errorMsg .= ", cURL error: {$curlError}";
        }
        if ($responseBody) {
            $errorMsg .= ", response: {$responseBody}";
        }
        error_log($errorMsg);
        
        // Log the actual URL being called for debugging
        error_log("HMI magnetogram API URL: {$screenshotUrl}");
    }

    $helioviewerWebUrl = "https://helioviewer.org/?action=play&startTime=" . urlencode($isoString) .
        "&endTime=" . urlencode($isoString) .
        "&imageScale=2&observatory=SDO&instrument=HMI&detector=HMI&measurement=magnetogram&events=AR";

    return [
        'success' => false,
        'error' => 'Could not fetch HMI magnetogram from Helioviewer',
        'fallback_url' => $helioviewerWebUrl,
        'timestamp' => $isoString
    ];
}

/**
 * Fetches a solar image from NASA SDO's direct file archive
 * Uses the predictable URL structure: https://sdo.gsfc.nasa.gov/assets/img/daily/[YEAR]/[MONTH]/[DAY]/
 *
 * @param string $timestamp ISO8601 or MySQL datetime (assumed UTC)
 * @param string $wavelength Wavelength/channel (e.g., '193', '304', '131', 'HMIIC' for magnetogram)
 * @param array  $options   ['force' => bool, 'resolution' => '1024'|'4096'|'512']
 *
 * @return array {
 *   success: bool,
 *   cached: bool,
 *   image_url: string|null,
 *   local_path: string|null,
 *   image_format: string|null,
 *   source: string|null,
 *   timestamp: string|null,
 *   error: string|null
 * }
 */
function downloadSDODirectImage(string $timestamp, string $wavelength = '193', array $options = []): array
{
    $forceDownload = $options['force'] ?? false;
    $resolution = $options['resolution'] ?? '1024';

    try {
        $date = new DateTime($timestamp, new DateTimeZone('UTC'));
    } catch (Exception $e) {
        return [
            'success' => false,
            'error' => 'Invalid timestamp: ' . $e->getMessage()
        ];
    }

    $year = $date->format('Y');
    $month = $date->format('m');
    $day = $date->format('d');
    $hour = $date->format('H');
    $minute = $date->format('i');
    $second = $date->format('s');

    // Round to nearest available image (SDO images are typically every 12 seconds for AIA, every 45 seconds for HMI)
    // For simplicity, round to nearest minute and try a few seconds around that time
    $baseDir = "https://sdo.gsfc.nasa.gov/assets/img/daily/{$year}/{$month}/{$day}/";
    
    // Format: YYYYMMDD_HHMMSS_RESOLUTION_WAVELENGTH.jpg
    // Try the exact time first, then try times within 2 minutes
    $timeVariations = [];
    $exactTime = sprintf('%s%s%s_%s%s%s', $year, $month, $day, $hour, $minute, $second);
    $timeVariations[] = $exactTime;
    
    // Add variations: ±12 seconds, ±24 seconds, ±36 seconds, ±48 seconds, ±60 seconds
    for ($offset = 12; $offset <= 60; $offset += 12) {
        $variationDate = clone $date;
        $variationDate->modify("+{$offset} seconds");
        $timeVariations[] = $variationDate->format('Ymd_His');
        
        $variationDate = clone $date;
        $variationDate->modify("-{$offset} seconds");
        $timeVariations[] = $variationDate->format('Ymd_His');
    }

    // Determine file extension and format based on wavelength
    $wavelengthCode = strtoupper($wavelength);
    if ($wavelengthCode === 'HMIIC' || $wavelengthCode === 'MAGNETOGRAM') {
        $wavelengthCode = 'HMIIC';
        $imageType = 'hmi_magnetogram';
    } elseif (is_numeric($wavelength)) {
        $wavelengthCode = str_pad($wavelength, 4, '0', STR_PAD_LEFT); // e.g., 193 -> 0193
        $imageType = 'aia_' . $wavelength;
    } else {
        $imageType = 'sdo_' . strtolower($wavelength);
    }

    $projectRoot = realpath(__DIR__ . '/..');
    if ($projectRoot === false) {
        return [
            'success' => false,
            'error' => 'Unable to resolve project root'
        ];
    }

    $cacheRelativeDir = sprintf('assets/images/solar/%s/%s', $year, $month);
    $cacheDir = $projectRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $cacheRelativeDir);

    if (!is_dir($cacheDir)) {
        @mkdir($cacheDir, 0775, true);
    }

    // Try each time variation
    foreach ($timeVariations as $timeStr) {
        $fileName = "{$timeStr}_{$resolution}_{$wavelengthCode}.jpg";
        $remoteUrl = $baseDir . $fileName;
        
        // Check if already cached
        $localFileName = "sdo_{$timeStr}_{$resolution}_{$wavelengthCode}.jpg";
        $relativePath = $cacheRelativeDir . '/' . $localFileName;
        $fullPath = $projectRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $relativePath);
        // Get base path for server subdirectory
        $basePath = function_exists('getBasePath') ? getBasePath() : '';
        $webPath = '/' . str_replace('\\', '/', $relativePath);
        // Prepend base path if on server
        if ($basePath && $basePath !== '/') {
            $webPath = rtrim($basePath, '/') . $webPath;
        }

        if (!$forceDownload && file_exists($fullPath)) {
            // Already cached, return it
            $db = getDB();
            $persistSolarImage = static function (PDO $db, string $source, string $imageType, string $timestampUtc, ?string $imageUrl, string $localPath, array $metadata = []) {
                $stmt = $db->prepare("SELECT id, local_path FROM solar_images WHERE source = ? AND image_type = ? AND timestamp = ? LIMIT 1");
                $stmt->execute([$source, $imageType, $timestampUtc]);
                $existing = $stmt->fetch(PDO::FETCH_ASSOC);

                $encodedMetadata = !empty($metadata) ? json_encode($metadata) : null;

                if (!$existing) {
                    $sql = "INSERT INTO solar_images (source, image_type, image_url, local_path, timestamp, metadata)
                            VALUES (?, ?, ?, ?, ?, ?)";
                    $insertStmt = $db->prepare($sql);
                    $insertStmt->execute([$source, $imageType, $imageUrl, $localPath, $timestampUtc, $encodedMetadata]);
                }
            };

            $timestampUtc = $date->format('Y-m-d H:i:s');
            $persistSolarImage($db, 'sdo_direct', $imageType, $timestampUtc, $remoteUrl, $relativePath, [
                'wavelength' => $wavelength,
                'resolution' => $resolution,
                'source_url' => $remoteUrl
            ]);

            return [
                'success' => true,
                'cached' => true,
                'image_url' => $webPath,
                'local_path' => $relativePath,
                'image_format' => 'jpg',
                'source' => 'sdo_direct',
                'timestamp' => $date->format('Y-m-d\TH:i:s\Z')
            ];
        }

        // Try to download
        $ch = curl_init($remoteUrl);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
        curl_setopt($ch, CURLOPT_TIMEOUT, 15);
        curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);
        curl_setopt($ch, CURLOPT_USERAGENT, 'Solar Damage Report/1.0 (+https://solar-damage-report.hc)');
        curl_setopt($ch, CURLOPT_NOBODY, true);
        curl_setopt($ch, CURLOPT_HEADER, true);

        curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($httpCode === 200) {
            // File exists, download it
            $ch = curl_init($remoteUrl);
            curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
            curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
            curl_setopt($ch, CURLOPT_TIMEOUT, 30);
            curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);
            curl_setopt($ch, CURLOPT_USERAGENT, 'Solar Damage Report/1.0 (+https://solar-damage-report.hc)');
            $imageBinary = curl_exec($ch);
            $downloadCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);

            if ($downloadCode === 200 && $imageBinary && strlen($imageBinary) > 100) {
                if (file_put_contents($fullPath, $imageBinary) === false) {
                    continue; // Try next variation
                }

                @chmod($fullPath, 0664);

                // Extract actual timestamp from filename
                if (preg_match('/(\d{8})_(\d{6})/', $timeStr, $matches)) {
                    $fileDate = DateTime::createFromFormat('Ymd His', $matches[1] . ' ' . $matches[2], new DateTimeZone('UTC'));
                    if ($fileDate) {
                        $timestampUtc = $fileDate->format('Y-m-d H:i:s');
                    } else {
                        $timestampUtc = $date->format('Y-m-d H:i:s');
                    }
                } else {
                    $timestampUtc = $date->format('Y-m-d H:i:s');
                }

                $db = getDB();
                $persistSolarImage = static function (PDO $db, string $source, string $imageType, string $timestampUtc, ?string $imageUrl, string $localPath, array $metadata = []) {
                    $stmt = $db->prepare("SELECT id, local_path FROM solar_images WHERE source = ? AND image_type = ? AND timestamp = ? LIMIT 1");
                    $stmt->execute([$source, $imageType, $timestampUtc]);
                    $existing = $stmt->fetch(PDO::FETCH_ASSOC);

                    $encodedMetadata = !empty($metadata) ? json_encode($metadata) : null;

                    if ($existing) {
                        $updateFields = [];
                        $updateValues = [];

                        if ($existing['local_path'] !== $localPath) {
                            $updateFields[] = 'local_path = ?';
                            $updateValues[] = $localPath;
                        }

                        if ($imageUrl) {
                            $updateFields[] = 'image_url = ?';
                            $updateValues[] = $imageUrl;
                        }

                        if ($encodedMetadata) {
                            $updateFields[] = 'metadata = ?';
                            $updateValues[] = $encodedMetadata;
                        }

                        if (!empty($updateFields)) {
                            $updateValues[] = $existing['id'];
                            $sql = 'UPDATE solar_images SET ' . implode(', ', $updateFields) . ' WHERE id = ?';
                            $updateStmt = $db->prepare($sql);
                            $updateStmt->execute($updateValues);
                        }
                    } else {
                        $sql = "INSERT INTO solar_images (source, image_type, image_url, local_path, timestamp, metadata)
                                VALUES (?, ?, ?, ?, ?, ?)";
                        $insertStmt = $db->prepare($sql);
                        $insertStmt->execute([$source, $imageType, $imageUrl, $localPath, $timestampUtc, $encodedMetadata]);
                    }
                };

                $persistSolarImage($db, 'sdo_direct', $imageType, $timestampUtc, $remoteUrl, $relativePath, [
                    'wavelength' => $wavelength,
                    'resolution' => $resolution,
                    'source_url' => $remoteUrl,
                    'actual_timestamp' => $timestampUtc
                ]);

                return [
                    'success' => true,
                    'cached' => true,
                    'image_url' => $webPath,
                    'local_path' => $relativePath,
                    'image_format' => 'jpg',
                    'source' => 'sdo_direct',
                    'timestamp' => $date->format('Y-m-d\TH:i:s\Z')
                ];
            }
        }
    }

    return [
        'success' => false,
        'error' => 'Could not find SDO image at specified time',
        'timestamp' => $date->format('Y-m-d\TH:i:s\Z')
    ];
}

/**
 * Fetches a SOHO LASCO coronagraph image for CME observation
 * Uses SOHO's archive structure: https://sohowww.nascom.nasa.gov/data/REPROCESSING/Completed/[YEAR]/c3/[DATE]/
 *
 * @param string $timestamp ISO8601 or MySQL datetime (assumed UTC)
 * @param string $instrument 'c2' or 'c3' (default: 'c3')
 * @param array  $options   ['force' => bool]
 *
 * @return array {
 *   success: bool,
 *   cached: bool,
 *   image_url: string|null,
 *   local_path: string|null,
 *   image_format: string|null,
 *   source: string|null,
 *   timestamp: string|null,
 *   error: string|null
 * }
 */
function downloadSOHOLASCOImage(string $timestamp, string $instrument = 'c3', array $options = []): array
{
    $forceDownload = $options['force'] ?? false;
    $instrument = strtolower($instrument);
    if ($instrument !== 'c2' && $instrument !== 'c3') {
        $instrument = 'c3';
    }

    try {
        $date = new DateTime($timestamp, new DateTimeZone('UTC'));
    } catch (Exception $e) {
        return [
            'success' => false,
            'error' => 'Invalid timestamp: ' . $e->getMessage()
        ];
    }

    $year = $date->format('Y');
    $month = $date->format('m');
    $day = $date->format('d');
    $hour = $date->format('H');
    $minute = $date->format('i');
    $dateStr = $date->format('Ymd');

    // SOHO images are typically taken every 12 minutes, so round to nearest 12-minute interval
    $roundedMinute = round($minute / 12) * 12;
    if ($roundedMinute >= 60) {
        $roundedMinute = 0;
        $hour = (int)$hour + 1;
        if ($hour >= 24) {
            $hour = 0;
            $date->modify('+1 day');
            $dateStr = $date->format('Ymd');
        }
    }

    $baseDir = "https://sohowww.nascom.nasa.gov/data/REPROCESSING/Completed/{$year}/{$instrument}/{$dateStr}/";
    
    // Format: YYYYMMDD_HHMM_c3_1024.jpg (or c2_1024.jpg)
    // Try times within ±12 minutes
    $timeVariations = [];
    $baseTime = sprintf('%s%s%s_%02d%02d', $dateStr, $hour, str_pad($roundedMinute, 2, '0', STR_PAD_LEFT));
    $timeVariations[] = $baseTime;
    
    // Add variations: ±12 minutes, ±24 minutes
    for ($offset = 12; $offset <= 24; $offset += 12) {
        $variationDate = clone $date;
        $variationDate->modify("+{$offset} minutes");
        $timeVariations[] = $variationDate->format('Ymd_Hi');
        
        $variationDate = clone $date;
        $variationDate->modify("-{$offset} minutes");
        $timeVariations[] = $variationDate->format('Ymd_Hi');
    }

    $projectRoot = realpath(__DIR__ . '/..');
    if ($projectRoot === false) {
        return [
            'success' => false,
            'error' => 'Unable to resolve project root'
        ];
    }

    $cacheRelativeDir = sprintf('assets/images/solar/%s/%s', $year, $month);
    $cacheDir = $projectRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $cacheRelativeDir);

    if (!is_dir($cacheDir)) {
        @mkdir($cacheDir, 0775, true);
    }

    // Try each time variation
    foreach ($timeVariations as $timeStr) {
        $fileName = "{$timeStr}_{$instrument}_1024.jpg";
        $remoteUrl = $baseDir . $fileName;
        
        // Check if already cached
        $localFileName = "soho_{$timeStr}_{$instrument}_1024.jpg";
        $relativePath = $cacheRelativeDir . '/' . $localFileName;
        $fullPath = $projectRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $relativePath);
        // Get base path for server subdirectory
        $basePath = function_exists('getBasePath') ? getBasePath() : '';
        $webPath = '/' . str_replace('\\', '/', $relativePath);
        // Prepend base path if on server
        if ($basePath && $basePath !== '/') {
            $webPath = rtrim($basePath, '/') . $webPath;
        }

        if (!$forceDownload && file_exists($fullPath)) {
            // Already cached
            $db = getDB();
            $persistSolarImage = static function (PDO $db, string $source, string $imageType, string $timestampUtc, ?string $imageUrl, string $localPath, array $metadata = []) {
                $stmt = $db->prepare("SELECT id, local_path FROM solar_images WHERE source = ? AND image_type = ? AND timestamp = ? LIMIT 1");
                $stmt->execute([$source, $imageType, $timestampUtc]);
                $existing = $stmt->fetch(PDO::FETCH_ASSOC);

                $encodedMetadata = !empty($metadata) ? json_encode($metadata) : null;

                if (!$existing) {
                    $sql = "INSERT INTO solar_images (source, image_type, image_url, local_path, timestamp, metadata)
                            VALUES (?, ?, ?, ?, ?, ?)";
                    $insertStmt = $db->prepare($sql);
                    $insertStmt->execute([$source, $imageType, $imageUrl, $localPath, $timestampUtc, $encodedMetadata]);
                }
            };

            $timestampUtc = $date->format('Y-m-d H:i:s');
            $persistSolarImage($db, 'soho_lasco', "lasco_{$instrument}", $timestampUtc, $remoteUrl, $relativePath, [
                'instrument' => $instrument,
                'source_url' => $remoteUrl
            ]);

            return [
                'success' => true,
                'cached' => true,
                'image_url' => $webPath,
                'local_path' => $relativePath,
                'image_format' => 'jpg',
                'source' => 'soho_lasco',
                'timestamp' => $date->format('Y-m-d\TH:i:s\Z')
            ];
        }

        // Try to download
        $ch = curl_init($remoteUrl);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
        curl_setopt($ch, CURLOPT_TIMEOUT, 15);
        curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);
        curl_setopt($ch, CURLOPT_USERAGENT, 'Solar Damage Report/1.0 (+https://solar-damage-report.hc)');
        curl_setopt($ch, CURLOPT_NOBODY, true);
        curl_setopt($ch, CURLOPT_HEADER, true);

        curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($httpCode === 200) {
            // File exists, download it
            $ch = curl_init($remoteUrl);
            curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
            curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
            curl_setopt($ch, CURLOPT_TIMEOUT, 30);
            curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);
            curl_setopt($ch, CURLOPT_USERAGENT, 'Solar Damage Report/1.0 (+https://solar-damage-report.hc)');
            $imageBinary = curl_exec($ch);
            $downloadCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_close($ch);

            if ($downloadCode === 200 && $imageBinary && strlen($imageBinary) > 100) {
                if (file_put_contents($fullPath, $imageBinary) === false) {
                    continue; // Try next variation
                }

                @chmod($fullPath, 0664);

                // Extract actual timestamp from filename
                if (preg_match('/(\d{8})_(\d{4})/', $timeStr, $matches)) {
                    $fileDate = DateTime::createFromFormat('Ymd Hi', $matches[1] . ' ' . $matches[2], new DateTimeZone('UTC'));
                    if ($fileDate) {
                        $timestampUtc = $fileDate->format('Y-m-d H:i:s');
                    } else {
                        $timestampUtc = $date->format('Y-m-d H:i:s');
                    }
                } else {
                    $timestampUtc = $date->format('Y-m-d H:i:s');
                }

                $db = getDB();
                $persistSolarImage = static function (PDO $db, string $source, string $imageType, string $timestampUtc, ?string $imageUrl, string $localPath, array $metadata = []) {
                    $stmt = $db->prepare("SELECT id, local_path FROM solar_images WHERE source = ? AND image_type = ? AND timestamp = ? LIMIT 1");
                    $stmt->execute([$source, $imageType, $timestampUtc]);
                    $existing = $stmt->fetch(PDO::FETCH_ASSOC);

                    $encodedMetadata = !empty($metadata) ? json_encode($metadata) : null;

                    if ($existing) {
                        $updateFields = [];
                        $updateValues = [];

                        if ($existing['local_path'] !== $localPath) {
                            $updateFields[] = 'local_path = ?';
                            $updateValues[] = $localPath;
                        }

                        if ($imageUrl) {
                            $updateFields[] = 'image_url = ?';
                            $updateValues[] = $imageUrl;
                        }

                        if ($encodedMetadata) {
                            $updateFields[] = 'metadata = ?';
                            $updateValues[] = $encodedMetadata;
                        }

                        if (!empty($updateFields)) {
                            $updateValues[] = $existing['id'];
                            $sql = 'UPDATE solar_images SET ' . implode(', ', $updateFields) . ' WHERE id = ?';
                            $updateStmt = $db->prepare($sql);
                            $updateStmt->execute($updateValues);
                        }
                    } else {
                        $sql = "INSERT INTO solar_images (source, image_type, image_url, local_path, timestamp, metadata)
                                VALUES (?, ?, ?, ?, ?, ?)";
                        $insertStmt = $db->prepare($sql);
                        $insertStmt->execute([$source, $imageType, $imageUrl, $localPath, $timestampUtc, $encodedMetadata]);
                    }
                };

                $persistSolarImage($db, 'soho_lasco', "lasco_{$instrument}", $timestampUtc, $remoteUrl, $relativePath, [
                    'instrument' => $instrument,
                    'source_url' => $remoteUrl,
                    'actual_timestamp' => $timestampUtc
                ]);

                return [
                    'success' => true,
                    'cached' => true,
                    'image_url' => $webPath,
                    'local_path' => $relativePath,
                    'image_format' => 'jpg',
                    'source' => 'soho_lasco',
                    'timestamp' => $date->format('Y-m-d\TH:i:s\Z')
                ];
            }
        }
    }

    return [
        'success' => false,
        'error' => 'Could not find SOHO LASCO image at specified time',
        'timestamp' => $date->format('Y-m-d\TH:i:s\Z')
    ];
}




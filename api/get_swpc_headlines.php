<?php
/**
 * API Endpoint: Get SWPC headlines with cached imagery.
 */

header('Content-Type: application/json');
require_once __DIR__ . '/../includes/functions.php';

$db = getDB();

try {
    $limit = isset($_GET['limit']) ? max(1, min(20, (int) $_GET['limit'])) : 6;

    $live = swpcLiveAlerts($limit);
    if (!empty($live)) {
        echo json_encode([
            'success' => true,
            'count' => count($live),
            'source' => 'swpc_alerts',
            'data' => $live,
        ]);
        exit;
    }

    $stmt = $db->prepare("
        SELECT id, headline, subheadline, description, link_url, image_url,
               local_image_path, image_metadata, published_at, created_at, updated_at
        FROM swpc_headlines
        WHERE COALESCE(published_at, created_at) >= (UTC_TIMESTAMP() - INTERVAL 14 DAY)
        ORDER BY updated_at DESC, COALESCE(published_at, created_at) DESC, id DESC
        LIMIT ?
    ");
    $stmt->execute([$limit]);
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $projectRoot = realpath(__DIR__ . '/..');
    // Get base path for server subdirectory
    $basePath = function_exists('getBasePath') ? getBasePath() : '';
    
    $mapped = array_map(static function ($row) use ($projectRoot, $basePath) {
        $imageMetadata = [];
        if (!empty($row['image_metadata'])) {
            $decoded = json_decode($row['image_metadata'], true);
            if (is_array($decoded)) {
                $imageMetadata = $decoded;
            }
        }

        $localPath = $row['local_image_path'] ?? null;
        $resolvedImage = null;
        $localExists = false;
        
        // Check if local file exists
        if ($localPath) {
            $normalized = str_replace('\\', '/', $localPath);
            $normalized = ltrim($normalized, '/');
            $fullPath = $projectRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $normalized);
            $localExists = file_exists($fullPath);
            
            if ($localExists) {
                // Use local path if file exists - prepend base path if on server
                $webPath = '/' . $normalized;
                if ($basePath && $basePath !== '/') {
                    $webPath = rtrim($basePath, '/') . $webPath;
                }
                $resolvedImage = $webPath;
            } elseif (!empty($row['image_url'])) {
                // Fall back to remote URL if local file doesn't exist
                $resolvedImage = $row['image_url'];
            }
        } elseif (!empty($row['image_url'])) {
            // No local path, use remote URL
            $resolvedImage = $row['image_url'];
        }

        return [
            'id' => (int) $row['id'],
            'headline' => $row['headline'],
            'subheadline' => $row['subheadline'],
            'description' => $row['description'],
            'link_url' => $row['link_url'],
            'image_url' => $resolvedImage,
            'published_at' => $row['published_at'],
            'created_at' => $row['created_at'],
            'updated_at' => $row['updated_at'],
            'metadata' => $imageMetadata,
            'local_exists' => $localExists,
        ];
    }, $rows);

    echo json_encode([
        'success' => true,
        'count' => count($mapped),
        'data' => $mapped,
    ]);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage(),
    ]);
}

function swpcLiveAlerts(int $limit): array {
    $raw = httpRequest('https://services.swpc.noaa.gov/products/alerts.json', [
        'timeout' => 20,
        'user_agent' => 'Sol-Earth-Dashboard',
    ]);
    if (!$raw) {
        return [];
    }

    $items = json_decode($raw, true);
    if (!is_array($items)) {
        return [];
    }

    $cutoff = new DateTimeImmutable('-14 days', new DateTimeZone('UTC'));
    $seen = [];
    $cards = [];

    foreach ($items as $item) {
        if (!is_array($item)) {
            continue;
        }

        $issued = (string)($item['issue_datetime'] ?? '');
        $stamp = substr($issued, 0, 19);
        $dt = DateTimeImmutable::createFromFormat('Y-m-d H:i:s', $stamp, new DateTimeZone('UTC'));
        if (!$dt || $dt < $cutoff) {
            continue;
        }

        $product = (string)($item['product_id'] ?? '');
        if ($product !== '' && isset($seen[$product])) {
            continue;
        }

        $card = swpcAlertCard($item, $dt, $product);
        if ($card === null) {
            continue;
        }

        if ($product !== '') {
            $seen[$product] = true;
        }
        $cards[] = $card;
        if (count($cards) >= $limit) {
            break;
        }
    }

    return $cards;
}

function swpcAlertCard(array $item, DateTimeImmutable $issued, string $product): ?array {
    $lines = preg_split('/\r\n|\n|\r/', (string)($item['message'] ?? ''));
    if (!is_array($lines)) {
        return null;
    }

    $title = '';
    $comment = '';
    $impacts = [];
    $inImpacts = false;

    foreach ($lines as $line) {
        $line = trim($line);
        if ($line === '') {
            continue;
        }
        if ($title === '' && preg_match('/^(WATCH|WARNING|ALERT|CONTINUED ALERT|CANCEL(?:LED|ED)?(?: ALERT)?|SUMMARY|EXTENDED):/i', $line)) {
            $title = $line;
            continue;
        }
        if (stripos($line, 'Comment:') === 0) {
            $comment = trim(substr($line, 8));
            $inImpacts = false;
            continue;
        }
        if (stripos($line, 'Potential Impacts:') === 0) {
            $inImpacts = true;
            continue;
        }
        if ($inImpacts && stripos($line, 'www.swpc.noaa.gov') === false) {
            $impacts[] = $line;
        }
    }

    if ($title === '') {
        return null;
    }

    $description = $comment;
    if ($impacts) {
        $impactText = implode(' ', array_slice($impacts, 0, 2));
        $description = $description !== '' ? $description . ' ' . $impactText : $impactText;
    }

    return [
        'id' => $product !== '' ? $product : $issued->format('YmdHis'),
        'headline' => $title,
        'subheadline' => 'Issued ' . $issued->format('Y-m-d H:i') . ' UTC',
        'description' => $description !== '' ? $description : null,
        'link_url' => 'https://www.swpc.noaa.gov/products/alerts-watches-and-warnings',
        'image_url' => null,
        'published_at' => $issued->format('Y-m-d H:i:s'),
        'created_at' => null,
        'updated_at' => null,
        'metadata' => [],
        'local_exists' => false,
    ];
}



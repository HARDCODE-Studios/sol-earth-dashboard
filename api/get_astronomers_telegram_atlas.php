<?php
/**
 * API Endpoint: Get Astronomer's Telegram articles related to 3I/Atlas
 * Filters articles where title or description contains "3I/Atlas"
 */

header('Content-Type: application/json');
require_once __DIR__ . '/../includes/functions.php';

$db = getDB();

try {
    $limit = isset($_GET['limit']) ? max(1, min(100, (int) $_GET['limit'])) : 50;
    $offset = isset($_GET['offset']) ? max(0, (int) $_GET['offset']) : 0;

    // Search for "3I/Atlas" in title or description
    $searchTerm = '3I/Atlas';
    
    // Get total count for pagination info
    $countStmt = $db->prepare("
        SELECT COUNT(*) as total 
        FROM astronomers_telegram
        WHERE title LIKE ? OR description LIKE ?
    ");
    $countStmt->execute(["%{$searchTerm}%", "%{$searchTerm}%"]);
    $totalCount = (int) $countStmt->fetch(PDO::FETCH_ASSOC)['total'];

    $stmt = $db->prepare("
        SELECT id, telegram_number, title, description, link_url, authors, published_at, created_at, updated_at
        FROM astronomers_telegram
        WHERE title LIKE ? OR description LIKE ?
        ORDER BY telegram_number DESC, published_at DESC, id DESC
        LIMIT ? OFFSET ?
    ");
    $stmt->execute(["%{$searchTerm}%", "%{$searchTerm}%", $limit, $offset]);
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $mapped = array_map(static function ($row) {
        return [
            'id' => (int) $row['id'],
            'telegram_number' => (int) $row['telegram_number'],
            'title' => $row['title'],
            'description' => $row['description'],
            'link_url' => $row['link_url'],
            'authors' => $row['authors'],
            'published_at' => $row['published_at'],
            'created_at' => $row['created_at'],
            'updated_at' => $row['updated_at'],
        ];
    }, $rows);

    $hasMore = ($offset + count($mapped)) < $totalCount;

    echo json_encode([
        'success' => true,
        'count' => count($mapped),
        'total' => $totalCount,
        'offset' => $offset,
        'hasMore' => $hasMore,
        'data' => $mapped,
    ]);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage(),
    ]);
}

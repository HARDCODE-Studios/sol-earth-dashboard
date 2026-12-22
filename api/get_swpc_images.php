<?php
/**
 * API Endpoint: Get SWPC Images
 * Returns JSON with images grouped by category
 */

header('Content-Type: application/json');
require_once __DIR__ . '/../includes/functions.php';

$db = getDB();

/**
 * Extract timestamp from filename
 * Handles various filename patterns:
 * - aurora_N_2025-11-11_2100.jpg → 2025-11-11 21:00:00
 * - 20250912_233438_512_HMII.jpg → 2025-09-12 23:34:38
 * - 2025-11-11_21-00.jpg → 2025-11-11 21:00:00
 * - enlil_20251113_132800.png → 2025-11-13 13:28:00
 * - 20250912_233438.png → 2025-09-12 23:34:38
 */
function extractTimestampFromFilename($fileName) {
    if (!$fileName) {
        return null;
    }
    
    // Pattern 1: YYYYMMDD_HHMMSS (e.g., 20250912_233438_512_HMII.jpg)
    if (preg_match('/(\d{4})(\d{2})(\d{2})[_\-\s](\d{2})(\d{2})(\d{2})/', $fileName, $matches)) {
        $year = $matches[1];
        $month = $matches[2];
        $day = $matches[3];
        $hour = $matches[4];
        $minute = $matches[5];
        $second = $matches[6];
        try {
            $dt = DateTime::createFromFormat('Y-m-d H:i:s', "$year-$month-$day $hour:$minute:$second", new DateTimeZone('UTC'));
            if ($dt && checkdate((int)$month, (int)$day, (int)$year) && (int)$hour < 24 && (int)$minute < 60 && (int)$second < 60) {
                return $dt->format('Y-m-d H:i:s');
            }
        } catch (Exception $e) {
            // Continue to next pattern
        }
    }
    
    // Pattern 2: aurora_N_2025-11-11_2100.jpg (date with dash, time without colon)
    if (preg_match('/(\d{4})-(\d{2})-(\d{2})[_\-\s](\d{2})(\d{2})(?!\d)/', $fileName, $matches)) {
        $year = $matches[1];
        $month = $matches[2];
        $day = $matches[3];
        $hour = $matches[4];
        $minute = $matches[5];
        try {
            if (checkdate((int)$month, (int)$day, (int)$year) && (int)$hour < 24 && (int)$minute < 60) {
                $dt = DateTime::createFromFormat('Y-m-d H:i:s', "$year-$month-$day $hour:$minute:00", new DateTimeZone('UTC'));
                if ($dt) {
                    return $dt->format('Y-m-d H:i:s');
                }
            }
        } catch (Exception $e) {
            // Continue to next pattern
        }
    }
    
    // Pattern 3: 2025-11-11_21-00.jpg or 2025-11-11_21:00.jpg (date with dash, time with dash/colon)
    if (preg_match('/(\d{4})-(\d{2})-(\d{2})[_\-\s](\d{2})[:\-](\d{2})/', $fileName, $matches)) {
        $year = $matches[1];
        $month = $matches[2];
        $day = $matches[3];
        $hour = $matches[4];
        $minute = $matches[5];
        try {
            if (checkdate((int)$month, (int)$day, (int)$year) && (int)$hour < 24 && (int)$minute < 60) {
                $dt = DateTime::createFromFormat('Y-m-d H:i:s', "$year-$month-$day $hour:$minute:00", new DateTimeZone('UTC'));
                if ($dt) {
                    return $dt->format('Y-m-d H:i:s');
                }
            }
        } catch (Exception $e) {
            // Continue to next pattern
        }
    }
    
    // Pattern 4: YYYYMMDD_HHMM (e.g., enlil_20251113_1328.png - 4 digit time)
    if (preg_match('/(\d{4})(\d{2})(\d{2})[_\-\s](\d{2})(\d{2})(?!\d)/', $fileName, $matches)) {
        $year = $matches[1];
        $month = $matches[2];
        $day = $matches[3];
        $hour = $matches[4];
        $minute = $matches[5];
        try {
            if (checkdate((int)$month, (int)$day, (int)$year) && (int)$hour < 24 && (int)$minute < 60) {
                $dt = DateTime::createFromFormat('Y-m-d H:i:s', "$year-$month-$day $hour:$minute:00", new DateTimeZone('UTC'));
                if ($dt) {
                    return $dt->format('Y-m-d H:i:s');
                }
            }
        } catch (Exception $e) {
            // Continue to next pattern
        }
    }
    
    // Pattern 5: YYYYMMDD (date only, no time) - use 00:00:00
    if (preg_match('/(\d{4})(\d{2})(\d{2})(?![_\-\d])/', $fileName, $matches)) {
        $year = $matches[1];
        $month = $matches[2];
        $day = $matches[3];
        try {
            if (checkdate((int)$month, (int)$day, (int)$year)) {
                $dt = DateTime::createFromFormat('Y-m-d H:i:s', "$year-$month-$day 00:00:00", new DateTimeZone('UTC'));
                if ($dt) {
                    return $dt->format('Y-m-d H:i:s');
                }
            }
        } catch (Exception $e) {
            // Continue
        }
    }
    
    return null;
}

try {
    $categoryFilter = $_GET['category'] ?? null;
    
    // Build query
    $sql = "
        SELECT 
            id,
            file_path,
            file_name,
            directory,
            category,
            last_modified,
            file_size,
            image_url,
            local_path,
            cached_at,
            metadata
        FROM swpc_images
    ";
    
    $params = [];
    if ($categoryFilter) {
        $sql .= " WHERE category = ?";
        $params[] = $categoryFilter;
    }
    
    $sql .= " ORDER BY category, file_name";
    
    $stmt = $db->prepare($sql);
    $stmt->execute($params);
    
    $images = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    // Group by category and handle duplicates
    $categories = [];
    $latestFiles = []; // Track latest files to avoid duplicates (e.g., latest.jpg)
    $projectRoot = realpath(__DIR__ . '/..');
    
    foreach ($images as $image) {
        $category = $image['category'];
        
        if (!isset($categories[$category])) {
            $categories[$category] = [];
        }
        
        // Parse metadata JSON
        $metadata = [];
        if ($image['metadata']) {
            try {
                $metadata = json_decode($image['metadata'], true) ?: [];
            } catch (Exception $e) {
                $metadata = [];
            }
        }
        
        // Check if file is "latest.jpg" or similar - only keep the most recent one per directory/category
        $fileName = strtolower($image['file_name']);
        $isLatestFile = ($fileName === 'latest.jpg' || $fileName === 'latest.png' || 
                        $fileName === 'latest.gif' || preg_match('/^latest\./', $fileName));
        
        if ($isLatestFile) {
            // Create unique key for this category and directory combination
            $key = $category . '::' . ($image['directory'] ?? 'root');
            $lastModified = $image['last_modified'] ? strtotime($image['last_modified']) : 0;
            
            // Track the most recent latest.jpg per category/directory
            if (!isset($latestFiles[$key])) {
                // First latest file for this key
                $latestFiles[$key] = [
                    'id' => (int)$image['id'],
                    'timestamp' => $lastModified,
                    'directory' => $image['directory'] ?? ''
                ];
            } else {
                // Already have a latest file for this key - compare timestamps
                if ($lastModified > $latestFiles[$key]['timestamp']) {
                    // This one is newer, replace the old one
                    $latestFiles[$key] = [
                        'id' => (int)$image['id'],
                        'timestamp' => $lastModified,
                        'directory' => $image['directory'] ?? ''
                    ];
                } else {
                    // This one is older or same, skip it
                    continue;
                }
            }
        }
        
        // Check if local file exists
        $localExists = false;
        if ($image['local_path']) {
            $normalized = str_replace('\\', '/', $image['local_path']);
            $normalized = ltrim($normalized, '/');
            $fullPath = $projectRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $normalized);
            $localExists = file_exists($fullPath);
        }
        
        // Determine which URL to use (prefer local if exists, otherwise use remote)
        $displayUrl = null;
        if ($localExists && $image['local_path']) {
            $displayUrl = '/' . ltrim($image['local_path'], '/');
        } elseif ($image['image_url']) {
            // Use remote URL - frontend will handle failed loads by hiding them
            $displayUrl = $image['image_url'];
        }
        
        // Skip if no valid URL
        if (!$displayUrl) {
            continue;
        }
        
        // Extract timestamp from filename first (most accurate for image capture time)
        $timestamp = extractTimestampFromFilename($image['file_name']);
        
        // Fall back to metadata if filename doesn't contain timestamp
        if (!$timestamp && isset($metadata['timestamp'])) {
            $timestamp = $metadata['timestamp'];
        } elseif (!$timestamp && isset($metadata['created_at'])) {
            $timestamp = $metadata['created_at'];
        } elseif (!$timestamp && isset($metadata['date'])) {
            $timestamp = $metadata['date'];
        } elseif (!$timestamp) {
            // Last resort: use last_modified (server file modification time)
            $timestamp = $image['last_modified'];
        }
        
        $categories[$category][] = [
            'id' => (int)$image['id'],
            'name' => $image['file_name'],
            'file_path' => $image['file_path'],
            'directory' => $image['directory'],
            'url' => $image['image_url'],
            'local_path' => $image['local_path'] ? '/' . ltrim($image['local_path'], '/') : null,
            'display_url' => $displayUrl,
            'last_modified' => $image['last_modified'],
            'timestamp' => $timestamp, // Add timestamp field
            'size' => (int)$image['file_size'],
            'cached' => !empty($image['cached_at']),
            'cached_at' => $image['cached_at'],
            'local_exists' => $localExists,
            'metadata' => $metadata
        ];
    }
    
    // Sort categories alphabetically
    ksort($categories);
    
    echo json_encode([
        'success' => true,
        'categories' => $categories,
        'total_images' => count($images),
        'total_categories' => count($categories)
    ], JSON_PRETTY_PRINT);
    
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage()
    ]);
}


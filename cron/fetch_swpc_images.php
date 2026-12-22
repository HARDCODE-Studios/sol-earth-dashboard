<?php
/**
 * Fetch NOAA SWPC Images Directory Listing
 * Recursively scans https://services.swpc.noaa.gov/images/ and all subdirectories
 * Parses HTML directory listings and stores metadata in swpc_images table
 */

require_once __DIR__ . '/../includes/functions.php';

logMessage('Starting SWPC images directory scan');

$baseUrl = 'https://services.swpc.noaa.gov/images/';
$db = getDB();

// Ensure table exists
$db->exec("
    CREATE TABLE IF NOT EXISTS swpc_images (
        id INT PRIMARY KEY AUTO_INCREMENT,
        file_path VARCHAR(500) NOT NULL,
        file_name VARCHAR(255) NOT NULL,
        directory VARCHAR(500) DEFAULT '',
        category VARCHAR(50) NOT NULL,
        last_modified DATETIME,
        file_size INT DEFAULT 0,
        image_url VARCHAR(1000) NOT NULL,
        local_path VARCHAR(500),
        cached_at DATETIME,
        metadata JSON,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_category (category),
        INDEX idx_directory (directory),
        INDEX idx_last_modified (last_modified),
        INDEX idx_file_path (file_path),
        UNIQUE KEY idx_unique_file_path (file_path)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
");

/**
 * Categorize image based on filename and directory
 */
function categorizeImage($fileName, $directory) {
    $fileNameLower = strtolower($fileName);
    $dirLower = strtolower($directory);
    
    // ACE images
    if (preg_match('/^ace-(epam|mag|sis|swepam|tracking)/', $fileNameLower)) {
        return 'ACE';
    }
    
    // D-RAP images
    if (preg_match('/^drap[_\-]/', $fileNameLower)) {
        return 'D-RAP';
    }
    
    // Aurora images
    if (strpos($fileNameLower, 'aurora') !== false) {
        return 'Aurora';
    }
    
    // Geospace images
    if (strpos($fileNameLower, 'geospace') !== false) {
        return 'Geospace';
    }
    
    // Station data
    if (preg_match('/^(station|boulder)/', $fileNameLower)) {
        return 'Station Data';
    }
    
    // SEAESRT images
    if (strpos($fileNameLower, 'seaesrt') !== false) {
        return 'SEAESRT';
    }
    
    // Notifications
    if (strpos($fileNameLower, 'notification') !== false) {
        return 'Notifications';
    }
    
    // Synoptic map
    if (strpos($fileNameLower, 'synoptic') !== false) {
        return 'Synoptic';
    }
    
    // SOHO/LASCO (from animations subdirectory)
    if (strpos($dirLower, 'lasco') !== false || strpos($dirLower, 'soho') !== false) {
        return 'SOHO/LASCO';
    }
    
    // Other animations
    if (strpos($dirLower, 'animations') !== false) {
        return 'Animations';
    }
    
    // Flares
    if (strpos($dirLower, 'flares') !== false) {
        return 'Flares';
    }
    
    // Other
    return 'Other';
}

/**
 * Parse HTML directory listing
 */
function parseDirectoryListing($html, $baseUrl, $currentDir = '') {
    $files = [];
    $directories = [];
    
    // Match table rows with file/directory links
    // Pattern: <a href="filename">filename</a> followed by date and size
    if (preg_match_all('/<a\s+href=["\']([^"\']+)["\'][^>]*>([^<]+)<\/a>\s+(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2})\s+([\dKM]+|[\-])/i', $html, $matches, PREG_SET_ORDER)) {
        foreach ($matches as $match) {
            $href = html_entity_decode(trim($match[1]));
            $name = html_entity_decode(trim($match[2]));
            $dateStr = trim($match[3]);
            $sizeStr = trim($match[4]);
            
            // Skip parent directory
            if ($href === '../' || $href === 'Parent Directory' || $name === 'Parent Directory') {
                continue;
            }
            
            // Skip if it's a directory link (ends with /)
            if (substr($href, -1) === '/') {
                $directories[] = $href;
                continue;
            }
            
            // Parse date
            $lastModified = null;
            if ($dateStr && $dateStr !== '-') {
                try {
                    $dt = DateTime::createFromFormat('Y-m-d H:i', $dateStr, new DateTimeZone('UTC'));
                    if ($dt) {
                        $lastModified = $dt->format('Y-m-d H:i:s');
                    }
                } catch (Exception $e) {
                    // Ignore date parse errors
                }
            }
            
            // Parse size
            $fileSize = 0;
            if ($sizeStr && $sizeStr !== '-') {
                $sizeStr = strtoupper(trim($sizeStr));
                if (preg_match('/^(\d+(?:\.\d+)?)\s*([KM]?)$/', $sizeStr, $sizeMatch)) {
                    $size = floatval($sizeMatch[1]);
                    $unit = $sizeMatch[2] ?? '';
                    if ($unit === 'K') {
                        $fileSize = intval($size * 1024);
                    } elseif ($unit === 'M') {
                        $fileSize = intval($size * 1024 * 1024);
                    } else {
                        $fileSize = intval($size);
                    }
                }
            }
            
            // Build file path
            $filePath = $currentDir . $name;
            $filePath = ltrim($filePath, '/');
            
            // Build full URL
            $fullUrl = rtrim($baseUrl, '/') . '/' . $filePath;
            
            $files[] = [
                'file_path' => $filePath,
                'file_name' => $name,
                'directory' => rtrim($currentDir, '/'),
                'last_modified' => $lastModified,
                'file_size' => $fileSize,
                'image_url' => $fullUrl,
                'category' => categorizeImage($name, $currentDir),
            ];
        }
    }
    
    return ['files' => $files, 'directories' => $directories];
}

/**
 * Recursively scan directory
 */
function scanDirectory($url, $currentDir = '', $visited = []) {
    global $db, $baseUrl;
    
    // Prevent infinite loops
    $urlKey = rtrim($url, '/');
    if (isset($visited[$urlKey])) {
        return [];
    }
    $visited[$urlKey] = true;
    
    logMessage("Scanning directory: $url");
    
    $html = httpRequest($url);
    if (!$html) {
        logMessage("Failed to fetch directory: $url", 'WARNING');
        return [];
    }
    
    $result = parseDirectoryListing($html, $baseUrl, $currentDir);
    $allFiles = $result['files'];
    
    // Process subdirectories
    foreach ($result['directories'] as $subdir) {
        $subdirUrl = rtrim($url, '/') . '/' . $subdir;
        $subdirPath = rtrim($currentDir, '/') . '/' . $subdir;
        $subFiles = scanDirectory($subdirUrl, $subdirPath, $visited);
        $allFiles = array_merge($allFiles, $subFiles);
    }
    
    return $allFiles;
}

// Start scanning from root
$allFiles = scanDirectory($baseUrl);

logMessage(sprintf('Found %d files total', count($allFiles)));

// Insert/update files in database
$inserted = 0;
$updated = 0;
$skipped = 0;

$stmt = $db->prepare("
    INSERT INTO swpc_images 
    (file_path, file_name, directory, category, last_modified, file_size, image_url, metadata)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
        file_name = VALUES(file_name),
        directory = VALUES(directory),
        category = VALUES(category),
        last_modified = VALUES(last_modified),
        file_size = VALUES(file_size),
        image_url = VALUES(image_url),
        updated_at = CURRENT_TIMESTAMP
");

foreach ($allFiles as $file) {
    $metadata = json_encode([
        'scanned_at' => getCurrentUTC(),
        'source' => 'swpc_images_directory'
    ]);
    
    try {
        $stmt->execute([
            $file['file_path'],
            $file['file_name'],
            $file['directory'],
            $file['category'],
            $file['last_modified'],
            $file['file_size'],
            $file['image_url'],
            $metadata
        ]);
        
        if ($stmt->rowCount() > 0) {
            if ($db->lastInsertId()) {
                $inserted++;
            } else {
                $updated++;
            }
        } else {
            $skipped++;
        }
    } catch (PDOException $e) {
        logMessage("Error inserting file {$file['file_path']}: " . $e->getMessage(), 'ERROR');
    }
}

logMessage(sprintf(
    'SWPC images scan complete: %d inserted, %d updated, %d skipped',
    $inserted,
    $updated,
    $skipped
));

exit(0);


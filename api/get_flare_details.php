<?php
/**
 * API Endpoint: Get Flare Details
 * Returns detailed information about a specific solar flare including images
 * Fetches images in real-time if not found in database
 */

header('Content-Type: application/json');
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/solar_image_helper.php';

$db = getDB();

try {
    $result = [
        'success' => false,
        'data' => null,
        'error' => null
    ];
    
    $flareId = isset($_GET['id']) ? (int)$_GET['id'] : null;
    $intensity = isset($_GET['intensity']) ? $_GET['intensity'] : null;
    $peakTime = isset($_GET['peak_time']) ? $_GET['peak_time'] : null;
    
    if (!$flareId && !$intensity && !$peakTime) {
        $result['error'] = 'Missing required parameters: id, intensity, or peak_time';
        echo json_encode($result);
        exit;
    }
    
    // Build query
    $where = [];
    $params = [];
    
    if ($flareId) {
        $where[] = "id = ?";
        $params[] = $flareId;
    } else {
        if ($intensity) {
            $where[] = "intensity = ?";
            $params[] = $intensity;
        }
        if ($peakTime) {
            $where[] = "(peak_time = ? OR start_time = ?)";
            $params[] = $peakTime;
            $params[] = $peakTime;
        }
    }
    
    $sql = "SELECT * FROM solar_events WHERE event_type = 'solar_flare'";
    if (!empty($where)) {
        $sql .= " AND " . implode(" AND ", $where);
    }
    $sql .= " ORDER BY COALESCE(peak_time, start_time) DESC LIMIT 1";
    
    $stmt = $db->prepare($sql);
    $stmt->execute($params);
    $flare = $stmt->fetch(PDO::FETCH_ASSOC);
    
    if ($flare) {
        // Get solar images around the flare peak time (±2 hours)
        // Explicitly use UTC timezone since database timestamps are stored in UTC
        $eventTime = new DateTime($flare['peak_time'] ?: $flare['start_time'], new DateTimeZone('UTC'));
        $startTime = (clone $eventTime)->sub(new DateInterval('PT36H'))->format('Y-m-d H:i:s');
        $endTime = (clone $eventTime)->add(new DateInterval('PT36H'))->format('Y-m-d H:i:s');
        
        $imgStmt = $db->prepare("
            SELECT * FROM solar_images 
            WHERE timestamp BETWEEN ? AND ?
            ORDER BY ABS(TIMESTAMPDIFF(SECOND, timestamp, ?)), timestamp DESC
            LIMIT 50
        ");
        $eventTimeStr = $eventTime->format('Y-m-d H:i:s');
        $imgStmt->execute([$startTime, $endTime, $eventTimeStr]);
        $images = $imgStmt->fetchAll(PDO::FETCH_ASSOC);
        
        // Also check for HMI magnetogram images in the database
        $hmiStmt = $db->prepare("
            SELECT * FROM solar_images 
            WHERE timestamp BETWEEN ? AND ?
            AND (image_type LIKE '%magnetogram%' OR image_type LIKE '%hmi%')
            ORDER BY ABS(TIMESTAMPDIFF(SECOND, timestamp, ?))
            LIMIT 5
        ");
        $hmiStmt->execute([$startTime, $endTime, $eventTimeStr]);
        $hmiImages = $hmiStmt->fetchAll(PDO::FETCH_ASSOC);
        
        // Merge HMI images into main images array
        foreach ($hmiImages as $hmiImg) {
            // Check if we already have this image
            $exists = false;
            foreach ($images as $existing) {
                if (isset($existing['id']) && isset($hmiImg['id']) && $existing['id'] === $hmiImg['id']) {
                    $exists = true;
                    break;
                }
            }
            if (!$exists) {
                $images[] = $hmiImg;
            }
        }
        
        // Check if we have images close enough to the peak time (within 30 minutes)
        $needsFetch = empty($images);
        if (!$needsFetch) {
            $eventTimeMs = $eventTime->getTimestamp();
            $closestDiff = PHP_INT_MAX;
            foreach ($images as $img) {
                if (!empty($img['timestamp'])) {
                    try {
                        $imgTime = new DateTime($img['timestamp'], new DateTimeZone('UTC'));
                        $diff = abs($imgTime->getTimestamp() - $eventTimeMs);
                        if ($diff < $closestDiff) {
                            $closestDiff = $diff;
                        }
                    } catch (Exception $e) {
                        // Skip invalid timestamps
                    }
                }
            }
            $needsFetch = ($closestDiff > 30 * 60);
        }

        // Stored frames only. A live download of several channels blocks this request.
        $needsFetch = false;

        if ($needsFetch) {
            // Fetch images for multiple channels around the peak time
            $channels = ['171', '193', '211', '304', '131', '94'];
            $fetchedImages = [];
            
            // Try to fetch images for different channels
            // First try SDO direct (most reliable), then fall back to Helioviewer API
            foreach ($channels as $channel) {
                $imageResult = null;
                
                // Try SDO direct first
                try {
                    $imageResult = downloadSDODirectImage($eventTimeStr, $channel, ['force' => false]);
                } catch (Exception $e) {
                    error_log("SDO direct fetch failed for channel {$channel}: " . $e->getMessage());
                }
                
                // Fall back to Helioviewer API if SDO direct failed
                if (!$imageResult || !$imageResult['success']) {
                    try {
                        $imageResult = downloadSolarImage($eventTimeStr, $channel, ['force' => false]);
                    } catch (Exception $e) {
                        error_log("Helioviewer fetch failed for channel {$channel}: " . $e->getMessage());
                    }
                }
                
                if ($imageResult && $imageResult['success'] && !empty($imageResult['image_url'])) {
                    // Extract actual timestamp from result if available
                    $imgTimestamp = $eventTimeStr;
                    if (!empty($imageResult['timestamp'])) {
                        try {
                            $resultDate = new DateTime($imageResult['timestamp'], new DateTimeZone('UTC'));
                            $imgTimestamp = $resultDate->format('Y-m-d H:i:s');
                        } catch (Exception $e) {
                            // Use original timestamp
                        }
                    }
                    
                    // Create image record for response
                    $fetchedImages[] = [
                        'image_url' => $imageResult['image_url'],
                        'resolved_image_url' => $imageResult['image_url'],
                        'local_path' => $imageResult['local_path'] ?? null,
                        'local_exists' => $imageResult['cached'] ?? false,
                        'timestamp' => $imgTimestamp,
                        'image_type' => 'aia_' . $channel,
                        'channel' => $channel,
                        'wavelength' => $channel,
                        'source' => $imageResult['source'] ?? 'sdo_direct',
                        'metadata' => json_encode([
                            'channel' => $channel,
                            'cached' => $imageResult['cached'] ?? false,
                            'source_method' => $imageResult['source'] ?? 'sdo_direct'
                        ])
                    ];
                }
            }
            
            // Try to fetch HMI magnetogram - try SDO direct first, then Helioviewer
            $hmiResult = null;
            try {
                $hmiResult = downloadSDODirectImage($eventTimeStr, 'HMIIC', ['force' => false]);
            } catch (Exception $e) {
                error_log("SDO direct HMI fetch failed: " . $e->getMessage());
            }
            
            if (!$hmiResult || !$hmiResult['success']) {
                try {
                    $hmiResult = downloadHMIMagnetogram($eventTimeStr, ['force' => false]);
                } catch (Exception $e) {
                    error_log("Helioviewer HMI fetch failed: " . $e->getMessage());
                }
            }
            
            if ($hmiResult && $hmiResult['success'] && !empty($hmiResult['image_url'])) {
                $imgTimestamp = $eventTimeStr;
                if (!empty($hmiResult['timestamp'])) {
                    try {
                        $resultDate = new DateTime($hmiResult['timestamp'], new DateTimeZone('UTC'));
                        $imgTimestamp = $resultDate->format('Y-m-d H:i:s');
                    } catch (Exception $e) {
                        // Use original timestamp
                    }
                }
                
                $fetchedImages[] = [
                    'image_url' => $hmiResult['image_url'],
                    'resolved_image_url' => $hmiResult['image_url'],
                    'local_path' => $hmiResult['local_path'] ?? null,
                    'local_exists' => $hmiResult['cached'] ?? false,
                    'timestamp' => $imgTimestamp,
                    'image_type' => 'hmi_magnetogram_ar',
                    'channel' => 'magnetogram',
                    'wavelength' => 'magnetogram',
                    'source' => $hmiResult['source'] ?? 'sdo_direct',
                    'metadata' => json_encode([
                        'type' => 'magnetogram',
                        'ar_overlay' => true,
                        'cached' => $hmiResult['cached'] ?? false,
                        'source_method' => $hmiResult['source'] ?? 'sdo_direct'
                    ])
                ];
            }
            
            // Also try to fetch SOHO LASCO C3 for CME observation
            try {
                $lascoResult = downloadSOHOLASCOImage($eventTimeStr, 'c3', ['force' => false]);
                if ($lascoResult && $lascoResult['success'] && !empty($lascoResult['image_url'])) {
                    $imgTimestamp = $eventTimeStr;
                    if (!empty($lascoResult['timestamp'])) {
                        try {
                            $resultDate = new DateTime($lascoResult['timestamp'], new DateTimeZone('UTC'));
                            $imgTimestamp = $resultDate->format('Y-m-d H:i:s');
                        } catch (Exception $e) {
                            // Use original timestamp
                        }
                    }
                    
                    $fetchedImages[] = [
                        'image_url' => $lascoResult['image_url'],
                        'resolved_image_url' => $lascoResult['image_url'],
                        'local_path' => $lascoResult['local_path'] ?? null,
                        'local_exists' => $lascoResult['cached'] ?? false,
                        'timestamp' => $imgTimestamp,
                        'image_type' => 'lasco_c3',
                        'channel' => 'lasco',
                        'wavelength' => 'lasco',
                        'source' => $lascoResult['source'] ?? 'soho_lasco',
                        'metadata' => json_encode([
                            'instrument' => 'c3',
                            'cached' => $lascoResult['cached'] ?? false
                        ])
                    ];
                }
            } catch (Exception $e) {
                error_log("Failed to fetch SOHO LASCO image: " . $e->getMessage());
            }
            
            // If we fetched some images, add them to the response
            if (!empty($fetchedImages)) {
                $images = $fetchedImages;
            }
        }
        
        // Always try to fetch HMI magnetogram if we don't have one (even if we have other images)
        $hasHMI = false;
        foreach ($images as $img) {
            if (isset($img['image_type']) && (strpos($img['image_type'], 'magnetogram') !== false || strpos($img['image_type'], 'hmi') !== false)) {
                $hasHMI = true;
                break;
            }
        }
        
        if (false && !$hasHMI) {
            // Try to fetch HMI magnetogram - try SDO direct first, then Helioviewer
            $hmiResult = null;
            try {
                $hmiResult = downloadSDODirectImage($eventTimeStr, 'HMIIC', ['force' => false]);
            } catch (Exception $e) {
                error_log("SDO direct HMI fetch failed: " . $e->getMessage());
            }
            
            if (!$hmiResult || !$hmiResult['success']) {
                try {
                    $hmiResult = downloadHMIMagnetogram($eventTimeStr, ['force' => false]);
                } catch (Exception $e) {
                    error_log("Helioviewer HMI fetch failed: " . $e->getMessage());
                }
            }
            
            if ($hmiResult && $hmiResult['success'] && !empty($hmiResult['image_url'])) {
                $imgTimestamp = $eventTimeStr;
                if (!empty($hmiResult['timestamp'])) {
                    try {
                        $resultDate = new DateTime($hmiResult['timestamp'], new DateTimeZone('UTC'));
                        $imgTimestamp = $resultDate->format('Y-m-d H:i:s');
                    } catch (Exception $e) {
                        // Use original timestamp
                    }
                }
                
                $images[] = [
                    'image_url' => $hmiResult['image_url'],
                    'resolved_image_url' => $hmiResult['image_url'],
                    'local_path' => $hmiResult['local_path'] ?? null,
                    'local_exists' => $hmiResult['cached'] ?? false,
                    'timestamp' => $imgTimestamp,
                    'image_type' => 'hmi_magnetogram_ar',
                    'channel' => 'magnetogram',
                    'wavelength' => 'magnetogram',
                    'source' => $hmiResult['source'] ?? 'sdo_direct',
                    'metadata' => json_encode([
                        'type' => 'magnetogram',
                        'ar_overlay' => true,
                        'cached' => $hmiResult['cached'] ?? false,
                        'source_method' => $hmiResult['source'] ?? 'sdo_direct'
                    ])
                ];
            } else {
                // Log the error for debugging
                error_log("HMI magnetogram fetch failed: " . ($hmiResult['error'] ?? 'Unknown error'));
            }
        }
        
        // Resolve image URLs for all images (both from database and fetched)
        $projectRoot = realpath(__DIR__ . '/..');
        $basePath = function_exists('getBasePath') ? getBasePath() : '';
        
        foreach ($images as &$img) {
            if (!empty($img['local_path'])) {
                $normalized = str_replace('\\', '/', $img['local_path']);
                $normalized = ltrim($normalized, '/');
                $fullPath = $projectRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $normalized);
                if (file_exists($fullPath)) {
                    $webPath = '/' . $normalized;
                    // Prepend base path if on server
                    if ($basePath && $basePath !== '/') {
                        $webPath = rtrim($basePath, '/') . $webPath;
                    }
                    $img['resolved_image_url'] = $webPath;
                    $img['local_exists'] = true;
                } else {
                    $img['resolved_image_url'] = $img['image_url'] ?? null;
                    $img['local_exists'] = false;
                }
            } else {
                $img['resolved_image_url'] = $img['image_url'] ?? null;
                $img['local_exists'] = false;
            }
            
            // Ensure channel/wavelength is set for display
            if (empty($img['channel']) && empty($img['wavelength']) && !empty($img['image_type'])) {
                // Handle magnetogram images
                if (strpos($img['image_type'], 'magnetogram') !== false || strpos($img['image_type'], 'hmi') !== false) {
                    $img['channel'] = 'magnetogram';
                    $img['wavelength'] = 'magnetogram';
                } elseif (strpos($img['image_type'], 'lasco') !== false) {
                    $img['channel'] = 'lasco';
                    $img['wavelength'] = 'lasco';
                } else {
                    // Extract channel from image_type (e.g., "aia_171" -> "171")
                    if (preg_match('/(\d+)/', $img['image_type'], $matches)) {
                        $img['channel'] = $matches[1];
                        $img['wavelength'] = $matches[1];
                    }
                }
            }
        }
        unset($img);
        
        $usable = [];
        $seenType = [];
        foreach ($images as $img) {
            $url = $img['resolved_image_url'] ?? $img['image_url'] ?? '';
            if (!is_string($url) || !preg_match('#^https?://#i', $url)) {
                continue;
            }
            if (stripos($url, 'helioviewer.org/?') !== false) {
                continue;
            }
            $isFile = preg_match('/\.(jpe?g|png|gif|webp)(\?|$)/i', $url) || stripos($url, 'downloadScreenshot') !== false;
            if (!$isFile) {
                continue;
            }
            $typeKey = $img['image_type'] ?? $url;
            if (isset($seenType[$typeKey])) {
                continue;
            }
            $seenType[$typeKey] = true;
            $img['resolved_image_url'] = $url;
            $usable[] = $img;
            if (count($usable) >= 12) {
                break;
            }
        }
        $flare['images'] = $usable;
        $flare['type'] = 'solar_flare';
        
        $result['success'] = true;
        $result['data'] = $flare;
    } else {
        $result['error'] = 'Flare not found';
    }
    
    echo json_encode($result);
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage(),
        'data' => null
    ]);
}


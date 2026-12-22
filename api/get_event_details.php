<?php
/**
 * API Endpoint: Get Event Details
 * Returns detailed information about a specific event (earthquake or solar event)
 */

header('Content-Type: application/json');
require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/solar_image_helper.php';

$db = getDB();

try {
    $eventId = $_GET['id'] ?? null;
    $eventType = $_GET['type'] ?? 'earthquake';
    $eventSubType = $_GET['subtype'] ?? null; // e.g. 'solar_flare', 'cme'
    $magnitude = isset($_GET['magnitude']) ? (float)$_GET['magnitude'] : null;
    $peakTimeParam = $_GET['peak_time'] ?? null;
    
    $result = [
        'success' => false,
        'data' => null,
        'error' => null
    ];
    
    if ($eventType === 'earthquake') {
        if ($eventId) {
            // Get by ID
            $stmt = $db->prepare("
                SELECT * FROM earthquakes 
                WHERE id = ? OR usgs_event_id = ?
                LIMIT 1
            ");
            $stmt->execute([$eventId, $eventId]);
        } elseif ($magnitude !== null) {
            // Get by magnitude (find closest match within timeframe)
            $stmt = $db->prepare("
                SELECT * FROM earthquakes 
                WHERE ABS(magnitude - ?) < 0.2
                AND event_time >= DATE_SUB(NOW(), INTERVAL 7 DAY)
                ORDER BY ABS(magnitude - ?), event_time DESC
                LIMIT 1
            ");
            $stmt->execute([$magnitude, $magnitude]);
        } else {
            throw new Exception('Either id or magnitude must be provided');
        }
        
        $event = $stmt->fetch(PDO::FETCH_ASSOC);
        
        if ($event) {
            // Get solar images around the event time (±2 hours)
            // Explicitly use UTC timezone since database timestamps are stored in UTC
            $eventTime = new DateTime($event['event_time'], new DateTimeZone('UTC'));
            $startTime = (clone $eventTime)->sub(new DateInterval('PT2H'))->format('Y-m-d H:i:s');
            $endTime = (clone $eventTime)->add(new DateInterval('PT2H'))->format('Y-m-d H:i:s');
            
            $imgStmt = $db->prepare("
                SELECT * FROM solar_images 
                WHERE timestamp BETWEEN ? AND ?
                ORDER BY ABS(TIMESTAMPDIFF(SECOND, timestamp, ?))
                LIMIT 20
            ");
            $eventTimeStr = $eventTime->format('Y-m-d H:i:s');
            $imgStmt->execute([$startTime, $endTime, $eventTimeStr]);
            $images = $imgStmt->fetchAll(PDO::FETCH_ASSOC);
            
            // If no images found in database, fetch them in real-time
            if (empty($images)) {
                // Fetch images for multiple channels around the event time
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
            } else {
                // Resolve image URLs for existing database images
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
                        // Extract channel from image_type (e.g., "aia_171" -> "171")
                        if (preg_match('/(\d+)/', $img['image_type'], $matches)) {
                            $img['channel'] = $matches[1];
                            $img['wavelength'] = $matches[1];
                        }
                    }
                }
                unset($img);
            }
            
            $event['images'] = $images;
            $event['type'] = 'earthquake';
            
            $result['success'] = true;
            $result['data'] = $event;
        } else {
            $result['error'] = 'Event not found';
        }
    } else {
        /**
         * Solar event details
         *
         * For now we support generic entries from the solar_events table, with optional
         * filtering by subtype (event_type) and/or peak_time. This reuses the same
         * image look‑up strategy as get_flare_details.php:
         *   1. Look for cached entries in solar_images around the event time (±2h)
         *   2. If none are found, fetch fresh SDO/AIA imagery via downloadSolarImage()
         *
         * The frontend (solar-events.js) is responsible for grouping images by source
         * and rendering them in tabular form.
         */

        // Build solar event query
        $where = [];
        $params = [];

        if ($eventId) {
            $where[] = "id = ?";
            $params[] = (int) $eventId;
        }

        if ($eventSubType) {
            $where[] = "event_type = ?";
            $params[] = $eventSubType;
        }

        if ($peakTimeParam) {
            $where[] = "(peak_time = ? OR start_time = ?)";
            $params[] = $peakTimeParam;
            $params[] = $peakTimeParam;
        }

        if (empty($where)) {
            throw new Exception('Solar event lookup requires at least id, subtype, or peak_time');
        }

        $sql = "SELECT * FROM solar_events";
        if (!empty($where)) {
            $sql .= " WHERE " . implode(" AND ", $where);
        }
        $sql .= " ORDER BY COALESCE(peak_time, start_time) DESC LIMIT 1";

        $stmt = $db->prepare($sql);
        $stmt->execute($params);
        $solarEvent = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($solarEvent) {
            // Determine representative time for imagery
            // Explicitly use UTC timezone since database timestamps are stored in UTC
            $eventTimeRaw = $solarEvent['peak_time'] ?: $solarEvent['start_time'] ?: $solarEvent['end_time'];
            if ($eventTimeRaw) {
                $eventTime = new DateTime($eventTimeRaw, new DateTimeZone('UTC'));
            } else {
                $eventTime = null;
            }

            $images = [];

            if ($eventTime) {
                $startTime = (clone $eventTime)->sub(new DateInterval('PT2H'))->format('Y-m-d H:i:s');
                $endTime = (clone $eventTime)->add(new DateInterval('PT2H'))->format('Y-m-d H:i:s');
                $eventDate = $eventTime->format('Y-m-d'); // For synoptic map matching

                // Prefer cached solar_images first (all sources)
                // Include synoptic maps from the same day
                $imgStmt = $db->prepare("
                    SELECT * FROM solar_images
                    WHERE (
                        (timestamp BETWEEN ? AND ?)
                        OR (image_type LIKE '%synoptic%' AND DATE(timestamp) = ?)
                    )
                    ORDER BY 
                        CASE WHEN image_type LIKE '%synoptic%' THEN 0 ELSE 1 END,
                        ABS(TIMESTAMPDIFF(SECOND, timestamp, ?))
                    LIMIT 50
                ");
                $eventTimeStr = $eventTime->format('Y-m-d H:i:s');
                $imgStmt->execute([$startTime, $endTime, $eventDate, $eventTimeStr]);
                $images = $imgStmt->fetchAll(PDO::FETCH_ASSOC);

                if (false && empty($images)) {
                    // No cached images – fetch a small set of SDO/AIA channels in real time
                    $channels = ['171', '193', '211', '304', '131', '94'];
                    $fetchedImages = [];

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
                            $imgTimestamp = $eventTimeStr;
                            if (!empty($imageResult['timestamp'])) {
                                try {
                                    $resultDate = new DateTime($imageResult['timestamp'], new DateTimeZone('UTC'));
                                    $imgTimestamp = $resultDate->format('Y-m-d H:i:s');
                                } catch (Exception $e) {
                                    // Use original timestamp
                                }
                            }
                            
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
                    
                    // Also try to fetch HMI magnetogram - try SDO direct first, then Helioviewer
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

                    if (!empty($fetchedImages)) {
                        $images = $fetchedImages;
                    }
                } else {
                    // Resolve URLs for cached images (any source)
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

                        // Ensure channel/wavelength is set when possible
                        if (empty($img['channel']) && empty($img['wavelength']) && !empty($img['image_type'])) {
                            // Handle magnetogram images
                            if (strpos($img['image_type'], 'magnetogram') !== false || strpos($img['image_type'], 'hmi') !== false) {
                                $img['channel'] = 'magnetogram';
                                $img['wavelength'] = 'magnetogram';
                            } elseif (strpos($img['image_type'], 'lasco') !== false) {
                                $img['channel'] = 'lasco';
                                $img['wavelength'] = 'lasco';
                            } elseif (preg_match('/(\d+)/', $img['image_type'], $matches)) {
                                $img['channel'] = $matches[1];
                                $img['wavelength'] = $matches[1];
                            }
                        }
                    }
                    unset($img);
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
                    }
                }
            }

            $solarEvent['images'] = $images;
            $solarEvent['type'] = $solarEvent['event_type'] ?? 'solar_event';

            $result['success'] = true;
            $result['data'] = $solarEvent;
        } else {
            $result['error'] = 'Solar event not found';
        }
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


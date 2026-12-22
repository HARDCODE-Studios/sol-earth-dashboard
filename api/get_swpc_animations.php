<?php
/**
 * API Endpoint: Get SWPC Animation Sequences
 * Returns image sequences from animation directories that can be played as animations
 */

header('Content-Type: application/json');
require_once __DIR__ . '/../includes/functions.php';

$db = getDB();

/**
 * Verify that a URL exists and is accessible (HEAD request)
 * Optimized for speed with short timeout
 */
function verifyFrameExists($url, $timeout = 1) {
    if (empty($url) || !is_string($url)) {
        return false;
    }
    
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => $timeout,
        CURLOPT_CONNECTTIMEOUT => min($timeout, 0.5), // Even shorter connect timeout
        CURLOPT_NOBODY => true, // HEAD request only
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_MAXREDIRS => 2, // Limit redirects for speed
        CURLOPT_SSL_VERIFYPEER => false,
        CURLOPT_SSL_VERIFYHOST => false,
        CURLOPT_USERAGENT => 'Solar Damage Report Bot/1.0'
    ]);
    
    curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $error = curl_error($ch);
    curl_close($ch);
    
    // Consider 200-399 as accessible
    return !$error && $httpCode >= 200 && $httpCode < 400;
}

/**
 * Fix malformed URLs that are missing the slash after the domain or missing 'i' in 'images'
 */
function fixSwpcUrl($url) {
    if (!$url || !is_string($url)) {
        return $url;
    }
    
    // Fix various malformed URL patterns:
    // https://services.swpc.noaa.govimages -> https://services.swpc.noaa.gov/images
    // https://services.swpc.noaa.govmages -> https://services.swpc.noaa.gov/images
    // https://services.swpc.noaa.gov/mages -> https://services.swpc.noaa.gov/images
    if (strpos($url, 'https://services.swpc.noaa.gov') === 0) {
        $domain = 'https://services.swpc.noaa.gov';
        $domainLen = strlen($domain);
        
        // Get the path part (everything after the domain)
        $path = substr($url, $domainLen);
        
        // Fix: /mages -> /images (missing 'i')
        if (strpos($path, '/mages') === 0) {
            $path = '/i' . substr($path, 1);
        }
        // Fix: mages -> /images (missing 'i' and slash)
        elseif (strpos($path, 'mages') === 0) {
            $path = '/i' . $path;
        }
        // Fix: images -> /images (missing slash)
        elseif (strpos($path, 'images') === 0 && strpos($path, '/') !== 0) {
            $path = '/' . $path;
        }
        // Fix: /images or other paths - ensure leading slash
        elseif (strpos($path, '/') !== 0 && !empty($path)) {
            $path = '/' . $path;
        }
        
        $url = $domain . $path;
    }
    
    return $url;
}

/**
 * Generate descriptive animation name from directory path
 */
function generateAnimationName($directory) {
    // Normalize directory path
    $dir = trim($directory, '/');
    $dirParts = explode('/', $dir);
    
    // Handle D-RAP directories with frequency and view type
    if (stripos($dir, 'd-rap') !== false) {
        $viewType = '';
        $frequency = '';
        
        // Extract view type (global, north-pole, south-pole)
        if (stripos($dir, 'north-pole') !== false) {
            $viewType = 'North Pole';
        } elseif (stripos($dir, 'south-pole') !== false) {
            $viewType = 'South Pole';
        } elseif (stripos($dir, 'global') !== false) {
            $viewType = 'Global';
        }
        
        // Extract frequency from directory path
        // Patterns: global_f05, north-pole_f10, south-pole_f15, etc.
        // Also check for: global/d-rap, north-pole/d-rap (default 5 MHz)
        if (preg_match('/(?:global|north-pole|south-pole)[_-]f(\d+)/i', $dir, $matches)) {
            $freqNum = (int)$matches[1];
            $frequency = $freqNum . ' MHz';
        } elseif (preg_match('/(?:global|north-pole|south-pole)\/(?:d-rap|d_rap)/i', $dir)) {
            // Base directories without frequency suffix (default to 5 MHz)
            $frequency = '5 MHz';
        } elseif (preg_match('/_f(\d+)/i', $dir, $matches)) {
            // Fallback: any frequency pattern
            $freqNum = (int)$matches[1];
            $frequency = $freqNum . ' MHz';
        }
        
        // Build descriptive name
        if ($viewType && $frequency) {
            return "D-RAP $viewType $frequency";
        } elseif ($viewType) {
            // If no frequency found, still show view type
            return "D-RAP $viewType";
        } elseif ($frequency) {
            return "D-RAP $frequency";
        }
        
        // Fallback if nothing extracted
        return "D-RAP";
    }
    
    // Handle WAM-IPE directories
    if (stripos($dir, 'wam-ipe') !== false) {
        $wamType = '';
        $wamSubtype = '';
        
        // Extract subtype (ionosphere, neutral, wfs_ionosphere_new, etc.)
        foreach ($dirParts as $part) {
            $partLower = strtolower($part);
            if ($partLower === 'ionosphere') {
                $wamSubtype = 'Ionosphere';
            } elseif ($partLower === 'neutral') {
                $wamSubtype = 'Neutral';
            } elseif ($partLower === 'wfs_ionosphere_new') {
                $wamSubtype = 'WFS Ionosphere (New)';
            } elseif ($partLower === 'wfs_ionosphere_old') {
                $wamSubtype = 'WFS Ionosphere (Old)';
            } elseif ($partLower === 'wfs_neutral_new') {
                $wamSubtype = 'WFS Neutral (New)';
            } elseif ($partLower === 'wfs_neutral_old') {
                $wamSubtype = 'WFS Neutral (Old)';
            } elseif ($partLower === 'wrs_ionosphere') {
                $wamSubtype = 'WRS Ionosphere';
            } elseif ($partLower === 'wrs_neutral') {
                $wamSubtype = 'WRS Neutral';
            }
        }
        
        if ($wamSubtype) {
            return "WAM-IPE $wamSubtype";
        }
        return "WAM-IPE";
    }
    
    // Handle GLOTEC directories
    if (stripos($dir, 'glotec') !== false) {
        $glotecType = '';
        
        // Extract GLOTEC type from directory name
        foreach ($dirParts as $part) {
            if ($part !== 'glotec' && $part !== 'animations') {
                $glotecType = str_replace(['_', '-'], ' ', $part);
                $glotecType = ucwords($glotecType);
                break;
            }
        }
        
        if ($glotecType) {
            return "GLOTEC $glotecType";
        }
        return "GLOTEC";
    }
    
    // Handle SUVI directories
    if (stripos($dir, 'suvi') !== false) {
        $suviType = '';
        $suviWavelength = '';
        
        // Extract SUVI type (primary, secondary, map)
        if (stripos($dir, 'primary') !== false) {
            $suviType = 'Primary';
        } elseif (stripos($dir, 'secondary') !== false) {
            $suviType = 'Secondary';
        }
        
        // Extract wavelength (094, 131, 171, 195, 284, 304)
        if (preg_match('/\/(\d{3})\/?/', $dir, $matches)) {
            $suviWavelength = $matches[1] . ' Å';
        } elseif (stripos($dir, 'map') !== false) {
            $suviWavelength = 'Map';
        }
        
        if ($suviType && $suviWavelength) {
            return "SUVI $suviType $suviWavelength";
        } elseif ($suviType) {
            return "SUVI $suviType";
        } elseif ($suviWavelength) {
            return "SUVI $suviWavelength";
        }
    }
    
    // Handle Geospace directories
    if (stripos($dir, 'geospace') !== false) {
        $geospaceType = '';
        
        // Extract geospace type (global, density, north_america, polar_lt, pressure, velocity)
        foreach ($dirParts as $part) {
            if ($part !== 'geospace' && $part !== 'animations') {
                $geospaceType = str_replace(['_', '-'], ' ', $part);
                $geospaceType = ucwords($geospaceType);
                
                // Special cases
                if ($geospaceType === 'North America') {
                    $geospaceType = 'North America';
                } elseif ($geospaceType === 'Polar Lt') {
                    $geospaceType = 'Polar LT';
                }
                break;
            }
        }
        
        if ($geospaceType) {
            return "Geospace $geospaceType";
        }
        return "Geospace";
    }
    
    // Handle Geoelectric directories
    if (stripos($dir, 'geoelectric') !== false) {
        $geoelectricType = '';
        
        // Extract geoelectric type (InterMagEarthScope, US-Canada)
        foreach ($dirParts as $part) {
            if ($part !== 'geoelectric' && $part !== 'animations') {
                $geoelectricType = str_replace(['_', '-'], ' ', $part);
                // Handle special cases
                if (stripos($part, 'InterMag') !== false) {
                    $geoelectricType = 'InterMag EarthScope';
                } elseif (stripos($part, 'US-Canada') !== false || stripos($part, 'USCanada') !== false) {
                    $geoelectricType = 'US-Canada';
                } else {
                    $geoelectricType = ucwords($geoelectricType);
                }
                break;
            }
        }
        
        if ($geoelectricType) {
            return "Geoelectric $geoelectricType";
        }
        return "Geoelectric";
    }
    
    // Handle Ovation directories
    if (stripos($dir, 'ovation') !== false) {
        $ovationType = '';
        
        // Extract ovation type (north, south)
        if (stripos($dir, 'north') !== false) {
            $ovationType = 'North';
        } elseif (stripos($dir, 'south') !== false) {
            $ovationType = 'South';
        }
        
        if ($ovationType) {
            return "Ovation $ovationType";
        }
        return "Ovation";
    }
    
    // Handle CTIPE directories
    if (stripos($dir, 'ctipe') !== false) {
        $ctipeType = '';
        
        // Extract CTIPE type (tec)
        if (stripos($dir, 'tec') !== false) {
            $ctipeType = 'TEC';
        }
        
        if ($ctipeType) {
            return "CTIPE $ctipeType";
        }
        return "CTIPE";
    }
    
    // Handle NATEC directories
    if (stripos($dir, 'natec') !== false) {
        $natecType = '';
        
        // Extract NATEC type (dif, err, or base)
        if (stripos($dir, 'natec-dif') !== false || stripos($dir, 'natec_dif') !== false) {
            $natecType = 'DIF';
        } elseif (stripos($dir, 'natec-err') !== false || stripos($dir, 'natec_err') !== false) {
            $natecType = 'ERR';
        }
        
        if ($natecType) {
            return "NATEC $natecType";
        }
        return "NATEC";
    }
    
    // Handle LASCO directories
    if (stripos($dir, 'lasco') !== false) {
        $lascoType = '';
        
        // Extract LASCO type (c2, c3)
        if (stripos($dir, 'lasco-c2') !== false || stripos($dir, 'lasco_c2') !== false) {
            $lascoType = 'C2';
        } elseif (stripos($dir, 'lasco-c3') !== false || stripos($dir, 'lasco_c3') !== false) {
            $lascoType = 'C3';
        }
        
        if ($lascoType) {
            return "LASCO $lascoType";
        }
        return "LASCO";
    }
    
    // Handle CCOR directories
    if (stripos($dir, 'ccor') !== false) {
        $ccorType = '';
        
        // Extract CCOR type (ccor1, ccor1-diff, ccor2, etc.)
        if (stripos($dir, 'ccor1-diff') !== false || stripos($dir, 'ccor1_diff') !== false) {
            $ccorType = '1 Differential';
        } elseif (stripos($dir, 'ccor1') !== false) {
            $ccorType = '1';
        } elseif (stripos($dir, 'ccor2') !== false) {
            $ccorType = '2';
        }
        
        if ($ccorType) {
            return "CCOR $ccorType";
        }
        return "CCOR";
    }
    
    // Handle ENLIL directories
    if (stripos($dir, 'enlil') !== false) {
        return "WSA-ENLIL Solar Wind Prediction";
    }
    
    // Default: use last directory part and format it nicely
    $displayName = end($dirParts);
    $displayName = str_replace(['-', '_'], ' ', $displayName);
    $displayName = ucwords($displayName);
    
    return $displayName;
}

/**
 * Fetch directory listing and extract image filenames
 */
function fetchDirectoryListing($directoryUrl) {
    $html = httpRequest($directoryUrl, ['timeout' => 30]);
    if (!$html) {
        return [];
    }
    
    $files = [];
    
    // Try multiple parsing strategies
    // Strategy 1: Parse HTML with DOMDocument
    $dom = new DOMDocument();
    @$dom->loadHTML('<?xml encoding="UTF-8">' . $html);
    $xpath = new DOMXPath($dom);
    
    // Find all links in the directory listing
    $links = $xpath->query("//a[@href]");
    
    foreach ($links as $link) {
        $href = $link->getAttribute('href');
        $text = trim($link->textContent);
        
        // Skip parent directory, current directory, and navigation links
        if (empty($href) || 
            $href === '../' || 
            $href === './' || 
            $href === '/' ||
            $text === 'Parent Directory' ||
            strtolower($text) === 'parent directory' ||
            strpos($href, '#') === 0 ||
            strpos(strtolower($text), 'parent') !== false) {
            continue;
        }
        
        // Remove query strings and fragments
        $href = strtok($href, '?#');
        
        // Skip if href is empty after cleaning
        if (empty($href)) {
            continue;
        }
        
        // Check if it's an image file - check both href and text
        // Handle URL-encoded filenames (e.g., or%5Fsuvi-l2-ci171...png)
        $checkText = $href;
        if (empty($checkText) || $checkText === $text) {
            $checkText = $text;
        }
        
        // Decode URL-encoded filename for extension check
        $decodedText = urldecode($checkText);
        $ext = strtolower(pathinfo($decodedText, PATHINFO_EXTENSION));
        
        // Also check original (encoded) text in case decoding fails
        if (empty($ext)) {
            $ext = strtolower(pathinfo($checkText, PATHINFO_EXTENSION));
        }
        
        if (!in_array($ext, ['png', 'jpg', 'jpeg', 'gif', 'webp'])) {
            continue;
        }
        
        // Construct full URL - use the href as-is (which may be URL-encoded)
        if (strpos($href, 'http') === 0) {
            $fileUrl = $href;
        } else {
            $fileUrl = rtrim($directoryUrl, '/') . '/' . ltrim($href, '/');
        }
        
        // Fix any malformed URLs
        $fileUrl = str_replace('https://services.swpc.noaa.govimages/', 'https://services.swpc.noaa.gov/images/', $fileUrl);
        $fileUrl = str_replace('https://services.swpc.noaa.govmages/', 'https://services.swpc.noaa.gov/images/', $fileUrl);
        
        $files[] = $fileUrl;
    }
    
    // Strategy 2: If no files found, try regex parsing as fallback
    if (empty($files)) {
        // Look for href patterns in HTML
        preg_match_all('/<a\s+[^>]*href=["\']([^"\']+)["\'][^>]*>/i', $html, $matches);
        if (!empty($matches[1])) {
            foreach ($matches[1] as $href) {
                $href = trim($href);
                
                // Skip navigation links
                if (empty($href) || 
                    $href === '../' || 
                    $href === './' || 
                    $href === '/' ||
                    strpos($href, '#') === 0) {
                    continue;
                }
                
                // Remove query strings
                $href = strtok($href, '?#');
                
                // Check extension - handle URL-encoded filenames
                $decodedHref = urldecode($href);
                $ext = strtolower(pathinfo($decodedHref, PATHINFO_EXTENSION));
                
                // Also check original (encoded) href in case decoding fails
                if (empty($ext)) {
                    $ext = strtolower(pathinfo($href, PATHINFO_EXTENSION));
                }
                
                if (!in_array($ext, ['png', 'jpg', 'jpeg', 'gif', 'webp'])) {
                    continue;
                }
                
                // Construct URL
                if (strpos($href, 'http') === 0) {
                    $fileUrl = $href;
                } else {
                    $fileUrl = rtrim($directoryUrl, '/') . '/' . ltrim($href, '/');
                }
                
                // Fix malformed URLs
                $fileUrl = str_replace('https://services.swpc.noaa.govimages/', 'https://services.swpc.noaa.gov/images/', $fileUrl);
                $fileUrl = str_replace('https://services.swpc.noaa.govmages/', 'https://services.swpc.noaa.gov/images/', $fileUrl);
                
                $files[] = $fileUrl;
            }
        }
    }
    
    // Remove duplicates and sort
    $files = array_values(array_unique($files));
    sort($files);
    
    return $files;
}

/**
 * Fetch animation frames on-demand if not in database
 * @param string $animationUrl The URL to fetch from
 * @param string $directory The directory path
 * @param string $productSlug The product slug
 * @param PDO $db Database connection
 * @param int|null $minTimestamp Only fetch images newer than this timestamp (for SUVI real-time updates)
 * @param bool $thumbnailOnly If true, only fetch the latest image for thumbnail (fast)
 */
function fetchAnimationFramesOnDemand($animationUrl, $directory, $productSlug, $db, $minTimestamp = null, $thumbnailOnly = false) {
    try {
        $frameUrls = [];
        $directoryUrl = null;
        
        // Determine directory URL - ALWAYS prefer directory listings
        if (substr($animationUrl, -1) === '/') {
            // Already a directory URL
            $directoryUrl = $animationUrl;
        } else {
            // It's a JSON file - extract the directory path
            $urlParts = parse_url($animationUrl);
            $path = $urlParts['path'] ?? '';
            
            // Remove filename to get directory
            if (strpos($path, '.json') !== false) {
                $directoryPath = dirname($path);
                $directoryUrl = $urlParts['scheme'] . '://' . $urlParts['host'] . $directoryPath . '/';
            } else {
                // Try to extract directory from path
                $directoryPath = dirname($path);
                if ($directoryPath && $directoryPath !== '.' && $directoryPath !== '/') {
                    $directoryUrl = $urlParts['scheme'] . '://' . $urlParts['host'] . $directoryPath . '/';
                } else {
                    // Fallback: use the URL as-is but add trailing slash
                    $directoryUrl = rtrim($animationUrl, '/') . '/';
                }
            }
        }
        
        // Always fetch directory listing first
        if ($directoryUrl) {
            $frameUrls = fetchDirectoryListing($directoryUrl);
        }
        
        // If directory listing failed or returned no files, try JSON as fallback
        if (empty($frameUrls) && substr($animationUrl, -1) !== '/') {
            // Fetch JSON file as fallback
            $json = httpRequest($animationUrl, ['timeout' => 10]);
            if ($json) {
                $data = parseJSON($json);
                if ($data && is_array($data)) {
                    // Extract frames from JSON
                    $frames = [];
                    
                    if (isset($data['frames']) && is_array($data['frames'])) {
                        $frames = $data['frames'];
                    } elseif (isset($data['images']) && is_array($data['images'])) {
                        $frames = $data['images'];
                    } elseif (is_array($data) && array_keys($data) !== range(0, count($data) - 1)) {
                        foreach ($data as $key => $value) {
                            if (is_array($value)) {
                                $frames = array_merge($frames, $value);
                            }
                        }
                    } elseif (is_array($data)) {
                        $frames = $data;
                    }
                    
                    // Convert frames to URLs
                    foreach ($frames as $frame) {
                        $frameUrl = null;
                        
                        if (is_array($frame)) {
                            $frameUrl = $frame['url'] ?? $frame['image'] ?? $frame['src'] ?? null;
                        } elseif (is_string($frame)) {
                            $frameUrl = $frame;
                        }
                        
                        if ($frameUrl && is_string($frameUrl)) {
                            if (strpos($frameUrl, 'http') !== 0) {
                                $frameUrl = rtrim('https://services.swpc.noaa.gov', '/') . '/' . ltrim($frameUrl, '/');
                            }
                            $frameUrls[] = $frameUrl;
                        }
                    }
                }
            }
        }
        
        if (empty($frameUrls)) {
            return [];
        }
        
        // If thumbnail only, just get the last image (most recent)
        if ($thumbnailOnly && count($frameUrls) > 0) {
            // Sort URLs to get the latest one (by filename timestamp if possible)
            usort($frameUrls, function($a, $b) {
                // Extract timestamps from URLs for sorting
                $getTimestamp = function($url) {
                    $path = parse_url($url, PHP_URL_PATH);
                    $filename = basename($path);
                    $filename = urldecode($filename);
                    
                    // Try various timestamp formats
                    if (preg_match('/_s(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z/', $filename, $m)) {
                        return strtotime($m[1] . '-' . $m[2] . '-' . $m[3] . ' ' . $m[4] . ':' . $m[5] . ':' . $m[6]);
                    }
                    if (preg_match('/(\d{8})[_\-\s%](\d{4})/', $filename, $m)) {
                        $dateStr = substr($m[1], 0, 4) . '-' . substr($m[1], 4, 2) . '-' . substr($m[1], 6, 2);
                        $timeStr = substr($m[2], 0, 2) . ':' . substr($m[2], 2, 2) . ':00';
                        return strtotime($dateStr . ' ' . $timeStr);
                    }
                    if (preg_match('/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/', $filename, $m)) {
                        return strtotime($m[1] . '-' . $m[2] . '-' . $m[3] . ' ' . $m[4] . ':' . $m[5] . ':' . $m[6]);
                    }
                    return 0;
                };
                
                $timeA = $getTimestamp($a);
                $timeB = $getTimestamp($b);
                return $timeB - $timeA; // Descending (newest first)
            });
            
            // Only process the latest image
            $frameUrls = [array_shift($frameUrls)];
        }
        
        $frames = [];
        $frameCount = 0;
        
        foreach ($frameUrls as $frameUrl) {
            // Fix any malformed URLs
            $frameUrl = fixSwpcUrl($frameUrl);
            
            // Extract filename from URL, handling URL-encoded filenames
            $urlPath = parse_url($frameUrl, PHP_URL_PATH);
            $fileName = basename($urlPath);
            // Decode URL-encoded filename for storage
            $fileName = urldecode($fileName);
            
            // Extract timestamp from filename (supports multiple formats)
            $imageTimestamp = null;
            
            // SUVI format: or_suvi-l2-ci131_g19_s20251114T200800Z_e20251114T201200Z_v1-0-2.png
            // Extract the start timestamp (s{YYYY}{MM}{DD}T{HH}{MM}{SS}Z)
            if (preg_match('/_s(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z/', $fileName, $matches)) {
                $dateStr = $matches[1] . '-' . $matches[2] . '-' . $matches[3];
                $timeStr = $matches[4] . ':' . $matches[5] . ':' . $matches[6];
                $imageTimestamp = strtotime($dateStr . ' ' . $timeStr);
            }
            // LASCO format: 20251113_2254_c3_512.jpg -> 2025-11-13 22:54:00
            // Also handles URL-encoded: 20251113%5F2254%5Fc3%5F512.jpg
            elseif (preg_match('/(\d{8})[_\-\s%](\d{4})/', $fileName, $matches)) {
                $dateStr = substr($matches[1], 0, 4) . '-' . substr($matches[1], 4, 2) . '-' . substr($matches[1], 6, 2);
                $timeStr = substr($matches[2], 0, 2) . ':' . substr($matches[2], 2, 2) . ':00';
                $imageTimestamp = strtotime($dateStr . ' ' . $timeStr);
            }
            // ENLIL format: enlil_com2_57714_20251112T120000.jpg -> 2025-11-12 12:00:00
            elseif (preg_match('/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/', $fileName, $matches)) {
                $dateStr = $matches[1] . '-' . $matches[2] . '-' . $matches[3];
                $timeStr = $matches[4] . ':' . $matches[5] . ':' . $matches[6];
                $imageTimestamp = strtotime($dateStr . ' ' . $timeStr);
            }
            // CCOR format: 20251113_2030_ccor1_1024by960_diff.jpg -> 2025-11-13 20:30:00
            elseif (preg_match('/(\d{8})[_\-\s](\d{4})[_\-\s]/', $fileName, $matches)) {
                $dateStr = substr($matches[1], 0, 4) . '-' . substr($matches[1], 4, 2) . '-' . substr($matches[1], 6, 2);
                $timeStr = substr($matches[2], 0, 2) . ':' . substr($matches[2], 2, 2) . ':00';
                $imageTimestamp = strtotime($dateStr . ' ' . $timeStr);
            }
            
            // If minTimestamp is set, skip images older than it
            if ($minTimestamp !== null && $imageTimestamp !== null && $imageTimestamp <= $minTimestamp) {
                continue; // Skip this image, we already have it or a newer version
            }
            
            $filePath = $directory . '/' . $fileName;
            
            // Store frame in database
            $stmt = $db->prepare("
                INSERT INTO swpc_images 
                (file_path, file_name, directory, category, image_url, last_modified, image_timestamp, metadata)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE
                    image_url = VALUES(image_url),
                    last_modified = VALUES(last_modified),
                    image_timestamp = COALESCE(VALUES(image_timestamp), image_timestamp)
            ");
            
            $timestampMysql = $imageTimestamp ? date('Y-m-d H:i:s', $imageTimestamp) : null;
            
            $stmt->execute([
                $filePath,
                $fileName,
                $directory,
                'Animations',
                $frameUrl,
                getCurrentUTC(),
                $timestampMysql,
                json_encode(['product' => $productSlug, 'animation_url' => $animationUrl, 'frame_index' => $frameCount, 'timestamp_extracted' => $imageTimestamp !== null])
            ]);
            
            // Create frame data structure for API response
            $frames[] = [
                'id' => $db->lastInsertId(),
                'file_name' => $fileName,
                'file_path' => $filePath,
                'url' => $frameUrl,
                'local_path' => null,
                'display_url' => $frameUrl,
                'last_modified' => getCurrentUTC(),
                'image_timestamp' => $timestampMysql,
                'timestamp' => $timestampMysql
            ];
            
            $frameCount++;
        }
        
        return $frames;
    } catch (Exception $e) {
        logMessage("Error fetching frames on-demand: " . $e->getMessage(), 'ERROR');
        return [];
    }
}

try {
    // Check if we need to fetch full frames for a specific directory (when play is clicked)
    $fetchDirectory = $_GET['fetch_directory'] ?? null;
    $fetchFullFrames = !empty($fetchDirectory);
    
    // Load allowed directories from config
    $allowedDirectories = [];
    $swpcDirsConfig = __DIR__ . '/../config/swpc_directories.php';
    if (file_exists($swpcDirsConfig)) {
        $allowedDirectories = require $swpcDirsConfig;
        if (!is_array($allowedDirectories)) {
            $allowedDirectories = [];
        }
        // Normalize directory paths (remove trailing slashes, ensure 'animations/' prefix)
        $allowedDirectories = array_map(function($dir) {
            $dir = trim($dir, '/');
            if (strpos($dir, 'animations/') !== 0) {
                $dir = 'animations/' . ltrim($dir, '/');
            }
            return rtrim($dir, '/');
        }, $allowedDirectories);
    }
    
    // Helper function to check if a directory is allowed
    $isDirectoryAllowed = function($directory) use ($allowedDirectories) {
        if (empty($allowedDirectories)) {
            return true; // If no config, allow all
        }
        
        // Normalize directory path (remove trailing slashes)
        $dir = rtrim(trim($directory, '/'), '/');
        
        // Check exact match or if directory starts with any allowed directory
        foreach ($allowedDirectories as $allowed) {
            $allowed = rtrim(trim($allowed, '/'), '/');
            
            // Exact match (normalized, both without trailing slashes)
            if ($dir === $allowed) {
                return true;
            }
            
            // Check if directory is a subdirectory of allowed directory
            // e.g., 'animations/ccor1/subdir' matches 'animations/ccor1'
            if (strpos($dir . '/', $allowed . '/') === 0) {
                return true;
            }
            
            // Check if allowed is a subdirectory of directory (reverse check)
            // e.g., 'animations/ccor1' matches 'animations/ccor1/subdir' (when scanning subdirs)
            if (strpos($allowed . '/', $dir . '/') === 0) {
                return true;
            }
            
            // For SUVI directories, also check with/without trailing slashes
            // e.g., 'animations/suvi/primary/171' should match 'animations/suvi/primary/171/'
            if (stripos($dir, 'suvi') !== false || stripos($allowed, 'suvi') !== false) {
                $dirWithSlash = $dir . '/';
                $allowedWithSlash = $allowed . '/';
                if ($dirWithSlash === $allowed || $dir === $allowedWithSlash || 
                    $dirWithSlash === $allowedWithSlash) {
                    return true;
                }
            }
        }
        return false;
    };
    
    // Use image_timestamp to filter - only show images from last 48 hours based on their actual timestamp
    // This prevents old cached images from being shown
    $twoDaysAgo = date('Y-m-d H:i:s', strtotime('-2 days'));
    $sevenDaysAgo = date('Y-m-d H:i:s', strtotime('-7 days')); // Fallback for images without timestamp
    $twentyFourHoursAgo = date('Y-m-d H:i:s', strtotime('-24 hours'));
    
    // First, get all products with animations from the last 7 days
    // Check if table exists first
    $tableCheck = $db->query("SHOW TABLES LIKE 'swpc_products'");
    $products = [];
    
    if ($tableCheck && $tableCheck->rowCount() > 0) {
        $productsSql = "
            SELECT 
                id,
                product_name,
                product_url,
                product_slug,
                animation_urls,
                last_fetched
            FROM swpc_products
            WHERE animation_urls IS NOT NULL
            AND JSON_LENGTH(animation_urls) > 0
            AND last_fetched >= ?
            ORDER BY last_fetched DESC
        ";
        
        try {
            $productsStmt = $db->prepare($productsSql);
            $productsStmt->execute([$sevenDaysAgo]);
            $products = $productsStmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (Exception $e) {
            logMessage("Error querying swpc_products: " . $e->getMessage(), 'ERROR');
            $products = [];
        }
    }
    
    // Get all images from animation directories from last 7 days (more flexible)
    // Check if table exists first
    $tableCheck = $db->query("SHOW TABLES LIKE 'swpc_images'");
    $images = [];
    
    if ($tableCheck && $tableCheck->rowCount() > 0) {
        // Ensure image_url column exists (for older tables that might not have it)
        try {
            $columnCheck = $db->query("SHOW COLUMNS FROM swpc_images LIKE 'image_url'");
            if ($columnCheck->rowCount() === 0) {
                $db->exec("ALTER TABLE swpc_images ADD COLUMN image_url VARCHAR(1000) NOT NULL DEFAULT '' AFTER category");
                logMessage("Added missing image_url column to swpc_images table", 'INFO');
            }
        } catch (Exception $e) {
            logMessage("Error checking/adding image_url column: " . $e->getMessage(), 'WARNING');
        }
        
        // Ensure image_timestamp column exists
        try {
            $columnCheck = $db->query("SHOW COLUMNS FROM swpc_images LIKE 'image_timestamp'");
            if ($columnCheck->rowCount() === 0) {
                $db->exec("ALTER TABLE swpc_images ADD COLUMN image_timestamp DATETIME NULL COMMENT 'Timestamp extracted from filename or metadata' AFTER last_modified");
                $db->exec("ALTER TABLE swpc_images ADD INDEX idx_image_timestamp (image_timestamp)");
                logMessage("Added missing image_timestamp column to swpc_images table", 'INFO');
            }
        } catch (Exception $e) {
            logMessage("Error checking/adding image_timestamp column: " . $e->getMessage(), 'WARNING');
        }
        
        // Filter by image_timestamp if available, otherwise use last_modified as fallback
        // Only show images from the last 2 days based on their actual image timestamp
        // This prevents old cached images from being included
        $sql = "
            SELECT 
                id,
                file_path,
                file_name,
                directory,
                category,
                last_modified,
                image_timestamp,
                image_url,
                local_path,
                metadata
            FROM swpc_images
            WHERE directory LIKE 'animations/%'
            AND (
                (image_timestamp IS NOT NULL AND image_timestamp >= ?)
                OR 
                (image_timestamp IS NULL AND last_modified >= ?)
            )
            ORDER BY directory, COALESCE(image_timestamp, last_modified) DESC, file_name
        ";
    
        try {
    $stmt = $db->prepare($sql);
            $stmt->execute([$twoDaysAgo, $sevenDaysAgo]);
    $images = $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (Exception $e) {
            logMessage("Error querying swpc_images: " . $e->getMessage(), 'ERROR');
            $images = [];
        }
    }
    
    // Group images by directory and detect sequences
    $animations = [];
    $byDirectory = [];
    
    foreach ($images as $image) {
        $dir = $image['directory'];
        if (!isset($byDirectory[$dir])) {
            $byDirectory[$dir] = [];
        }
        $byDirectory[$dir][] = $image;
    }
    
    // Note: Each directory is treated as a separate animation sequence
    // This means different coronagraph directories (e.g., lasco-c2, lasco-c3, ccor1, ccor2)
    // will each be their own animation, which is the correct behavior
    
    // Also process products that have animation URLs but may not have frames yet
    // Create animation entries from product animation URLs
    foreach ($products as $product) {
        $animationUrls = json_decode($product['animation_urls'], true);
        if (!is_array($animationUrls) || empty($animationUrls)) {
            continue;
        }
        
        $productSlug = $product['product_slug'];
        $directory = 'animations/' . $productSlug;
        
        // Check if we already have frames for this product
        $hasFrames = false;
        foreach ($byDirectory as $dir => $dirImages) {
            if ($dir === $directory && count($dirImages) > 0) {
                $hasFrames = true;
                break;
            }
        }
        
        // If no frames yet, try to fetch them on-demand
        if (!$hasFrames) {
            foreach ($animationUrls as $animUrl) {
                // Try to fetch frames on-demand
                $frames = fetchAnimationFramesOnDemand($animUrl, $directory, $product['product_slug'], $db);
                
                if (!empty($frames)) {
                    // We now have frames, add them to byDirectory for processing
                    if (!isset($byDirectory[$directory])) {
                        $byDirectory[$directory] = [];
                    }
                    $byDirectory[$directory] = array_merge($byDirectory[$directory], $frames);
                    break; // Only process first animation URL
                } else {
                    // Create a placeholder animation entry
                    $animations[] = [
                        'id' => 'product_' . $product['id'] . '_' . md5($animUrl),
                        'directory' => $directory,
                        'name' => $product['product_name'],
                        'frames' => [],
                        'frame_count' => 0,
                        'animation_url' => $animUrl,
                        'product_url' => $product['product_url'],
                        'latest_frame' => null,
                        'first_frame' => null,
                        'is_placeholder' => true
                    ];
                    break; // Only create one placeholder per product
                }
            }
        }
    }
    
    // For all animation directories, fetch only thumbnails (latest image) on page load
    // Full frames will be fetched when user clicks Play
    // Cache is considered stale if last fetch was > 15 minutes ago
    // All cached images are preserved for historical lookups
    if (!empty($allowedDirectories)) {
        $cacheMaxAge = 15 * 60; // 15 minutes in seconds
        $now = time();
        
        foreach ($allowedDirectories as $allowedDir) {
            $normalizedAllowed = rtrim(trim($allowedDir, '/'), '/');
            
            // If fetchDirectory is specified, only process that directory
            if ($fetchFullFrames && $normalizedAllowed !== rtrim(trim($fetchDirectory, '/'), '/')) {
                continue;
            }
            
            // Get the latest timestamp from cached images for this directory
            $latestCachedTimestamp = null;
            $latestCacheTime = null; // When was the cache last updated
            $hasCachedImages = false;
            foreach ($byDirectory as $dir => $dirImages) {
                $normalizedDir = rtrim(trim($dir, '/'), '/');
                if ($normalizedDir === $normalizedAllowed && count($dirImages) > 0) {
                    $hasCachedImages = true;
                    // Find the most recent timestamp in cached images
                    foreach ($dirImages as $img) {
                        $imgTimestamp = $img['image_timestamp'] ?? $img['last_modified'] ?? null;
                        if ($imgTimestamp) {
                            $timestamp = strtotime($imgTimestamp);
                            if (!$latestCachedTimestamp || $timestamp > $latestCachedTimestamp) {
                                $latestCachedTimestamp = $timestamp;
                            }
                        }
                        // Also track when cache was last updated (last_modified of cache entry)
                        $cacheTime = strtotime($img['last_modified'] ?? '1970-01-01');
                        if (!$latestCacheTime || $cacheTime > $latestCacheTime) {
                            $latestCacheTime = $cacheTime;
                        }
                    }
                    break;
                }
            }
            
            // If fetching full frames (play button clicked), always fetch
            // Otherwise, only fetch thumbnail if no cached images or cache is very stale (> 15 min)
            $cacheAge = $latestCacheTime ? ($now - $latestCacheTime) : PHP_INT_MAX;
            $shouldFetch = $fetchFullFrames || !$hasCachedImages || ($cacheAge > $cacheMaxAge);
            
            if ($shouldFetch) {
                $directoryUrl = 'https://services.swpc.noaa.gov/images/' . $allowedDir . '/';
                $fetchType = $fetchFullFrames ? 'full frames' : 'thumbnail';
                logMessage("Fetching $fetchType for $allowedDir (cache age: " . ($latestCacheTime ? round($cacheAge / 60, 1) . " min" : "none") . ")", 'INFO');
                
                // Fetch thumbnail only on page load, full frames when play is clicked
                $frames = fetchAnimationFramesOnDemand($directoryUrl, $allowedDir, basename($allowedDir), $db, $latestCachedTimestamp, !$fetchFullFrames);
                if (!empty($frames)) {
                    // Add frames to byDirectory for processing
                    if (!isset($byDirectory[$allowedDir])) {
                        $byDirectory[$allowedDir] = [];
                    }
                    $byDirectory[$allowedDir] = array_merge($byDirectory[$allowedDir], $frames);
                    logMessage("Fetched " . count($frames) . " " . ($fetchFullFrames ? "frames" : "thumbnail") . " for $allowedDir", 'INFO');
                }
            } else {
                logMessage("Using cached images for $allowedDir (cache age: " . round($cacheAge / 60, 1) . " min)", 'DEBUG');
            }
        }
    }
    
    // Process each directory to find sequences
    foreach ($byDirectory as $directory => $dirImages) {
        // Skip directories not in allowed list
        if (!$isDirectoryAllowed($directory)) {
            logMessage("Skipping directory not in allowed list: $directory (has " . count($dirImages) . " images)", 'INFO');
            continue;
        }
        
        logMessage("Processing allowed directory: $directory (has " . count($dirImages) . " images)", 'DEBUG');
        
        // Sort by timestamp (newest first), then by filename
        usort($dirImages, function($a, $b) {
            // Prefer image_timestamp over last_modified
            $timeA = $a['image_timestamp'] ?? $a['last_modified'] ?? '';
            $timeB = $b['image_timestamp'] ?? $b['last_modified'] ?? '';
            
            if ($timeA && $timeB) {
                $cmp = strcmp($timeB, $timeA); // Descending (newest first)
                if ($cmp !== 0) return $cmp;
            }
            
            // Fallback to filename
            return strcmp($a['file_name'], $b['file_name']);
        });
        
        // Limit to most recent 200 images per directory to prevent old images from being included
        // This ensures we only show the latest batch
        $originalCount = count($dirImages);
        if ($originalCount > 200) {
            $dirImages = array_slice($dirImages, 0, 200);
            logMessage("Limited directory $directory to 200 most recent images (had $originalCount total)", 'INFO');
        }
        
        // For animation directories, group all images in the same directory as one sequence
        // Each directory represents a distinct animation (e.g., lasco-c2, lasco-c3, ccor1, ccor2)
        // This ensures images within the same directory are grouped together and not split by filename patterns
        $sequences = [];
        
        // Check if this looks like an animation directory
        // If directory is under animations/ or contains animation-related keywords, treat all images as one sequence
        $dirNameLower = strtolower($directory);
        $isAnimationDirectory = (
            strpos($directory, 'animations/') === 0 ||  // Any directory under animations/
            strpos($dirNameLower, 'lasco') !== false ||
            strpos($dirNameLower, 'ccor') !== false ||
            strpos($dirNameLower, 'coronagraph') !== false ||
            strpos($dirNameLower, 'enlil') !== false ||
            strpos($dirNameLower, 'ovation') !== false ||
            strpos($dirNameLower, 'geospace') !== false ||
            strpos($dirNameLower, 'suvi') !== false ||
            strpos($dirNameLower, 'wam') !== false ||
            strpos($dirNameLower, 'glotec') !== false ||
            strpos($dirNameLower, 'ctipe') !== false ||
            strpos($dirNameLower, 'geoelectric') !== false
        );
        
        // For animation directories, always group ALL images in the directory together as one sequence
        // This prevents filename pattern matching from splitting images within the same directory
        if ($isAnimationDirectory && count($dirImages) > 0) {
            // Treat all images in this directory as one sequence
            $allFrames = [];
            $seenUrls = []; // Track URLs to prevent duplicates
            $seenFilenames = []; // Track filenames to prevent duplicates
            
            foreach ($dirImages as $img) {
                // Skip if no image_url or key doesn't exist
                if (!isset($img['image_url']) || empty($img['image_url'])) {
                    logMessage("Skipping image with missing image_url: " . ($img['file_name'] ?? 'unknown'), 'WARNING');
                    continue;
                }
                
                // Fix malformed URLs
                $imageUrl = fixSwpcUrl($img['image_url']);
                
                // Normalize URL for comparison (remove trailing slashes, lowercase)
                $normalizedUrl = strtolower(rtrim($imageUrl, '/'));
                
                // Skip duplicates by URL
                if (isset($seenUrls[$normalizedUrl])) {
                    logMessage("Skipping duplicate URL: $imageUrl", 'INFO');
                    continue;
                }
                
                // Skip duplicates by filename (in case same file has different URLs)
                $fileName = $img['file_name'] ?? '';
                if (!empty($fileName) && isset($seenFilenames[$fileName])) {
                    logMessage("Skipping duplicate filename: $fileName", 'INFO');
                    continue;
                }
                
                // Validate URL format
                if (!filter_var($imageUrl, FILTER_VALIDATE_URL)) {
                    logMessage("Skipping invalid URL: $imageUrl", 'WARNING');
                    continue;
                }
                
                $displayUrl = $img['local_path'] ? '/' . ltrim($img['local_path'], '/') : $imageUrl;
                
                $allFrames[] = [
                    'id' => (int)$img['id'],
                    'file_name' => $fileName,
                    'file_path' => $img['file_path'],
                    'url' => $imageUrl,
                    'local_path' => $img['local_path'] ? '/' . ltrim($img['local_path'], '/') : null,
                    'display_url' => $displayUrl,
                    'last_modified' => $img['last_modified'],
                    'image_timestamp' => $img['image_timestamp'] ?? null,
                    'timestamp' => $img['image_timestamp'] ?? $img['last_modified'] ?? null
                ];
                
                // Mark as seen
                $seenUrls[$normalizedUrl] = true;
                if (!empty($fileName)) {
                    $seenFilenames[$fileName] = true;
                }
            }
            
            // Sort by timestamp to ensure proper order (chronological for smooth animation)
            usort($allFrames, function($a, $b) {
                // Extract timestamp from filename if not in metadata (for LASCO, ENLIL, etc.)
                $extractTimestamp = function($frame) {
                    if (!empty($frame['timestamp'])) {
                        return strtotime($frame['timestamp']);
                    }
                    if (!empty($frame['image_timestamp'])) {
                        return strtotime($frame['image_timestamp']);
                    }
                    if (!empty($frame['last_modified'])) {
                        return strtotime($frame['last_modified']);
                    }
                    
                    // Try to extract from filename (handle URL-encoded filenames)
                    $filename = $frame['file_name'] ?? '';
                    $filename = urldecode($filename); // Decode URL-encoded characters like %5F -> _
                    
                    // LASCO format: 20251113_2254_c3_512.jpg -> 2025-11-13 22:54:00
                    // Also handles URL-encoded: 20251113%5F2254%5Fc3%5F512.jpg
                    if (preg_match('/(\d{8})[_\-\s%](\d{4})/', $filename, $m)) {
                        $dateStr = substr($m[1], 0, 4) . '-' . substr($m[1], 4, 2) . '-' . substr($m[1], 6, 2);
                        $timeStr = substr($m[2], 0, 2) . ':' . substr($m[2], 2, 2) . ':00';
                        return strtotime($dateStr . ' ' . $timeStr);
                    }
                    
                    // ENLIL format: enlil_com2_57714_20251112T120000.jpg -> 2025-11-12 12:00:00
                    if (preg_match('/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/', $filename, $m)) {
                        $dateStr = $m[1] . '-' . $m[2] . '-' . $m[3];
                        $timeStr = $m[4] . ':' . $m[5] . ':' . $m[6];
                        return strtotime($dateStr . ' ' . $timeStr);
                    }
                    
                    // Fallback: use filename for sorting
                    return 0;
                };
                
                $timeA = $extractTimestamp($a);
                $timeB = $extractTimestamp($b);
                
                if ($timeA && $timeB && $timeA !== $timeB) {
                    return $timeA - $timeB; // Ascending (oldest first for animation)
                }
                
                // Fallback to filename sorting
                return strcmp($a['file_name'], $b['file_name']);
            });
            
            if (count($allFrames) > 0) {
                $sequences[] = $allFrames;
            }
        } else {
            // Try to detect sequences by filename pattern for other cases
            $byPattern = [];
            $seenUrls = []; // Track URLs across all patterns to prevent duplicates
            $seenFilenames = []; // Track filenames across all patterns
            
            foreach ($dirImages as $img) {
                // Skip if no image_url
                if (empty($img['image_url'])) {
                    continue;
                }
                
                // Fix malformed URLs
                $imageUrl = fixSwpcUrl($img['image_url']);
                
                // Normalize URL for comparison
                $normalizedUrl = strtolower(rtrim($imageUrl, '/'));
                
                // Skip duplicates by URL
                if (isset($seenUrls[$normalizedUrl])) {
                    continue;
                }
                
                // Validate URL format
                if (!filter_var($imageUrl, FILTER_VALIDATE_URL)) {
                    continue;
                }
                
                $fileName = $img['file_name'];
                
                // Skip duplicates by filename
                if (isset($seenFilenames[$fileName])) {
                    continue;
                }
                
                $pattern = 'single';
                
                // Try timestamp pattern: prefix_YYYYMMDD_HHMMSS.ext or YYYYMMDD_HHMM.ext
                if (preg_match('/^(.+?)[_\-\s](\d{8})[_\-\s](\d{4,6})(\.[^.]+)$/', $fileName, $matches)) {
                    $pattern = $matches[1] . '_' . $matches[2]; // prefix_date
                }
                // Try numbered pattern: prefix_001.ext
                elseif (preg_match('/^(.+?)[_\-\s](\d{3,})(\.[^.]+)$/', $fileName, $matches)) {
                    $pattern = $matches[1]; // prefix only
                }
                // Try date pattern: YYYY-MM-DD_HH-MM-SS.ext
                elseif (preg_match('/^(\d{4}-\d{2}-\d{2})/', $fileName, $matches)) {
                    $pattern = $matches[1]; // date only
                }
                
                if (!isset($byPattern[$pattern])) {
                    $byPattern[$pattern] = [];
                }
                
                $displayUrl = $img['local_path'] ? '/' . ltrim($img['local_path'], '/') : $imageUrl;
                
                $byPattern[$pattern][] = [
                    'id' => (int)$img['id'],
                    'file_name' => $fileName,
                    'file_path' => $img['file_path'],
                    'url' => $imageUrl,
                    'local_path' => $img['local_path'] ? '/' . ltrim($img['local_path'], '/') : null,
                    'display_url' => $displayUrl,
                    'last_modified' => $img['last_modified'],
                    'image_timestamp' => $img['image_timestamp'] ?? null,
                    'timestamp' => $img['image_timestamp'] ?? $img['last_modified'] ?? null
                ];
                
                // Mark as seen
                $seenUrls[$normalizedUrl] = true;
                $seenFilenames[$fileName] = true;
            }
            
            // Create sequences from grouped patterns
            foreach ($byPattern as $pattern => $images) {
                // Sort images by timestamp, then filename
                usort($images, function($a, $b) {
                    $timeA = $a['timestamp'] ?? $a['last_modified'] ?? '';
                    $timeB = $b['timestamp'] ?? $b['last_modified'] ?? '';
                    if ($timeA && $timeB) {
                        $cmp = strcmp($timeA, $timeB);
                        if ($cmp !== 0) return $cmp;
                    }
                    return strcmp($a['file_name'], $b['file_name']);
                });
                
                // Create sequence (even single images can be displayed)
                if (count($images) > 0) {
                    $sequences[] = $images;
                }
            }
            
            // If no sequences found, treat all images in directory as one sequence
            if (empty($sequences) && count($dirImages) > 0) {
                $allFrames = [];
                $seenUrls = []; // Track URLs to prevent duplicates
                $seenFilenames = []; // Track filenames to prevent duplicates
                
                foreach ($dirImages as $img) {
                    // Skip if no image_url
                    if (!isset($img['image_url']) || empty($img['image_url'])) {
                        continue;
                    }
                    
                    // Fix malformed URLs
                    $imageUrl = fixSwpcUrl($img['image_url']);
                    
                    // Normalize URL for comparison
                    $normalizedUrl = strtolower(rtrim($imageUrl, '/'));
                    
                    // Skip duplicates by URL
                    if (isset($seenUrls[$normalizedUrl])) {
                        continue;
                    }
                    
                    // Skip duplicates by filename
                    $fileName = $img['file_name'] ?? '';
                    if (!empty($fileName) && isset($seenFilenames[$fileName])) {
                        continue;
                    }
                    
                    // Validate URL format
                    if (!filter_var($imageUrl, FILTER_VALIDATE_URL)) {
                        continue;
                    }
                    
                    $displayUrl = $img['local_path'] ? '/' . ltrim($img['local_path'], '/') : $imageUrl;
                    
                    $allFrames[] = [
                        'id' => (int)$img['id'],
                        'file_name' => $fileName,
                        'file_path' => $img['file_path'],
                        'url' => $imageUrl,
                        'local_path' => $img['local_path'] ? '/' . ltrim($img['local_path'], '/') : null,
                        'display_url' => $displayUrl,
                        'last_modified' => $img['last_modified'],
                        'image_timestamp' => $img['image_timestamp'] ?? null,
                        'timestamp' => $img['image_timestamp'] ?? $img['last_modified'] ?? null
                    ];
                    
                    // Mark as seen
                    $seenUrls[$normalizedUrl] = true;
                    if (!empty($fileName)) {
                        $seenFilenames[$fileName] = true;
                    }
                }
                
                // Sort by timestamp, then filename (chronological for smooth animation)
                usort($allFrames, function($a, $b) {
                    // Extract timestamp from filename if not in metadata (for LASCO, ENLIL, etc.)
                    $extractTimestamp = function($frame) {
                        if (!empty($frame['timestamp'])) {
                            return strtotime($frame['timestamp']);
                        }
                        if (!empty($frame['image_timestamp'])) {
                            return strtotime($frame['image_timestamp']);
                        }
                        if (!empty($frame['last_modified'])) {
                            return strtotime($frame['last_modified']);
                        }
                        
                        // Try to extract from filename (handle URL-encoded filenames)
                        $filename = $frame['file_name'] ?? '';
                        $filename = urldecode($filename); // Decode URL-encoded characters like %5F -> _
                        
                        // LASCO format: 20251113_2254_c3_512.jpg -> 2025-11-13 22:54:00
                        // Also handles URL-encoded: 20251113%5F2254%5Fc3%5F512.jpg
                        if (preg_match('/(\d{8})[_\-\s%](\d{4})/', $filename, $m)) {
                            $dateStr = substr($m[1], 0, 4) . '-' . substr($m[1], 4, 2) . '-' . substr($m[1], 6, 2);
                            $timeStr = substr($m[2], 0, 2) . ':' . substr($m[2], 2, 2) . ':00';
                            return strtotime($dateStr . ' ' . $timeStr);
                        }
                        
                        // ENLIL format: enlil_com2_57714_20251112T120000.jpg -> 2025-11-12 12:00:00
                        if (preg_match('/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/', $filename, $m)) {
                            $dateStr = $m[1] . '-' . $m[2] . '-' . $m[3];
                            $timeStr = $m[4] . ':' . $m[5] . ':' . $m[6];
                            return strtotime($dateStr . ' ' . $timeStr);
                        }
                        
                        // Fallback: use filename for sorting
                        return 0;
                    };
                    
                    $timeA = $extractTimestamp($a);
                    $timeB = $extractTimestamp($b);
                    
                    if ($timeA && $timeB && $timeA !== $timeB) {
                        return $timeA - $timeB; // Ascending (oldest first for animation)
                    }
                    
                    return strcmp($a['file_name'], $b['file_name']);
                });
                
                if (count($allFrames) > 0) {
                    $sequences[] = $allFrames;
                }
                }
            }
        
        // Create animation entries - only include sequences with valid frames
        foreach ($sequences as $sequence) {
            // Only include sequences with at least one valid frame
            if (count($sequence) > 0) {
                // Note: We don't verify frames here to avoid blocking - let the browser handle missing frames
                // The client-side preloadImages function will filter out invalid frames during playback
                
                // Generate descriptive name from directory path
                $displayName = generateAnimationName($directory);
                
                // Find first valid frame for thumbnail (will be verified client-side)
                // Use first frame, but client will find first working one if this fails
                $firstFrame = $sequence[0];
                $latestFrame = end($sequence);
                
                $animations[] = [
                    'id' => 'anim_' . md5($directory . $sequence[0]['file_name']),
                    'directory' => $directory,
                    'name' => $displayName,
                    'frames' => $sequence,
                    'frame_count' => count($sequence),
                    'latest_frame' => $latestFrame,
                    'first_frame' => $firstFrame
                ];
            }
        }
    }
    
    // Group animations by directory and keep only the latest one per directory
    // This ensures we don't mix old animations with new ones and only show one version per directory
    $animationsByDirectory = [];
    
    foreach ($animations as $anim) {
        // Skip animations with no valid frames
        if (empty($anim['frames']) || $anim['frame_count'] === 0) {
            logMessage("Skipping animation with no valid frames: " . ($anim['directory'] ?? 'unknown'), 'INFO');
            continue;
        }
        
        $dir = $anim['directory'];
        
        // Get the latest frame timestamp (prefer image_timestamp over last_modified)
        $latestTimestamp = null;
        if (!empty($anim['latest_frame'])) {
            // Try to get image_timestamp from metadata or frame data
            $latestTimestamp = $anim['latest_frame']['image_timestamp'] ?? 
                              $anim['latest_frame']['timestamp'] ?? 
                              $anim['latest_frame']['last_modified'] ?? null;
        }
        
        // If no timestamp, use last_modified from latest_frame
        if (!$latestTimestamp && !empty($anim['latest_frame']['last_modified'])) {
            $latestTimestamp = $anim['latest_frame']['last_modified'];
        }
        
        // Convert to timestamp for comparison
        $timestampValue = $latestTimestamp ? strtotime($latestTimestamp) : 0;
        
        // If we don't have this directory yet, or this animation is newer, use it
        // This ensures only one animation per directory (the most recent one with valid frames)
        if (!isset($animationsByDirectory[$dir]) || 
            $timestampValue > $animationsByDirectory[$dir]['timestamp_value']) {
            $animationsByDirectory[$dir] = $anim;
            $animationsByDirectory[$dir]['timestamp_value'] = $timestampValue;
            $animationsByDirectory[$dir]['latest_timestamp'] = $latestTimestamp;
        }
    }
    
    // Convert back to array and sort by directory name
    $latestAnimations = array_values($animationsByDirectory);
    usort($latestAnimations, function($a, $b) {
        return strcmp($a['directory'], $b['directory']);
    });
    
    echo json_encode([
        'success' => true,
        'animations' => $latestAnimations,
        'total_animations' => count($latestAnimations),
        'total_frames' => array_sum(array_column($latestAnimations, 'frame_count'))
    ], JSON_PRETTY_PRINT);
    
} catch (Exception $e) {
    http_response_code(500);
    logMessage("Error in get_swpc_animations.php: " . $e->getMessage(), 'ERROR');
    logMessage("Stack trace: " . $e->getTraceAsString(), 'ERROR');
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage(),
        'file' => $e->getFile(),
        'line' => $e->getLine()
    ], JSON_PRETTY_PRINT);
} catch (Error $e) {
    http_response_code(500);
    logMessage("Fatal error in get_swpc_animations.php: " . $e->getMessage(), 'ERROR');
    logMessage("Stack trace: " . $e->getTraceAsString(), 'ERROR');
    echo json_encode([
        'success' => false,
        'error' => 'Fatal error: ' . $e->getMessage(),
        'file' => $e->getFile(),
        'line' => $e->getLine()
    ], JSON_PRETTY_PRINT);
}


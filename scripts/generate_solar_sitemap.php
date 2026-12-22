<?php
/**
 * Solar Data Sources Sitemap Generator
 * Recursively maps solar data server directory structures
 * Focuses on image-related paths and documents filename patterns
 */

require_once __DIR__ . '/../includes/functions.php';

// Configuration
$sitemapDir = __DIR__ . '/../data/sitemaps';
$maxDepth = 8; // Keep reasonably shallow to avoid huge crawls
$rateLimitDelay = 1; // seconds between requests
$recursionDelayInterval = 5; // Add 2s delay every N recursions
// Include common image / video formats used by solar servers
$imageExtensions = ['png', 'jpg', 'jpeg', 'gif', 'mp4', 'webm', 'mov', 'mpg', 'mpeg'];
$datePatterns = [
    'YYYY' => '/^\d{4}$/',
    'YYYYMM' => '/^\d{6}$/',
    'YYYYMMDD' => '/^\d{8}$/',
    'YYYY/YYYYMMDD' => '/^\d{4}\/\d{8}$/',
];

// Ensure sitemap directory exists
if (!is_dir($sitemapDir)) {
    mkdir($sitemapDir, 0755, true);
}

/**
 * Extract hostname from URL
 */
function extractHostname($url) {
    $parsed = parse_url($url);
    return $parsed['host'] ?? 'unknown';
}

/**
 * Check if a path segment matches a date pattern
 */
function isDatePattern($segment) {
    global $datePatterns;
    foreach ($datePatterns as $pattern => $regex) {
        if (preg_match($regex, $segment)) {
            return $pattern;
        }
    }
    return false;
}

/**
 * Parse HTML directory listing
 * Normalises URLs and avoids infinite loops on sort/query links
 */
function parseDirectoryListing($html, $baseUrl) {
    $files = [];
    $dirs = [];
    
    // Try to parse HTML directory listing
    $dom = new DOMDocument();
    @$dom->loadHTML($html);
    $xpath = new DOMXPath($dom);
    
    // Look for links (common in Apache directory listings)
    $links = $xpath->query('//a[@href]');
    foreach ($links as $link) {
        $href = $link->getAttribute('href');
        $text = trim($link->textContent);
        
        // Skip parent directory, empty, or pure query-string links like ?C=N;O=D
        if ($href === '../' || $href === './' || empty($text) || strpos($href, '?') === 0) {
            continue;
        }
        
        // Normalise: strip query and fragment, resolve relative paths
        $parsed = parse_url($href);
        $path   = $parsed['path'] ?? '';
        if ($path === '') {
            continue;
        }
        
        // Build absolute-ish URL for our crawler
        $cleanPath = rtrim($path, '/');
        $fullUrl   = rtrim($baseUrl, '/') . '/' . ltrim($cleanPath, '/');
        
        // Check if it's a directory (original href ended with '/' or has no extension)
        $isDir = (substr($href, -1) === '/') || empty(pathinfo($cleanPath, PATHINFO_EXTENSION));
        
        if ($isDir) {
            $dirs[] = $fullUrl;
        } else {
            $files[] = $fullUrl;
        }
    }
    
    // De‑duplicate
    $files = array_values(array_unique($files));
    $dirs  = array_values(array_unique($dirs));
    
    return ['files' => $files, 'dirs' => $dirs];
}

/**
 * Check if URL exists (HEAD request)
 */
function urlExists($url) {
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_NOBODY => true,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_TIMEOUT => 10,
        CURLOPT_USERAGENT => 'Solar Damage Report Sitemap Generator/1.0',
        CURLOPT_SSL_VERIFYPEER => false,
    ]);
    curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    
    return $httpCode >= 200 && $httpCode < 400;
}

/**
 * Extract filename patterns from a list of filenames
 */
function extractFilenamePatterns($filenames) {
    if (empty($filenames)) {
        return [];
    }
    
    $patterns = [];
    $datePatterns = [
        'YYYYMMDD_HHMMSS' => '/\d{8}_\d{6}/',
        'YYYYMMDD' => '/\d{8}/',
        'YYYYMM' => '/\d{6}/',
        'YYYY' => '/\d{4}/',
    ];
    
    // Group similar filenames
    foreach ($filenames as $filename) {
        $basename = basename($filename);
        
        // Check for date patterns
        $hasDate = false;
        foreach ($datePatterns as $pattern => $regex) {
            if (preg_match($regex, $basename)) {
                $patterns[] = "*_$pattern.*";
                $hasDate = true;
                break;
            }
        }
        
        // Check for "latest" files
        if (stripos($basename, 'latest') !== false) {
            $patterns[] = 'latest.*';
        }
        
        // Generic pattern if no date found
        if (!$hasDate && !in_array('*.*', $patterns)) {
            $ext = pathinfo($basename, PATHINFO_EXTENSION);
            if ($ext) {
                $patterns[] = "*.$ext";
            }
        }
    }
    
    return array_unique($patterns);
}

/**
 * Get file extension
 */
function getFileExtension($url) {
    $path = parse_url($url, PHP_URL_PATH);
    return strtolower(pathinfo($path, PATHINFO_EXTENSION));
}

/**
 * Check if URL points to an image file
 */
function isImageFile($url) {
    global $imageExtensions;
    $ext = getFileExtension($url);
    return in_array($ext, $imageExtensions);
}

/**
 * Recursively crawl directory
 */
function crawlDirectory($url, $baseUrl, $currentPath, $depth = 0, $maxDepth = 10, array &$visited = [], $recursionCount = 0) {
    global $rateLimitDelay, $imageExtensions, $recursionDelayInterval;
    
    // Skip obvious sort/query-style URLs that cause redundant recursion
    if (strpos($url, '?C=') !== false) {
        logMessage("Skipping sort/query URL: $url", 'INFO');
        return null;
    }
    
    // Normalise URL key (strip query/fragment) for visited tracking
    $parsed = parse_url($url);
    $urlKey = ($parsed['scheme'] ?? '') . '://' . ($parsed['host'] ?? '') . ($parsed['path'] ?? '/');
    
    if ($depth > $maxDepth || isset($visited[$urlKey])) {
        return null;
    }
    
    $visited[$urlKey] = true;
    
    // Rate limiting
    sleep($rateLimitDelay);
    
    // Add 2 second break every few recursions
    if ($recursionCount > 0 && $recursionCount % $recursionDelayInterval === 0) {
        logMessage("Taking 2 second break after $recursionCount recursions...");
        sleep(2);
    }
    
    logMessage("Crawling: $url (depth: $depth, recursion: $recursionCount)");
    
    // Use shorter timeout for directory listings
    $html = httpRequest($url, ['timeout' => 15]);
    if (!$html) {
        logMessage("Failed to fetch $url, skipping...", 'WARNING');
        return null;
    }
    
    $listing = parseDirectoryListing($html, $url);
    
    if (empty($listing['files']) && empty($listing['dirs'])) {
        logMessage("No files or directories found at $url, skipping...", 'WARNING');
        return null;
    }
    
    logMessage("Found " . count($listing['files']) . " files and " . count($listing['dirs']) . " directories at $url");
    
    $result = [
        'path' => $currentPath,
        'url' => $url,
        'files' => [],
        'subdirs' => [],
        'has_images' => false,
        'date_pattern' => null,
        'filename_patterns' => [],
    ];
    
    // Check if current path segment is a date pattern
    $pathSegments = explode('/', trim($currentPath, '/'));
    $lastSegment = end($pathSegments);
    $datePattern = isDatePattern($lastSegment);
    if ($datePattern) {
        $result['date_pattern'] = $datePattern;
    }
    
    // Process files
    $imageFiles = [];
    foreach ($listing['files'] as $fileUrl) {
        if (isImageFile($fileUrl)) {
            $imageFiles[] = $fileUrl;
            $result['has_images'] = true;
        }
    }
    
    if (!empty($imageFiles)) {
        $result['files'] = array_slice($imageFiles, 0, 20); // Sample first 20
        $result['filename_patterns'] = extractFilenamePatterns($imageFiles);
    }
    
        // If this is a date-based directory with images, sample it and don't go deeper
        if ($datePattern && $result['has_images']) {
            logMessage("Found date-based image directory: $currentPath");
            return $result;
        }
        
        // Process subdirectories
        $subRecursionCount = $recursionCount;
        foreach ($listing['dirs'] as $dirUrl) {
            $relativePath = str_replace($baseUrl, '', $dirUrl);
            $relativePath = trim($relativePath, '/');
            
            // Skip if we've already visited
            if (isset($visited[$dirUrl])) {
                continue;
            }
            
            $subRecursionCount++;
            
            // If this looks like a date directory, sample one and continue
            $dirName = basename($relativePath);
            if (isDatePattern($dirName)) {
                // Sample this date directory
                $subResult = crawlDirectory($dirUrl, $baseUrl, $relativePath, $depth + 1, $maxDepth, $visited, $subRecursionCount);
                if ($subResult) {
                    $result['subdirs'][] = $subResult;
                }
                // Don't recurse into other date directories at this level
                continue;
            }
            
            // Recurse into non-date directories
            $subResult = crawlDirectory($dirUrl, $baseUrl, $relativePath, $depth + 1, $maxDepth, $visited, $subRecursionCount);
            if ($subResult) {
                $result['subdirs'][] = $subResult;
            }
        }
    
    return $result;
}

/**
 * Process a data source
 */
function processDataSource($baseUrl, $instrument = null) {
    $hostname = extractHostname($baseUrl);
    
    // First, try manual config (no crawling)
    $manual = getManualSitemapConfig($hostname, $baseUrl, $instrument);
    if ($manual !== null) {
        logMessage("Using manual sitemap config for $hostname ($baseUrl)");
        return $manual;
    }
    
    logMessage("Processing data source via crawl: $baseUrl");
    
    $result = [
        'source' => $hostname,
        'base_url' => $baseUrl,
        'instrument' => $instrument,
        'paths' => [],
        'generated_at' => date('Y-m-d H:i:s'),
    ];
    
    // Start crawling from base URL
    logMessage("Starting crawl for $hostname from $baseUrl");
    $visited = [];
    $crawlResult = crawlDirectory($baseUrl, $baseUrl, '/', 0, 10, $visited, 0);
    
    if ($crawlResult) {
        // Flatten the directory structure into paths
        function flattenPaths($node, &$paths, $basePath = '') {
            $currentPath = $basePath . $node['path'];
            
            if ($node['has_images']) {
                $pathInfo = [
                    'path' => $currentPath,
                    'pattern' => $node['date_pattern'] ? 'date_based' : 'static',
                    'date_format' => $node['date_pattern'] ?? null,
                    'file_types' => array_unique(array_map(function($url) {
                        return getFileExtension($url);
                    }, $node['files'])),
                    'filename_patterns' => $node['filename_patterns'],
                    'sample_url' => !empty($node['files']) ? $node['files'][0] : null,
                    'sample_filenames' => array_slice(array_map('basename', $node['files']), 0, 5),
                ];
                
                // Try to determine date range from sample
                if ($node['date_pattern']) {
                    // Extract dates from sample filenames
                    $dates = [];
                    foreach ($node['files'] as $file) {
                        $basename = basename($file);
                        if (preg_match('/(\d{8})/', $basename, $matches)) {
                            $dates[] = $matches[1];
                        }
                    }
                    if (!empty($dates)) {
                        sort($dates);
                        $pathInfo['date_range'] = [
                            'start' => $dates[0],
                            'end' => end($dates),
                        ];
                    }
                }
                
                $paths[] = $pathInfo;
            }
            
            // Recurse into subdirectories
            foreach ($node['subdirs'] as $subdir) {
                flattenPaths($subdir, $paths, $currentPath);
            }
        }
        
        flattenPaths($crawlResult, $result['paths']);
    }
    
    return $result;
}

/**
 * Return a manually-defined sitemap for well-known sources.
 * This avoids heavy crawling and encodes our knowledge of path/date patterns.
 */
function getManualSitemapConfig(string $hostname, string $baseUrl, ?string $instrument = null): ?array
{
    $configs = [
        // SOHO realtime images / mpeg
        'soho.nascom.nasa.gov' => [
            'source' => 'soho.nascom.nasa.gov',
            'base_url' => 'https://soho.nascom.nasa.gov',
            'instrument' => null,
            'paths' => [
                // LASCO C2 MPEG – daily movie (no explicit date in path, filenames contain dates)
                [
                    'path' => '/data/realtime/mpeg/',
                    'pattern' => 'static',
                    'date_format' => null,
                    'file_types' => ['mpg', 'mpeg'],
                    'filename_patterns' => ['lasco_c2_YYYYMMDD.*', 'lasco_c3_YYYYMMDD.*'],
                    'sample_url' => 'https://soho.nascom.nasa.gov/data/realtime/mpeg/lasco_c2_20251115.mpg',
                    'sample_filenames' => [
                        'lasco_c2_20251115.mpg',
                        'lasco_c3_20251115.mpg'
                    ],
                ],
                // EIT 171 1024px latest JPG (static but useful perspective)
                [
                    'path' => '/data/realtime/eit_171/1024/',
                    'pattern' => 'static',
                    'date_format' => null,
                    'file_types' => ['jpg'],
                    'filename_patterns' => ['latest.*'],
                    'sample_url' => 'https://soho.nascom.nasa.gov/data/realtime/eit_171/1024/latest.jpg',
                    'sample_filenames' => ['latest.jpg'],
                ],
            ],
        ],
        
        // STEREO browse images – ahead EUVI 304 256px, date-based path
        'stereo.gsfc.nasa.gov' => [
            'source' => 'stereo.gsfc.nasa.gov',
            'base_url' => 'https://stereo.gsfc.nasa.gov/browse/',
            'instrument' => null,
            'paths' => [
                [
                    'path' => 'YYYY/MM/DD/ahead/euvi/304/256/',
                    'pattern' => 'date_based',
                    'date_format' => 'YYYY/MM/DD',
                    'file_types' => ['jpg'],
                    'filename_patterns' => ['ahead_euvi_304_256_YYYYMMDD_HHMMSS.*'],
                    'sample_url' => 'https://stereo.gsfc.nasa.gov/browse/2025/11/15/ahead/euvi/304/256/ahead_euvi_304_256_20251115_010530.jpg',
                    'sample_filenames' => [
                        'ahead_euvi_304_256_20251115_010530.jpg',
                        'ahead_euvi_304_256_20251115_020530.jpg',
                    ],
                ],
            ],
        ],
        
        // STEREO beacon – latest EUVI 195 image
        'stereo-ssc.nascom.nasa.gov' => [
            'source' => 'stereo-ssc.nascom.nasa.gov',
            'base_url' => 'https://stereo-ssc.nascom.nasa.gov',
            'instrument' => null,
            'paths' => [
                [
                    'path' => '/beacon/latest_256/',
                    'pattern' => 'static',
                    'date_format' => null,
                    'file_types' => ['jpg'],
                    'filename_patterns' => ['ahead_euvi_195_latest.*', 'behind_euvi_195_latest.*'],
                    'sample_url' => 'https://stereo-ssc.nascom.nasa.gov/beacon/latest_256/ahead_euvi_195_latest.jpg',
                    'sample_filenames' => [
                        'ahead_euvi_195_latest.jpg',
                        'behind_euvi_195_latest.jpg',
                    ],
                ],
            ],
        ],
        
        // SECCHI / LASCO imagery from JHU/APL – LASCO PNGs with date-based paths
        'solar.jhuapl.edu' => [
            'source' => 'solar.jhuapl.edu',
            'base_url' => 'https://solar.jhuapl.edu',
            'instrument' => null,
            'paths' => [
                // LASCO 512 PNG path pattern
                [
                    'path' => '/secchi/png/soho/lasco/YYYY/YYYYMMDD/512/',
                    'pattern' => 'date_based',
                    'date_format' => 'YYYY/YYYYMMDD',
                    'file_types' => ['png'],
                    'filename_patterns' => ['lasco_c2_YYYYMMDD_HHMMSS.*', 'lasco_c3_YYYYMMDD_HHMMSS.*'],
                    'sample_url' => 'https://solar.jhuapl.edu/secchi/png/soho/lasco/2025/20251015/512/lasco_c2_20251015_010530.png',
                    'sample_filenames' => [
                        'lasco_c2_20251015_010530.png',
                        'lasco_c3_20251015_010530.png',
                    ],
                ],
            ],
        ],
    ];
    
    if (!isset($configs[$hostname])) {
        return null;
    }
    
    $config = $configs[$hostname];
    
    return [
        'source' => $config['source'],
        'base_url' => $config['base_url'],
        'instrument' => $config['instrument'],
        'paths' => $config['paths'],
        'generated_at' => date('Y-m-d H:i:s'),
    ];
}

// Main execution
// For SIDC/EUI we already have a sitemap from earlier; here we focus on other core sources.
$dataSources = [
    ['url' => 'https://solar.jhuapl.edu/secchi/', 'instrument' => null],
    ['url' => 'https://stereo-ssc.nascom.nasa.gov/beacon/', 'instrument' => null],
    ['url' => 'https://stereo.gsfc.nasa.gov/browse/', 'instrument' => null],
    ['url' => 'https://soho.nascom.nasa.gov/data/realtime/', 'instrument' => null],
];

logMessage("Starting sitemap generation for " . count($dataSources) . " data sources");
logMessage("Note: This may take a while. Progress will be logged.");

$sourceIndex = 0;
foreach ($dataSources as $source) {
    $sourceIndex++;
    logMessage("Processing source $sourceIndex/" . count($dataSources) . ": {$source['url']}");
    
    try {
        $sitemap = processDataSource($source['url'], $source['instrument']);
        
        // Save to file
        $filename = str_replace(['.', '/'], '_', $sitemap['source']) . '_sitemap.json';
        $filepath = $sitemapDir . '/' . $filename;
        file_put_contents($filepath, json_encode($sitemap, JSON_PRETTY_PRINT));
        
        logMessage("✓ Saved sitemap for {$sitemap['source']}: " . count($sitemap['paths']) . " paths");
    } catch (Exception $e) {
        logMessage("✗ Error processing {$source['url']}: " . $e->getMessage(), 'ERROR');
    } catch (Error $e) {
        logMessage("✗ Fatal error processing {$source['url']}: " . $e->getMessage(), 'ERROR');
    }
    
    logMessage("Completed source $sourceIndex/" . count($dataSources));
}

logMessage("Sitemap generation complete");


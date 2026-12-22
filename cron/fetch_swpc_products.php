<?php
/**
 * Fetch NOAA SWPC Products and Animations
 * Fetches the products page, extracts all product links, and visits each page
 * to extract animations and data
 */

require_once __DIR__ . '/../includes/functions.php';

logMessage('Starting SWPC products fetch');

$baseUrl = 'https://www.swpc.noaa.gov';
$productsUrl = $baseUrl . '/products';
$db = getDB();

// Ensure table exists for storing product data
$db->exec("
    CREATE TABLE IF NOT EXISTS swpc_products (
        id INT PRIMARY KEY AUTO_INCREMENT,
        product_name VARCHAR(255) NOT NULL,
        product_url VARCHAR(500) NOT NULL,
        product_slug VARCHAR(255),
        product_type VARCHAR(100),
        description TEXT,
        animation_urls JSON,
        data_urls JSON,
        image_urls JSON,
        metadata JSON,
        last_fetched DATETIME,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_product_slug (product_slug),
        INDEX idx_product_type (product_type),
        INDEX idx_last_fetched (last_fetched),
        UNIQUE KEY idx_unique_product_url (product_url)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
");

// Also ensure swpc_images table exists for storing animation frames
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
 * Extract all product links from the products page
 */
function extractProductLinks($html, $baseUrl) {
    $products = [];
    
    // Use DOMDocument to parse HTML
    $dom = new DOMDocument();
    @$dom->loadHTML('<?xml encoding="UTF-8">' . $html);
    $xpath = new DOMXPath($dom);
    
    // Find the view-content div
    $viewContent = $xpath->query("//div[contains(@class, 'view-content')]");
    
    if ($viewContent->length === 0) {
        logMessage('Could not find view-content div', 'WARNING');
        return $products;
    }
    
    // Find all <a> tags within view-content
    $links = $xpath->query(".//a[@href]", $viewContent->item(0));
    
    foreach ($links as $link) {
        $href = $link->getAttribute('href');
        $text = trim($link->textContent);
        
        if (empty($href) || empty($text)) {
            continue;
        }
        
        // Convert relative URLs to absolute
        if (strpos($href, 'http') !== 0) {
            if (strpos($href, '/') === 0) {
                $href = $baseUrl . $href;
            } else {
                $href = $baseUrl . '/' . $href;
            }
        }
        
        // Extract slug from URL
        $slug = basename(parse_url($href, PHP_URL_PATH));
        
        $products[] = [
            'name' => $text,
            'url' => $href,
            'slug' => $slug
        ];
    }
    
    return $products;
}

/**
 * Extract animations and data from a product page
 */
function extractProductData($html, $productUrl) {
    $data = [
        'animation_urls' => [],
        'data_urls' => [],
        'image_urls' => [],
        'description' => '',
        'metadata' => []
    ];
    
    // Use DOMDocument to parse HTML
    $dom = new DOMDocument();
    @$dom->loadHTML('<?xml encoding="UTF-8">' . $html);
    $xpath = new DOMXPath($dom);
    
    // Extract description (try to find main content)
    $contentNodes = $xpath->query("//div[contains(@class, 'field-body')] | //div[contains(@class, 'content')] | //div[contains(@class, 'product-description')]");
    if ($contentNodes->length > 0) {
        $data['description'] = trim($contentNodes->item(0)->textContent);
    }
    
    // Look for JSON animation URLs
    // Pattern: https://services.swpc.noaa.gov/products/animations/*.json
    if (preg_match_all('/https?:\/\/services\.swpc\.noaa\.gov\/products\/animations\/[^\s"\'<>]+\.json/i', $html, $matches)) {
        $data['animation_urls'] = array_unique($matches[0]);
    }
    
    // Look for animation JSON in script tags or data attributes
    $scripts = $xpath->query("//script");
    foreach ($scripts as $script) {
        $scriptContent = $script->textContent;
        // Look for JSON URLs in script content
        if (preg_match_all('/https?:\/\/[^\s"\'<>]+\.json/i', $scriptContent, $scriptMatches)) {
            foreach ($scriptMatches[0] as $url) {
                if (strpos($url, 'animations') !== false || strpos($url, 'products') !== false) {
                    $data['animation_urls'][] = $url;
                }
            }
        }
        
        // Look for sourceUrls or similar data attributes
        if (preg_match('/sourceUrls["\']?\s*[:=]\s*["\']([^"\']+\.json)["\']/i', $scriptContent, $sourceMatches)) {
            $url = $sourceMatches[1];
            if (strpos($url, 'http') !== 0) {
                $url = 'https://services.swpc.noaa.gov' . ltrim($url, '/');
            }
            $data['animation_urls'][] = $url;
        }
    }
    
    // Look for input elements with sourceUrls (like in the HTML you provided)
    $inputs = $xpath->query("//input[@class='sourceUrls' or contains(@name, 'source')]");
    foreach ($inputs as $input) {
        $value = $input->getAttribute('value');
        if (!empty($value) && (strpos($value, '.json') !== false || strpos($value, 'animations') !== false)) {
            if (strpos($value, 'http') !== 0) {
                $value = 'https://services.swpc.noaa.gov' . ltrim($value, '/');
            }
            $data['animation_urls'][] = $value;
        }
    }
    
    // Look for image URLs (animations, previews, etc.)
    if (preg_match_all('/https?:\/\/services\.swpc\.noaa\.gov\/[^\s"\'<>]+\.(jpg|jpeg|png|gif|webp)/i', $html, $imgMatches)) {
        $data['image_urls'] = array_unique($imgMatches[0]);
    }
    
    // Look for data URLs (CSV, TXT, etc.)
    if (preg_match_all('/https?:\/\/services\.swpc\.noaa\.gov\/[^\s"\'<>]+\.(csv|txt|dat)/i', $html, $dataMatches)) {
        $data['data_urls'] = array_unique($dataMatches[0]);
    }
    
    // Look for iframe sources (some products embed content)
    $iframes = $xpath->query("//iframe[@src]");
    foreach ($iframes as $iframe) {
        $src = $iframe->getAttribute('src');
        if (!empty($src)) {
            if (strpos($src, 'http') !== 0) {
                $src = 'https://www.swpc.noaa.gov' . ltrim($src, '/');
            }
            $data['metadata']['iframes'][] = $src;
        }
    }
    
    // Remove duplicates
    $data['animation_urls'] = array_values(array_unique($data['animation_urls']));
    $data['data_urls'] = array_values(array_unique($data['data_urls']));
    $data['image_urls'] = array_values(array_unique($data['image_urls']));
    
    return $data;
}

/**
 * Fetch and parse animation JSON
 */
function fetchAnimationFrames($animationUrl) {
    $json = httpRequest($animationUrl, ['timeout' => 30]);
    if (!$json) {
        return null;
    }
    
    $data = parseJSON($json);
    if (!$data) {
        return null;
    }
    
    return $data;
}

/**
 * Fetch directory listing and extract image filenames
 */
function fetchDirectoryListing($directoryUrl) {
    $html = httpRequest($directoryUrl, ['timeout' => 30]);
    if (!$html) {
        logMessage("  Failed to fetch directory listing: $directoryUrl", 'WARNING');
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
        $checkText = $href;
        if (empty($checkText) || $checkText === $text) {
            $checkText = $text;
        }
        $ext = strtolower(pathinfo($checkText, PATHINFO_EXTENSION));
        if (!in_array($ext, ['png', 'jpg', 'jpeg', 'gif', 'webp'])) {
            continue;
        }
        
        // Construct full URL - use the href as-is (which may be URL-encoded)
        if (strpos($href, 'http') === 0) {
            $fileUrl = $href;
        } else {
            // Ensure proper URL joining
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
                
                // Check extension
                $ext = strtolower(pathinfo($href, PATHINFO_EXTENSION));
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

try {
    logMessage("Fetching SWPC products page: $productsUrl");
    $html = httpRequest($productsUrl, ['timeout' => 60]);
    
    if (!$html) {
        throw new RuntimeException('Failed to fetch SWPC products page');
    }
    
    // Extract all product links
    $products = extractProductLinks($html, $baseUrl);
    logMessage("Found " . count($products) . " products");
    
    $processed = 0;
    $skipped = 0;
    $errors = 0;
    $totalAnimations = 0;
    
    foreach ($products as $product) {
        $productName = $product['name'];
        $productUrl = $product['url'];
        $productSlug = $product['slug'];
        
        logMessage("Processing product: $productName ($productUrl)");
        
        try {
            // Fetch product page
            $productHtml = httpRequest($productUrl, ['timeout' => 30]);
            if (!$productHtml) {
                logMessage("Failed to fetch product page: $productUrl", 'WARNING');
                $errors++;
                continue;
            }
            
            // Extract data from product page
            $productData = extractProductData($productHtml, $productUrl);
            
            // Determine product type
            $productType = 'Unknown';
            if (count($productData['animation_urls']) > 0) {
                $productType = 'Animation';
            } elseif (count($productData['data_urls']) > 0) {
                $productType = 'Data';
            } elseif (count($productData['image_urls']) > 0) {
                $productType = 'Image';
            }
            
            // Store product in database
            $stmt = $db->prepare("
                INSERT INTO swpc_products 
                (product_name, product_url, product_slug, product_type, description, animation_urls, data_urls, image_urls, metadata, last_fetched)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE
                    product_name = VALUES(product_name),
                    product_type = VALUES(product_type),
                    description = VALUES(description),
                    animation_urls = VALUES(animation_urls),
                    data_urls = VALUES(data_urls),
                    image_urls = VALUES(image_urls),
                    metadata = VALUES(metadata),
                    last_fetched = VALUES(last_fetched)
            ");
            
            $stmt->execute([
                $productName,
                $productUrl,
                $productSlug,
                $productType,
                $productData['description'],
                json_encode($productData['animation_urls']),
                json_encode($productData['data_urls']),
                json_encode($productData['image_urls']),
                json_encode($productData['metadata']),
                getCurrentUTC()
            ]);
            
            // Process animation URLs - ALWAYS check directory listings, don't trust JSON
            foreach ($productData['animation_urls'] as $animationUrl) {
                logMessage("  Processing animation: $animationUrl");
                
                $frameUrls = [];
                $directoryUrl = null;
                
                // Determine directory URL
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
                    logMessage("  Fetching directory listing: $directoryUrl");
                    $frameUrls = fetchDirectoryListing($directoryUrl);
                    logMessage("  Found " . count($frameUrls) . " files in directory");
                }
                
                // If directory listing failed or returned no files, try JSON as fallback
                if (empty($frameUrls) && substr($animationUrl, -1) !== '/') {
                    logMessage("  Directory listing empty, trying JSON fallback: $animationUrl");
                    $animationData = fetchAnimationFrames($animationUrl);
                    if ($animationData) {
                        // Extract frame URLs from animation JSON
                        $frames = [];
                        
                        if (isset($animationData['frames']) && is_array($animationData['frames'])) {
                            $frames = $animationData['frames'];
                        } elseif (isset($animationData['images']) && is_array($animationData['images'])) {
                            $frames = $animationData['images'];
                        } elseif (is_array($animationData) && array_keys($animationData) !== range(0, count($animationData) - 1)) {
                            // Associative array (object-like) - look for nested arrays
                            foreach ($animationData as $key => $value) {
                                if (is_array($value)) {
                                    $frames = array_merge($frames, $value);
                                }
                            }
                        } elseif (is_array($animationData)) {
                            // Direct numeric array - could be array of objects or strings
                            $frames = $animationData;
                        }
                        
                        // Convert frames to URLs
                        foreach ($frames as $frame) {
                            $frameUrl = null;
                            
                            // Handle different frame formats
                            if (is_array($frame)) {
                                $frameUrl = $frame['url'] ?? $frame['image'] ?? $frame['src'] ?? null;
                            } elseif (is_string($frame)) {
                                $frameUrl = $frame;
                            }
                            
                            if ($frameUrl && is_string($frameUrl)) {
                                // Convert relative URLs to absolute
                                if (strpos($frameUrl, 'http') !== 0) {
                                    $frameUrl = rtrim('https://services.swpc.noaa.gov', '/') . '/' . ltrim($frameUrl, '/');
                                }
                                $frameUrls[] = $frameUrl;
                            }
                        }
                        logMessage("  Found " . count($frameUrls) . " frames from JSON fallback");
                    }
                }
                
                if (empty($frameUrls)) {
                    logMessage("  No frames found", 'WARNING');
                    continue;
                }
                
                // Store animation frames in swpc_images table
                // Extract directory from directory URL (preferred) or animation URL
                $urlToUse = $directoryUrl ?: $animationUrl;
                $urlParts = parse_url($urlToUse);
                $pathParts = explode('/', trim($urlParts['path'] ?? '', '/'));
                // Find 'animations' in path and get everything after it
                $animIndex = array_search('animations', $pathParts);
                if ($animIndex !== false && isset($pathParts[$animIndex + 1])) {
                    $directory = 'animations/' . implode('/', array_slice($pathParts, $animIndex + 1));
                    // Remove trailing slash and filename if present
                    $directory = rtrim($directory, '/');
                    if (substr($directory, -5) === '.json') {
                        $directory = dirname($directory);
                    }
                } else {
                    $directory = 'animations/' . $productSlug;
                }
                
                $frameCount = 0;
                
                foreach ($frameUrls as $frameUrl) {
                    // Extract filename from URL, handling URL-encoded filenames
                    $urlPath = parse_url($frameUrl, PHP_URL_PATH);
                    $fileName = basename($urlPath);
                    // Decode URL-encoded filename
                    $fileName = urldecode($fileName);
                    
                    $filePath = $directory . '/' . $fileName;
                    
                    // Insert or update frame
                    $frameStmt = $db->prepare("
                        INSERT INTO swpc_images 
                        (file_path, file_name, directory, category, image_url, last_modified, metadata)
                        VALUES (?, ?, ?, ?, ?, ?, ?)
                        ON DUPLICATE KEY UPDATE
                            image_url = VALUES(image_url),
                            last_modified = VALUES(last_modified),
                            metadata = VALUES(metadata)
                    ");
                    
                    $frameStmt->execute([
                        $filePath,
                        $fileName,
                        $directory,
                        'Animations',
                        $frameUrl,
                        getCurrentUTC(),
                        json_encode([
                            'product' => $productSlug,
                            'animation_url' => $animationUrl,
                            'frame_index' => $frameCount
                        ])
                    ]);
                    
                    $frameCount++;
                }
                
                $totalAnimations += $frameCount;
                logMessage("  Extracted $frameCount frames from animation");
                
                if (empty($frameUrls) && !$isDirectory) {
                    logMessage("  Failed to fetch or parse animation JSON", 'WARNING');
                }
                
                // Small delay to avoid overwhelming the server
                usleep(500000); // 0.5 seconds
            }
            
            $processed++;
            
            // Small delay between products
            usleep(1000000); // 1 second
            
        } catch (Exception $e) {
            logMessage("Error processing product $productName: " . $e->getMessage(), 'ERROR');
            $errors++;
        }
    }
    
    logMessage("Completed SWPC products fetch");
    logMessage("  Processed: $processed");
    logMessage("  Skipped: $skipped");
    logMessage("  Errors: $errors");
    logMessage("  Total animation frames: $totalAnimations");
    
} catch (Exception $e) {
    logMessage("Fatal error in SWPC products fetch: " . $e->getMessage(), 'ERROR');
    exit(1);
}


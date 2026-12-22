<?php
/**
 * Fetch NOAA SWPC homepage headlines and associated imagery.
 */

require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/solar_image_helper.php';

logMessage('Starting SWPC headlines fetch');

$homepageUrl = 'https://www.swpc.noaa.gov/';
$db = getDB();

try {
    $db->exec("
        CREATE TABLE IF NOT EXISTS swpc_headlines (
            id INT PRIMARY KEY AUTO_INCREMENT,
            headline VARCHAR(255) NOT NULL,
            subheadline VARCHAR(255),
            description TEXT,
            link_url VARCHAR(500),
            image_url VARCHAR(500),
            local_image_path VARCHAR(500),
            image_metadata JSON,
            published_at DATETIME,
            source VARCHAR(100) DEFAULT 'swpc_homepage',
            raw_data JSON,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            UNIQUE KEY idx_headline_link (headline, link_url)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");

    $html = httpRequest($homepageUrl);
    if (!$html) {
        throw new RuntimeException('Failed to fetch SWPC homepage HTML');
    }

    $dom = new DOMDocument();
    // Suppress warnings for malformed HTML
    libxml_use_internal_errors(true);
    @$dom->loadHTML('<?xml encoding="UTF-8">' . $html);
    libxml_clear_errors();
    $xpath = new DOMXPath($dom);

// Find ALL slides, including hidden ones (they all have the same parent container)
$slides = $xpath->query("//div[@id='views_slideshow_cycle_teaser_section_slider_nodequeue-block_1_1']//div[contains(@id,'views_slideshow_cycle_div_slider_nodequeue-block_1_1_')]");
$slideImages = [];

logMessage("Found " . $slides->length . " slide divs");

foreach ($slides as $slide) {
    /** @var DOMElement $slide */
    $idAttr = $slide->getAttribute('id');
    $index = extractSlideIndex($idAttr);
    if ($index === null) {
        logMessage("Skipping slide - no index found in id: " . $idAttr);
        continue;
    }
    $imageUrl = extractImageUrl($slide, $xpath, $homepageUrl);
    $link = null;
    $linkNode = $xpath->query(".//a[@href]", $slide);
    if ($linkNode->length > 0) {
        $link = absolutizeUrl($linkNode->item(0)->getAttribute('href'), $homepageUrl);
    }
    logMessage("Slide {$index}: image=" . ($imageUrl ? 'yes' : 'no') . ", link=" . ($link ? 'yes' : 'no'));
    $slideImages[$index] = [
        'image_url' => $imageUrl,
        'link_url' => $link,
    ];
}

logMessage("Collected " . count($slideImages) . " slide images");

// Try multiple selectors to find all headline items
// Get ALL pager items, including any that might be in different containers
$pagerItems = $xpath->query("//div[contains(@id,'views_slideshow_pager_field_item_bottom_slider_nodequeue-block_1_1_')]");
$headlines = [];

logMessage("Found " . $pagerItems->length . " pager items");

// Also log all slide divs found
$allSlides = $xpath->query("//div[contains(@id,'views_slideshow_cycle_div_slider_nodequeue-block_1_1_')]");
logMessage("Found " . $allSlides->length . " slide divs");

foreach ($pagerItems as $pager) {
    /** @var DOMElement $pager */
    $idAttr = $pager->getAttribute('id');
    $index = extractSlideIndex($idAttr);
    if ($index === null) {
        logMessage("Skipping pager item - no index found in id: " . $idAttr);
        continue;
    }
    
    logMessage("Processing pager item index: {$index}, id: {$idAttr}");

    // Try multiple ways to extract headline
    $headline = trim(extractText($xpath, ".//div[contains(@class,'views-content-title')]//a", $pager));
    
    // Fallback: try without the anchor tag
    if ($headline === '') {
        $headline = trim(extractText($xpath, ".//div[contains(@class,'views-content-title')]", $pager));
    }
    
    // Fallback: try title field
    if ($headline === '') {
        $headline = trim(extractText($xpath, ".//div[contains(@class,'views-field-title')]//a", $pager));
    }
    
    // Fallback: try any link in the pager item that looks like a headline
    if ($headline === '') {
        $allLinks = $xpath->query(".//a[@href and not(contains(@href,'#'))]", $pager);
        if ($allLinks->length > 0) {
            $firstLink = $allLinks->item(0);
            $linkText = trim($firstLink->textContent);
            // Only use if it looks like a headline (not too short, not just a date)
            if (strlen($linkText) > 10 && !preg_match('/^\d{4}-\d{2}-\d{2}/', $linkText)) {
                $headline = $linkText;
            }
        }
    }
    
    // Last resort: try getting text from the first significant text node
    if ($headline === '') {
        $textContent = trim($pager->textContent);
        // Extract first meaningful line
        $lines = explode("\n", $textContent);
        foreach ($lines as $line) {
            $line = trim($line);
            if (strlen($line) > 20 && !preg_match('/^(published|Tuesday|Monday|Wednesday|Thursday|Friday|Saturday|Sunday)/i', $line)) {
                $headline = $line;
                break;
            }
        }
    }
    
    if ($headline === '') {
        // Log full HTML structure for debugging
        $htmlDump = '';
        if ($pager->hasChildNodes()) {
            foreach ($pager->childNodes as $child) {
                if ($child instanceof DOMElement) {
                    $htmlDump .= $child->nodeName . '[' . $child->getAttribute('class') . '] ';
                }
            }
        }
        logMessage("Skipping pager item index {$index} - no headline found. Structure: {$htmlDump}. Text content: " . substr($pager->textContent, 0, 300));
        continue;
    }
    
    logMessage("Extracted headline for index {$index}: " . substr($headline, 0, 60));

    // Try multiple ways to extract description
    $description = trim(extractText($xpath, ".//div[contains(@class,'views-content-body')]", $pager));
    if ($description === '') {
        $description = trim(extractText($xpath, ".//div[contains(@class,'views-field-body')]//div[contains(@class,'views-content-body')]", $pager));
    }
    
    // Try multiple ways to extract published date
    $publishedRaw = trim(extractText($xpath, ".//div[contains(@class,'views-content-changed')]", $pager));
    if ($publishedRaw === '') {
        $publishedRaw = trim(extractText($xpath, ".//div[contains(@class,'views-field-changed')]//div[contains(@class,'views-content-changed')]", $pager));
    }
    // Also try label + content
    if ($publishedRaw === '') {
        $labelText = trim(extractText($xpath, ".//label[contains(@class,'view-label-changed')]", $pager));
        $contentText = trim(extractText($xpath, ".//div[contains(@class,'views-content-changed')]//a", $pager));
        if ($contentText) {
            $publishedRaw = $labelText . ' ' . $contentText;
        }
    }
    
    $publishedAt = normalizePublishedDate($publishedRaw);

    // Try multiple ways to extract link
    $linkNode = $xpath->query(".//div[contains(@class,'views-content-title')]//a[@href]", $pager);
    $linkUrl = null;
    if ($linkNode->length > 0) {
        $linkUrl = absolutizeUrl($linkNode->item(0)->getAttribute('href'), $homepageUrl);
    } elseif (!empty($slideImages[$index]['link_url'])) {
        $linkUrl = $slideImages[$index]['link_url'];
    } else {
        // Try finding link in title field
        $linkNode = $xpath->query(".//div[contains(@class,'views-field-title')]//a[@href]", $pager);
        if ($linkNode->length > 0) {
            $linkUrl = absolutizeUrl($linkNode->item(0)->getAttribute('href'), $homepageUrl);
        }
    }

    // Try to get image from slideImages array first
    $imageUrl = $slideImages[$index]['image_url'] ?? null;
    
    // If no image found in slideImages, try to find it in the corresponding slide div
    if (!$imageUrl) {
        $slideDiv = $xpath->query("//div[@id='views_slideshow_cycle_div_slider_nodequeue-block_1_1_{$index}']")->item(0);
        if ($slideDiv) {
            $imageUrl = extractImageUrl($slideDiv, $xpath, $homepageUrl);
            logMessage("Found image for index {$index} from slide div: " . ($imageUrl ? 'yes' : 'no'));
        } else {
            logMessage("No slide div found for index {$index}");
        }
    }

    $cacheResult = null;
    if ($imageUrl) {
        $cacheResult = cacheRemoteSolarImage(
            'swpc_headline',
            slugify($headline) . '-' . $index,
            $imageUrl,
            [
                'subdir' => 'assets/images/solar/swpc_headlines',
                'metadata' => [
                    'headline' => $headline,
                    'original_url' => $imageUrl,
                    'source_page' => $homepageUrl,
                ],
            ]
        );
    }

    logMessage("Processing headline {$index}: " . substr($headline, 0, 50) . "...");
    
    $headlines[] = [
        'headline' => $headline,
        'subheadline' => null,
        'description' => $description ?: null,
        'published_at' => $publishedAt,
        'link_url' => $linkUrl,
        'image_url' => $imageUrl,
        'local_image_path' => $cacheResult['local_path'] ?? null,
        'image_metadata' => $cacheResult ? [
            'image_url' => $cacheResult['image_url'] ?? $imageUrl,
            'snapshot_time' => $cacheResult['snapshot_time'] ?? null,
            'timestamp' => $cacheResult['timestamp'] ?? null,
        ] : null,
        'raw' => [
            'published_raw' => $publishedRaw,
            'index' => $index,
            'id' => $idAttr,
        ],
    ];
}

logMessage("Processed " . count($headlines) . " headlines total");

// Log summary of what was found
$headlineTitles = array_map(function($h) {
    return substr($h['headline'], 0, 50);
}, $headlines);
logMessage("Headlines found: " . implode(' | ', $headlineTitles));

if (empty($headlines)) {
    throw new RuntimeException('No headline cards were parsed from SWPC homepage');
}

if (count($headlines) < $pagerItems->length) {
    logMessage("WARNING: Only processed " . count($headlines) . " headlines out of " . $pagerItems->length . " pager items found");
}

    $insertStmt = $db->prepare("
        INSERT INTO swpc_headlines
            (headline, subheadline, description, link_url, image_url, local_image_path,
             image_metadata, published_at, raw_data)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
            subheadline = VALUES(subheadline),
            description = VALUES(description),
            image_url = VALUES(image_url),
            local_image_path = VALUES(local_image_path),
            image_metadata = VALUES(image_metadata),
            published_at = VALUES(published_at),
            raw_data = VALUES(raw_data),
            updated_at = CURRENT_TIMESTAMP
    ");

    $inserted = 0;
    foreach ($headlines as $card) {
        $insertStmt->execute([
            $card['headline'],
            $card['subheadline'],
            $card['description'],
            $card['link_url'],
            $card['image_url'],
            $card['local_image_path'],
            $card['image_metadata'] ? json_encode($card['image_metadata']) : null,
            $card['published_at'],
            json_encode($card['raw']),
        ]);
        $inserted++;
    }

    // Keep only the latest 20 records
    $db->exec("
        DELETE FROM swpc_headlines
        WHERE id NOT IN (
            SELECT id FROM (
                SELECT id FROM swpc_headlines ORDER BY published_at DESC, id DESC LIMIT 20
            ) t
        )
    ");

    logMessage("SWPC headline fetch complete: {$inserted} upserted");

} catch (Throwable $e) {
    logMessage('Error fetching SWPC headlines: ' . $e->getMessage(), 'ERROR');
    exit(1);
}

/**
 * Extract text helper.
 */
function extractText(DOMXPath $xpath, string $query, DOMNode $context): string
{
    $nodeList = $xpath->query($query, $context);
    if ($nodeList->length === 0) {
        return '';
    }

    $pieces = [];
    foreach ($nodeList as $node) {
        $pieces[] = $node->textContent;
    }
    return trim(preg_replace('/\s+/', ' ', implode(' ', $pieces)));
}

/**
 * Extract image URL from slide.
 */
function extractImageUrl(DOMElement $slide, DOMXPath $xpath, string $baseUrl): ?string
{
    $imgNode = $xpath->query(".//img[@src]", $slide);
    if ($imgNode->length > 0) {
        return absolutizeUrl($imgNode->item(0)->getAttribute('src'), $baseUrl);
    }

    $styleNode = $xpath->query(".//*[contains(@style,'background-image')]", $slide);
    if ($styleNode->length > 0) {
        $style = $styleNode->item(0)->getAttribute('style');
        if (preg_match('/background-image\s*:\s*url\(([^)]+)\)/i', $style, $matches)) {
            $url = trim($matches[1], "'\" ");
            return absolutizeUrl($url, $baseUrl);
        }
    }

    return null;
}

/**
 * Resolve relative URLs.
 */
function absolutizeUrl(?string $url, string $base): ?string
{
    if (!$url) {
        return null;
    }
    if (preg_match('~^https?://~i', $url)) {
        return $url;
    }
    if (str_starts_with($url, '//')) {
        return 'https:' . $url;
    }
    return rtrim($base, '/') . '/' . ltrim($url, '/');
}

/**
 * Normalize published string to MySQL datetime.
 */
function normalizePublishedDate(?string $raw): ?string
{
    if (!$raw) {
        return null;
    }
    $clean = trim(preg_replace('/^[Pp]ublished\s*:\s*/', '', $raw));
    if ($clean === '') {
        return null;
    }
    try {
        $dt = new DateTime($clean, new DateTimeZone('UTC'));
    } catch (Exception $e) {
        try {
            $dt = new DateTime($clean);
            $dt->setTimezone(new DateTimeZone('UTC'));
        } catch (Exception $e2) {
            return null;
        }
    }
    return $dt->format('Y-m-d H:i:s');
}

/**
 * Slug helper for image type.
 */
function slugify(string $text): string
{
    $text = strtolower(trim($text));
    $text = preg_replace('/[^a-z0-9]+/i', '-', $text);
    $text = trim($text, '-');
    if ($text === '') {
        $text = 'headline';
    }
    return substr($text, 0, 40);
}

/**
 * Extract slide index from element id suffix.
 */
function extractSlideIndex(?string $idAttr): ?int
{
    if (!$idAttr) {
        return null;
    }
    if (preg_match('/_(\d+)$/', $idAttr, $matches)) {
        return (int) $matches[1];
    }
    return null;
}



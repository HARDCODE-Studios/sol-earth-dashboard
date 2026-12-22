<?php
/**
 * Fetch Astronomer's Telegram articles
 * Fetches the homepage, parses article listings, and stores them in the database
 */

require_once __DIR__ . '/../includes/functions.php';

logMessage('Starting Astronomer\'s Telegram fetch');

$baseUrl = 'https://www.astronomerstelegram.org/';
$db = getDB();

try {
    // Create table for storing articles
    $db->exec("
        CREATE TABLE IF NOT EXISTS astronomers_telegram (
            id INT PRIMARY KEY AUTO_INCREMENT,
            telegram_number INT NOT NULL,
            title VARCHAR(500) NOT NULL,
            description TEXT,
            link_url VARCHAR(500) NOT NULL,
            authors TEXT,
            published_at DATETIME,
            source VARCHAR(100) DEFAULT 'astronomerstelegram.org',
            raw_data JSON,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_telegram_number (telegram_number),
            INDEX idx_published_at (published_at),
            INDEX idx_created_at (created_at),
            UNIQUE KEY idx_unique_telegram_number (telegram_number)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");
    
    // Add description column if it doesn't exist (for existing databases)
    try {
        $db->exec("ALTER TABLE astronomers_telegram ADD COLUMN description TEXT AFTER title");
    } catch (PDOException $e) {
        // Column already exists, ignore
        if (strpos($e->getMessage(), 'Duplicate column name') === false) {
            logMessage("Warning: Could not add description column: " . $e->getMessage(), 'WARNING');
        }
    }

    // Fetch the HTML
    $html = httpRequest($baseUrl);
    if (!$html) {
        throw new RuntimeException('Failed to fetch Astronomer\'s Telegram HTML');
    }

    // Parse HTML using DOMDocument
    $dom = new DOMDocument();
    @$dom->loadHTML($html);
    $xpath = new DOMXPath($dom);

    // Find all article rows in the main table
    // Pattern: <TR valign=top><TD class="num">17505</TD><TD class="title">...</TD><TD class="author">...</TD></TR>
    // Use contains() to handle extra spaces in class attributes
    $articleRows = $xpath->query("//table//tr[td[contains(@class, 'num')] and td[contains(@class, 'title')] and td[contains(@class, 'author')]]");
    
    $articles = [];
    
    foreach ($articleRows as $row) {
        // Extract telegram number
        $numNodes = $xpath->query(".//td[contains(@class, 'num')]", $row);
        if ($numNodes->length === 0) continue;
        $telegramNumber = (int) trim($numNodes->item(0)->textContent);
        if ($telegramNumber <= 0) continue;

        // Extract title and link
        $titleNodes = $xpath->query(".//td[contains(@class, 'title')]//a[@href]", $row);
        if ($titleNodes->length === 0) continue;
        $titleNode = $titleNodes->item(0);
        $title = trim($titleNode->textContent);
        $linkUrl = $titleNode->getAttribute('href');
        
        // Make link absolute if relative
        if (!preg_match('~^https?://~i', $linkUrl)) {
            $linkUrl = rtrim($baseUrl, '/') . '/' . ltrim($linkUrl, '/');
        }

        // Extract authors and date
        $authorNodes = $xpath->query(".//td[contains(@class, 'author')]", $row);
        $authors = '';
        $publishedAt = null;
        
        if ($authorNodes->length > 0) {
            $authorNode = $authorNodes->item(0);
            $authorText = trim($authorNode->textContent);
            
            // Extract date from <EM> tags using XPath (format: "21 Nov 2025; 16:51 UT")
            $emNodes = $xpath->query(".//em", $authorNode);
            if ($emNodes->length > 0) {
                $dateStr = trim($emNodes->item(0)->textContent);
                // Parse date: "21 Nov 2025; 16:51 UT"
                $dateStr = str_replace(';', '', $dateStr);
                $dateStr = trim($dateStr);
                // Remove "UT" and add "UTC" if needed
                if (preg_match('/\d{1,2}\s+\w+\s+\d{4}\s+\d{1,2}:\d{2}\s*UT/i', $dateStr)) {
                    $dateStr = str_replace('UT', 'UTC', $dateStr);
                } elseif (!preg_match('/UTC?$/i', $dateStr)) {
                    $dateStr .= ' UTC';
                }
                try {
                    $dt = new DateTime($dateStr, new DateTimeZone('UTC'));
                    $publishedAt = $dt->format('Y-m-d H:i:s');
                } catch (Exception $e) {
                    logMessage("Failed to parse date: $dateStr - " . $e->getMessage(), 'WARNING');
                }
            }
            
            // Extract authors (all text nodes before the EM tag)
            $authorParts = [];
            foreach ($authorNode->childNodes as $child) {
                if ($child->nodeType === XML_TEXT_NODE) {
                    $text = trim($child->textContent);
                    if ($text) {
                        $authorParts[] = $text;
                    }
                } elseif ($child->nodeName === 'BR' || $child->nodeName === 'br') {
                    break; // Stop at first BR
                } elseif ($child->nodeName === 'EM' || $child->nodeName === 'em') {
                    break; // Stop at EM (date)
                }
            }
            $authors = trim(implode(' ', $authorParts));
            if (empty($authors)) {
                // Fallback: get all text before first BR or EM
                $authorHtml = $authorNode->ownerDocument->saveHTML($authorNode);
                if (preg_match('/^(.+?)(?:<BR|<br|<EM|<em)/i', $authorHtml, $authorMatches)) {
                    $authors = trim(strip_tags($authorMatches[1]));
                } else {
                    $authors = trim(strip_tags($authorText));
                }
            }
        }

        // Try to extract a description from the title (use first part as description if title is long)
        $description = null;
        if (strlen($title) > 100) {
            // Use first sentence or first 150 characters as description
            if (preg_match('/^(.+?[.!?])\s/', $title, $matches)) {
                $description = trim($matches[1]);
            } else {
                $description = substr($title, 0, 150) . '...';
            }
        }
        
        $articles[] = [
            'telegram_number' => $telegramNumber,
            'title' => $title,
            'description' => $description,
            'link_url' => $linkUrl,
            'authors' => $authors ?: null,
            'published_at' => $publishedAt,
            'raw' => [
                'raw_author_text' => $authorText ?? '',
            ],
        ];
    }

    if (empty($articles)) {
        logMessage('No articles were parsed from Astronomer\'s Telegram homepage', 'WARNING');
    } else {
        logMessage("Parsed " . count($articles) . " articles from Astronomer's Telegram");
    }

    // Insert/update articles
    $insertStmt = $db->prepare("
        INSERT INTO astronomers_telegram
            (telegram_number, title, description, link_url, authors, published_at, raw_data)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
            title = VALUES(title),
            description = VALUES(description),
            link_url = VALUES(link_url),
            authors = VALUES(authors),
            published_at = VALUES(published_at),
            raw_data = VALUES(raw_data),
            updated_at = CURRENT_TIMESTAMP
    ");

    $inserted = 0;
    foreach ($articles as $article) {
        $insertStmt->execute([
            $article['telegram_number'],
            $article['title'],
            $article['description'],
            $article['link_url'],
            $article['authors'],
            $article['published_at'],
            json_encode($article['raw']),
        ]);
        $inserted++;
    }

    // Keep only the latest 100 records
    $db->exec("
        DELETE FROM astronomers_telegram
        WHERE id NOT IN (
            SELECT id FROM (
                SELECT id FROM astronomers_telegram 
                ORDER BY telegram_number DESC, published_at DESC, id DESC 
                LIMIT 100
            ) t
        )
    ");

    logMessage("Astronomer's Telegram fetch complete: {$inserted} articles processed");

} catch (Throwable $e) {
    logMessage('Error fetching Astronomer\'s Telegram: ' . $e->getMessage(), 'ERROR');
    exit(1);
}


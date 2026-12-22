<?php
/**
 * Fetch Planet Images from Wikipedia
 * Downloads the main image for each planet from Wikipedia and saves them locally
 */

// Create planets directory if it doesn't exist
$planetsDir = __DIR__ . '/../assets/images/planets';
if (!is_dir($planetsDir)) {
    mkdir($planetsDir, 0755, true);
}

// Planet Wikipedia pages
$planets = [
    'Mercury' => 'Mercury_(planet)',
    'Venus' => 'Venus',
    'Mars' => 'Mars',
    'Jupiter' => 'Jupiter',
    'Saturn' => 'Saturn',
    'Uranus' => 'Uranus',
    'Neptune' => 'Neptune'
];

function fetchPlanetImage($planetName, $wikiPage) {
    global $planetsDir;
    
    echo "Fetching image for {$planetName}...\n";
    
    // Use Wikipedia API to get the main image
    $apiUrl = "https://en.wikipedia.org/api/rest_v1/page/summary/{$wikiPage}";
    
    $ch = curl_init($apiUrl);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_USERAGENT, 'SolarDamageReport/1.0 (https://solar-damage-report.hc/)');
    curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    
    if ($httpCode !== 200) {
        echo "  Error: HTTP {$httpCode}\n";
        return false;
    }
    
    $data = json_decode($response, true);
    
    if (!isset($data['originalimage']['source'])) {
        echo "  Error: No image found in API response\n";
        // Try alternative method - get thumbnail and convert to original
        if (isset($data['thumbnail']['source'])) {
            $thumbnailUrl = $data['thumbnail']['source'];
            // Remove size parameters to get original
            $imageUrl = preg_replace('/\/\d+px-/', '/', $thumbnailUrl);
            $imageUrl = str_replace('/thumb/', '/', $imageUrl);
            $imageUrl = preg_replace('/\/[^\/]+$/', '', $imageUrl) . '/' . basename($thumbnailUrl);
        } else {
            return false;
        }
    } else {
        $imageUrl = $data['originalimage']['source'];
    }
    
    echo "  Found image: {$imageUrl}\n";
    
    // Download the image using cURL with proper headers
    $ch = curl_init($imageUrl);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_USERAGENT, 'SolarDamageReport/1.0 (https://solar-damage-report.hc/; contact@example.com)');
    curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
    curl_setopt($ch, CURLOPT_REFERER, 'https://en.wikipedia.org/');
    $imageData = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    
    if ($httpCode !== 200 || $imageData === false) {
        echo "  Error: Failed to download image (HTTP {$httpCode})\n";
        return false;
    }
    
    // Determine file extension
    $extension = 'jpg';
    if (preg_match('/\.(jpg|jpeg|png|gif|webp)$/i', $imageUrl, $matches)) {
        $extension = strtolower($matches[1]);
        if ($extension === 'jpeg') $extension = 'jpg';
    }
    
    $filename = strtolower($planetName) . '.' . $extension;
    $filepath = $planetsDir . '/' . $filename;
    
    if (file_put_contents($filepath, $imageData) === false) {
        echo "  Error: Failed to save image to {$filepath}\n";
        return false;
    }
    
    echo "  Saved to: {$filepath}\n";
    return true;
}

// Fetch images for all planets
echo "Starting planet image fetch...\n\n";

$successCount = 0;
foreach ($planets as $planetName => $wikiPage) {
    if (fetchPlanetImage($planetName, $wikiPage)) {
        $successCount++;
    }
    echo "\n";
    sleep(1); // Be nice to Wikipedia's servers
}

echo "Completed! Successfully fetched {$successCount} out of " . count($planets) . " planet images.\n";


<?php
/**
 * Fetch Moon Phase Images from Wikipedia
 * Downloads images for each moon phase from Wikipedia
 */

// Create moon phases directory if it doesn't exist
$moonPhasesDir = __DIR__ . '/../assets/images/moon-phases';
if (!is_dir($moonPhasesDir)) {
    mkdir($moonPhasesDir, 0755, true);
}

// Moon phase Wikipedia pages - try individual pages first, then fallback to Moon page
$moonPhases = [
    'new' => ['New_Moon', 'Moon'],
    'waxing-crescent' => ['Waxing_crescent', 'Moon'],
    'first-quarter' => ['First_quarter_moon', 'Moon'],
    'waxing-gibbous' => ['Waxing_gibbous', 'Moon'],
    'full' => ['Full_moon', 'Moon'],
    'waning-gibbous' => ['Waning_gibbous', 'Moon'],
    'last-quarter' => ['Last_quarter_moon', 'Moon'],
    'waning-crescent' => ['Waning_crescent', 'Moon']
];

function fetchMoonPhaseImage($phaseKey, $wikiPages) {
    global $moonPhasesDir;
    
    echo "Fetching image for {$phaseKey}...\n";
    
    $imageUrl = null;
    $found = false;
    
    // Try each wiki page in order
    foreach ($wikiPages as $wikiPage) {
        $apiUrl = "https://en.wikipedia.org/api/rest_v1/page/summary/{$wikiPage}";
        
        $ch = curl_init($apiUrl);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_USERAGENT, 'SolarDamageReport/1.0 (https://solar-damage-report.hc/)');
        curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
        curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        
        if ($httpCode === 200) {
            $data = json_decode($response, true);
            
            // Try to get image
            if (isset($data['originalimage']['source'])) {
                $imageUrl = $data['originalimage']['source'];
                $found = true;
                break;
            } elseif (isset($data['thumbnail']['source'])) {
                // Try to get larger version from thumbnail
                $thumbnailUrl = $data['thumbnail']['source'];
                $imageUrl = preg_replace('/\/\d+px-/', '/', $thumbnailUrl);
                $imageUrl = str_replace('/thumb/', '/', $imageUrl);
                $imageUrl = preg_replace('/\/[^\/]+$/', '', $imageUrl) . '/' . basename($thumbnailUrl);
                $found = true;
                break;
            }
        }
    }
    
    // If no image found from individual pages, try to get from Moon page table
    if (!$found) {
        echo "  Trying to extract from Moon page...\n";
        // For now, we'll use a generic approach - in production, you might want to parse the Moon page HTML
        // But Wikipedia API summary should work for most phases
    }
    
    if (!$imageUrl) {
        echo "  Error: No image found\n";
        return false;
    }
    
    echo "  Found image: {$imageUrl}\n";
    
    // Download the image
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
    if (preg_match('/\.(jpg|jpeg|png|gif|webp|svg)$/i', $imageUrl, $matches)) {
        $extension = strtolower($matches[1]);
        if ($extension === 'jpeg') $extension = 'jpg';
        if ($extension === 'svg') $extension = 'png'; // Convert SVG to PNG reference
    }
    
    $filename = $phaseKey . '.' . $extension;
    $filepath = $moonPhasesDir . '/' . $filename;
    
    if (file_put_contents($filepath, $imageData) === false) {
        echo "  Error: Failed to save image to {$filepath}\n";
        return false;
    }
    
    echo "  Saved to: {$filepath}\n";
    return true;
}

// Fetch images for all moon phases
echo "Starting moon phase image fetch...\n\n";

$successCount = 0;
foreach ($moonPhases as $phaseKey => $wikiPages) {
    if (fetchMoonPhaseImage($phaseKey, $wikiPages)) {
        $successCount++;
    }
    echo "\n";
    sleep(1); // Be nice to Wikipedia's servers
}

echo "Completed! Successfully fetched {$successCount} out of " . count($moonPhases) . " moon phase images.\n";


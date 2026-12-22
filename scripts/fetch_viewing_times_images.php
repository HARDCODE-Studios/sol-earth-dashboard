<?php
/**
 * Fetch Viewing Times Images from Wikipedia/Unsplash
 * Downloads example images for each viewing time
 */

// Create viewing times directory if it doesn't exist
$viewingTimesDir = __DIR__ . '/../assets/images/viewing-times';
if (!is_dir($viewingTimesDir)) {
    mkdir($viewingTimesDir, 0755, true);
}

// Viewing times with their Wikipedia/Unsplash search terms
$viewingTimes = [
    'sunset' => [
        'wiki' => 'Sunset',
        'unsplash' => 'sunset+sky',
        'description' => 'Sunset'
    ],
    'twilight' => [
        'wiki' => 'Twilight',
        'unsplash' => 'twilight+evening+sky',
        'description' => 'Twilight'
    ],
    'night-sky' => [
        'wiki' => 'Night_sky',
        'unsplash' => 'night+sky+stars',
        'description' => 'Night Sky'
    ],
    'moonrise' => [
        'wiki' => 'Moonrise',
        'unsplash' => 'moonrise+full+moon',
        'description' => 'Moonrise'
    ],
    'sunrise' => [
        'wiki' => 'Sunrise',
        'unsplash' => 'sunrise+morning+sky',
        'description' => 'Sunrise'
    ]
];

function fetchViewingTimeImage($key, $data) {
    global $viewingTimesDir;
    
    echo "Fetching image for {$key}...\n";
    
    $imageUrl = null;
    
    // Try Wikipedia first
    $wikiApiUrl = "https://en.wikipedia.org/api/rest_v1/page/summary/{$data['wiki']}";
    
    $ch = curl_init($wikiApiUrl);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_USERAGENT, 'SolarDamageReport/1.0 (https://solar-damage-report.hc/)');
    curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, false);
    $response = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    
    if ($httpCode === 200) {
        $wikiData = json_decode($response, true);
        
        if (isset($wikiData['originalimage']['source'])) {
            $imageUrl = $wikiData['originalimage']['source'];
        } elseif (isset($wikiData['thumbnail']['source'])) {
            $thumbnailUrl = $wikiData['thumbnail']['source'];
            $imageUrl = preg_replace('/\/\d+px-/', '/', $thumbnailUrl);
            $imageUrl = str_replace('/thumb/', '/', $imageUrl);
            $imageUrl = preg_replace('/\/[^\/]+$/', '', $imageUrl) . '/' . basename($thumbnailUrl);
        }
    }
    
    // If Wikipedia didn't work, try Unsplash (free stock photos)
    if (!$imageUrl) {
        echo "  Wikipedia didn't have image, trying Unsplash...\n";
        // Use Unsplash Source API (free, no key required for basic usage)
        $unsplashUrl = "https://source.unsplash.com/400x300/?{$data['unsplash']}";
        // Note: Unsplash Source is deprecated, but we can try it
        // For production, you'd want to use the Unsplash API with a key
        $imageUrl = $unsplashUrl;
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
    curl_setopt($ch, CURLOPT_TIMEOUT, 10);
    $imageData = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    
    if ($httpCode !== 200 || $imageData === false || strlen($imageData) < 1000) {
        echo "  Error: Failed to download image (HTTP {$httpCode})\n";
        return false;
    }
    
    // Determine file extension
    $extension = 'jpg';
    if (preg_match('/\.(jpg|jpeg|png|gif|webp)$/i', $imageUrl, $matches)) {
        $extension = strtolower($matches[1]);
        if ($extension === 'jpeg') $extension = 'jpg';
    }
    
    $filename = $key . '.' . $extension;
    $filepath = $viewingTimesDir . '/' . $filename;
    
    if (file_put_contents($filepath, $imageData) === false) {
        echo "  Error: Failed to save image to {$filepath}\n";
        return false;
    }
    
    echo "  Saved to: {$filepath}\n";
    return true;
}

// Fetch images for all viewing times
echo "Starting viewing times image fetch...\n\n";

$successCount = 0;
foreach ($viewingTimes as $key => $data) {
    if (fetchViewingTimeImage($key, $data)) {
        $successCount++;
    }
    echo "\n";
    sleep(1); // Be nice to servers
}

echo "Completed! Successfully fetched {$successCount} out of " . count($viewingTimes) . " viewing time images.\n";
echo "\nNote: If some images failed, you may need to manually add appropriate images to assets/images/viewing-times/\n";


<?php
/**
 * API Endpoint: Convert JP2 to PNG
 * Fetches JP2 image and converts it to PNG using available tools
 */

header('Content-Type: application/json');
require_once __DIR__ . '/../includes/functions.php';

try {
    $jp2Url = $_GET['url'] ?? null;
    
    if (!$jp2Url) {
        throw new Exception('JP2 URL parameter required');
    }
    
    // Fetch JP2 image
    $ch = curl_init($jp2Url);
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
    curl_setopt($ch, CURLOPT_TIMEOUT, 20);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);
    curl_setopt($ch, CURLOPT_USERAGENT, 'Solar Damage Report/1.0');
    
    $jp2Data = curl_exec($ch);
    $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    
    if ($httpCode !== 200 || !$jp2Data) {
        throw new Exception('Failed to fetch JP2 image');
    }
    
    // Check if ImageMagick is available
    $imagickAvailable = extension_loaded('imagick');
    
    if ($imagickAvailable) {
        try {
            $imagick = new Imagick();
            $imagick->readImageBlob($jp2Data);
            $imagick->setImageFormat('png');
            $pngData = $imagick->getImageBlob();
            $imagick->clear();
            $imagick->destroy();
            
            $base64 = base64_encode($pngData);
            $dataUrl = 'data:image/png;base64,' . $base64;
            
            echo json_encode([
                'success' => true,
                'image_url' => $dataUrl,
                'source' => 'imagick_conversion',
                'size' => strlen($pngData)
            ]);
            exit;
        } catch (Exception $e) {
            // ImageMagick failed, try other methods
        }
    }
    
    // Try using GD (won't work for JP2, but check anyway)
    // GD doesn't support JP2, so skip
    
    // Fallback: Return JP2 data as base64 (frontend will need to handle)
    $base64 = base64_encode($jp2Data);
    $dataUrl = 'data:image/jp2;base64,' . $base64;
    
    echo json_encode([
        'success' => false,
        'error' => 'JP2 conversion not available - ImageMagick required',
        'jp2_data_url' => $dataUrl,
        'note' => 'Browser cannot display JP2 directly'
    ]);
    
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage()
    ]);
}


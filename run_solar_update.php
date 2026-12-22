<?php
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
if (!is_callable('exec')) {
    fwrite(STDERR, "This legacy local CLI utility needs exec and is not used by the hosted schedule.\n");
    exit(1);
}

/**
 * Standalone script to update solar events with full output
 * Run this from terminal: php run_solar_update.php
 */

error_reporting(E_ALL);
ini_set('display_errors', 1);

echo "========================================\n";
echo "Solar Events Database Update Script\n";
echo "========================================\n\n";

require_once __DIR__ . '/includes/functions.php';

try {
    $db = getDB();
    echo "✓ Database connected\n\n";
    
    // Get current state
    $stmt = $db->query("SELECT COUNT(*) as total FROM solar_events");
    $totalBefore = $stmt->fetch(PDO::FETCH_ASSOC)['total'];
    
    $stmt = $db->query("SELECT MAX(COALESCE(peak_time, start_time)) as last_date FROM solar_events WHERE COALESCE(peak_time, start_time) IS NOT NULL");
    $result = $stmt->fetch(PDO::FETCH_ASSOC);
    $lastDate = $result['last_date'] ?? null;
    
    echo "Current state:\n";
    echo "  Total events: $totalBefore\n";
    echo "  Last entry: " . ($lastDate ?? 'None') . "\n\n";
    
    // Scripts to run
    $scripts = [
        'fetch_solar_flares.php' => __DIR__ . '/cron/fetch_solar_flares.php',
        'fetch_comprehensive_flares.php' => __DIR__ . '/cron/fetch_comprehensive_flares.php',
        'fetch_nasa_donki.php' => __DIR__ . '/cron/fetch_nasa_donki.php'
    ];
    
    echo "Running update scripts...\n";
    echo str_repeat("-", 50) . "\n\n";
    
    $phpBinary = defined('PHP_BINARY') ? PHP_BINARY : 'php';
    echo "Using PHP: $phpBinary\n\n";
    
    foreach ($scripts as $name => $script) {
        if (!file_exists($script)) {
            echo "✗ $name - FILE NOT FOUND\n";
            continue;
        }
        
        echo "Running: $name\n";
        echo "  Path: $script\n";
        
        $startTime = microtime(true);
        $output = [];
        $returnVar = 0;
        
        $command = escapeshellarg($phpBinary) . ' ' . escapeshellarg($script) . ' 2>&1';
        echo "  Command: $command\n";
        
        exec($command, $output, $returnVar);
        
        $duration = round(microtime(true) - $startTime, 2);
        
        if ($returnVar === 0) {
            echo "  ✓ Completed in {$duration}s\n";
        } else {
            echo "  ✗ Failed with exit code: $returnVar\n";
        }
        
        if (!empty($output)) {
            $outputPreview = implode("\n", array_slice($output, 0, 5));
            if (count($output) > 5) {
                $outputPreview .= "\n  ... (" . (count($output) - 5) . " more lines)";
            }
            echo "  Output preview:\n";
            foreach (explode("\n", $outputPreview) as $line) {
                if (!empty(trim($line))) {
                    echo "    $line\n";
                }
            }
        }
        
        echo "\n";
    }
    
    echo str_repeat("-", 50) . "\n\n";
    echo "Checking results...\n\n";
    
    // Get new state
    $stmt = $db->query("SELECT COUNT(*) as total FROM solar_events");
    $totalAfter = $stmt->fetch(PDO::FETCH_ASSOC)['total'];
    
    $stmt = $db->query("SELECT MAX(COALESCE(peak_time, start_time)) as latest_date FROM solar_events WHERE COALESCE(peak_time, start_time) IS NOT NULL");
    $latestResult = $stmt->fetch(PDO::FETCH_ASSOC);
    $latestDate = $latestResult['latest_date'] ?? null;
    
    $newEvents = $totalAfter - $totalBefore;
    
    echo "Final state:\n";
    echo "  Total events: $totalAfter (" . ($newEvents >= 0 ? "+" : "") . "$newEvents)\n";
    echo "  Latest entry: " . ($latestDate ?? 'None') . "\n";
    
    if ($lastDate && $latestDate) {
        $stmt = $db->prepare("SELECT COUNT(*) as count FROM solar_events WHERE COALESCE(peak_time, start_time) > ?");
        $stmt->execute([$lastDate]);
        $newSinceLast = $stmt->fetch(PDO::FETCH_ASSOC)['count'];
        echo "  New events since last entry: $newSinceLast\n";
    }
    
    echo "\n";
    echo "========================================\n";
    echo "Update Complete!\n";
    echo "========================================\n";
    
} catch (Exception $e) {
    echo "\n";
    echo "ERROR: " . $e->getMessage() . "\n";
    echo "File: " . $e->getFile() . "\n";
    echo "Line: " . $e->getLine() . "\n";
    echo "\nStack trace:\n" . $e->getTraceAsString() . "\n";
    exit(1);
}

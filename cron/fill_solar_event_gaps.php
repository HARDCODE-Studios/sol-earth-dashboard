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
 * Fill Gaps in Solar Event Data
 * Detects missing days in the database and fetches data for those dates
 * This ensures complete historical coverage even if cron jobs miss some runs
 */

require_once __DIR__ . '/../includes/functions.php';

try {
    $db = getDB();
    
    if (!$db) {
        logMessage("ERROR: Failed to get database connection", 'ERROR');
        exit(1);
    }
    
    logMessage("Starting gap detection and filling for solar events");
    
    // Get the earliest and latest dates in the database
    $stmt = $db->query("
        SELECT 
            MIN(DATE(COALESCE(peak_time, start_time))) as earliest_date,
            MAX(DATE(COALESCE(peak_time, start_time))) as latest_date
        FROM solar_events 
        WHERE COALESCE(peak_time, start_time) IS NOT NULL
    ");
    $result = $stmt->fetch(PDO::FETCH_ASSOC);
    $earliestDate = $result['earliest_date'] ?? null;
    $latestDate = $result['latest_date'] ?? null;
    
    if (!$earliestDate || !$latestDate) {
        logMessage("No events found in database - skipping gap detection");
        exit(0);
    }
    
    // Check for gaps from 90 days ago to today
    // We check from 90 days ago to ensure we catch any missed days
    $checkStartDate = new DateTime('now', new DateTimeZone('UTC'));
    $checkStartDate->modify('-90 days');
    
    $checkEndDate = new DateTime('now', new DateTimeZone('UTC'));
    
    // Also check if there's a gap between latest date and today
    if ($latestDate) {
        $latestDateTime = new DateTime($latestDate, new DateTimeZone('UTC'));
        $daysSinceLatest = $checkEndDate->diff($latestDateTime)->days;
        
        // If latest date is more than 1 day old, we need to fill up to today
        if ($daysSinceLatest > 1) {
            logMessage("Latest event date is $daysSinceLatest days old - will fill up to today");
        }
    }
    
    // Find days with no events
    $missingDays = [];
    $currentDate = clone $checkStartDate;
    
    while ($currentDate <= $checkEndDate) {
        $dateStr = $currentDate->format('Y-m-d');
        
        // Check if there are any events on this date
        $stmt = $db->prepare("
            SELECT COUNT(*) as count 
            FROM solar_events 
            WHERE DATE(COALESCE(peak_time, start_time)) = ?
        ");
        $stmt->execute([$dateStr]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        $eventCount = (int)$result['count'];
        
        if ($eventCount === 0) {
            $missingDays[] = $dateStr;
        }
        
        $currentDate->modify('+1 day');
    }
    
    if (empty($missingDays)) {
        logMessage("No gaps detected in the last 90 days");
        exit(0);
    }
    
    logMessage("Found " . count($missingDays) . " days with missing data: " . implode(', ', array_slice($missingDays, 0, 10)) . (count($missingDays) > 10 ? '...' : ''));
    
    // Group consecutive missing days into ranges for efficient fetching
    $dateRanges = [];
    $rangeStart = null;
    $rangeEnd = null;
    
    foreach ($missingDays as $dateStr) {
        $date = new DateTime($dateStr, new DateTimeZone('UTC'));
        
        if ($rangeStart === null) {
            // Start a new range
            $rangeStart = $date;
            $rangeEnd = $date;
        } elseif ($date->diff($rangeEnd)->days === 1) {
            // Consecutive day - extend the range
            $rangeEnd = $date;
        } else {
            // Gap in missing days - save current range and start new one
            $dateRanges[] = [
                'start' => $rangeStart->format('Y-m-d'),
                'end' => $rangeEnd->format('Y-m-d')
            ];
            $rangeStart = $date;
            $rangeEnd = $date;
        }
    }
    
    // Add the last range
    if ($rangeStart !== null) {
        $dateRanges[] = [
            'start' => $rangeStart->format('Y-m-d'),
            'end' => $rangeEnd->format('Y-m-d')
        ];
    }
    
    logMessage("Grouped into " . count($dateRanges) . " date range(s) to fill");
    
    // Limit the number of date ranges processed per run to avoid timeouts
    // Process up to 5 ranges per run (can be increased if needed)
    $maxRangesPerRun = 5;
    $rangesToProcess = array_slice($dateRanges, 0, $maxRangesPerRun);
    
    if (count($dateRanges) > $maxRangesPerRun) {
        logMessage("Processing first $maxRangesPerRun of " . count($dateRanges) . " date ranges (will continue in next run)");
    }
    
    // Fetch data for each missing date range
    $totalInserted = 0;
    $scripts = [
        __DIR__ . '/fetch_nasa_donki.php',
        __DIR__ . '/fetch_helioviewer_events.php',
        __DIR__ . '/fetch_historical_flares.php',
        __DIR__ . '/fetch_solar_flares.php',
        __DIR__ . '/fetch_comprehensive_flares.php'
    ];
    
    foreach ($rangesToProcess as $range) {
        $startDate = $range['start'];
        $endDate = $range['end'];
        
        logMessage("Filling gap from $startDate to $endDate");
        
        // Get event count before
        $stmt = $db->prepare("
            SELECT COUNT(*) as count 
            FROM solar_events 
            WHERE DATE(COALESCE(peak_time, start_time)) >= ? 
            AND DATE(COALESCE(peak_time, start_time)) <= ?
        ");
        $stmt->execute([$startDate, $endDate]);
        $beforeCount = (int)$stmt->fetch(PDO::FETCH_ASSOC)['count'];
        
        // Run each fetch script for this date range
        foreach ($scripts as $script) {
            if (!file_exists($script)) {
                continue;
            }
            
            $scriptName = basename($script);
            $dateArgs = sprintf('startDate=%s endDate=%s', escapeshellarg($startDate), escapeshellarg($endDate));
            $command = 'php ' . escapeshellarg($script) . ' ' . $dateArgs . ' 2>&1';
            
            logMessage("Running $scriptName for $startDate to $endDate");
            $output = [];
            $returnVar = 0;
            $startTime = microtime(true);
            exec($command, $output, $returnVar);
            $duration = round(microtime(true) - $startTime, 2);
            
            if ($returnVar !== 0) {
                logMessage("Warning: $scriptName exited with code $returnVar (duration: {$duration}s)", 'WARNING');
            } else {
                logMessage("$scriptName completed successfully (duration: {$duration}s)");
            }
        }
        
        // Get event count after
        $stmt->execute([$startDate, $endDate]);
        $afterCount = (int)$stmt->fetch(PDO::FETCH_ASSOC)['count'];
        $inserted = $afterCount - $beforeCount;
        $totalInserted += $inserted;
        
        logMessage("Added $inserted events for date range $startDate to $endDate");
    }
    
    $rangesProcessed = count($rangesToProcess);
    $rangesRemaining = count($dateRanges) - $rangesProcessed;
    
    if ($rangesRemaining > 0) {
        logMessage("Gap filling complete: $totalInserted total events added across $rangesProcessed date range(s). $rangesRemaining range(s) remaining (will be processed in next run)");
    } else {
        logMessage("Gap filling complete: $totalInserted total events added across $rangesProcessed date range(s)");
    }
    
} catch (Exception $e) {
    logMessage("Error in gap filling: " . $e->getMessage(), 'ERROR');
    exit(1);
}

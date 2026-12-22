<?php
/**
 * Fetch Space Weather Data from NOAA SWPC
 * Runs every 5 minutes via cron
 */

require_once __DIR__ . '/../includes/functions.php';

$config = getConfig();
$db = getDB();

/**
 * Ensure newly added columns exist.
 */
function ensureSpaceWeatherColumns(PDO $db): void
{
    $columns = [
        'proton_flux_50mev' => "ALTER TABLE space_weather_conditions ADD COLUMN proton_flux_50mev DECIMAL(12,4) AFTER proton_flux_10mev",
        'proton_flux_500mev' => "ALTER TABLE space_weather_conditions ADD COLUMN proton_flux_500mev DECIMAL(12,4) AFTER proton_flux_100mev",
        'solar_r_scale' => "ALTER TABLE space_weather_conditions ADD COLUMN solar_r_scale VARCHAR(5) AFTER geomagnetic_storm",
        'solar_s_scale' => "ALTER TABLE space_weather_conditions ADD COLUMN solar_s_scale VARCHAR(5) AFTER solar_r_scale",
        'solar_g_scale' => "ALTER TABLE space_weather_conditions ADD COLUMN solar_g_scale VARCHAR(5) AFTER solar_s_scale",
        'gle_flag' => "ALTER TABLE space_weather_conditions ADD COLUMN gle_flag TINYINT(1) DEFAULT 0 AFTER solar_g_scale",
    ];

    foreach ($columns as $name => $sql) {
        $quoted = $db->quote($name);
        $stmt = $db->query("SHOW COLUMNS FROM space_weather_conditions LIKE {$quoted}");
        if ($stmt->rowCount() === 0) {
            $db->exec($sql);
        }
    }
}

logMessage("Starting space weather data fetch");

try {
    ensureSpaceWeatherColumns($db);

    $timestamp = getCurrentUTC();
    $inserted = 0;
    $updated = 0;

    /**
     * Helper closure to insert or update space weather rows.
     *
     * @param string $time MySQL datetime (UTC)
     * @param array $fields Column => value map
     */
    $saveEntry = function(string $time, array $fields) use ($db, &$inserted, &$updated) {
        if (empty($fields)) {
            return;
        }

        // Filter out nulls to avoid overwriting with NULL (unless explicitly provided)
        $fields = array_filter(
            $fields,
            static function($value) {
                return $value !== null && $value !== '';
            }
        );

        if (empty($fields)) {
            return;
        }

        $stmt = $db->prepare("SELECT id FROM space_weather_conditions WHERE timestamp = ?");
        $stmt->execute([$time]);
        $existing = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($existing) {
            $setClauses = [];
            $values = [];
            foreach ($fields as $column => $value) {
                $setClauses[] = "{$column} = ?";
                $values[] = $value;
            }

            if (!empty($setClauses)) {
                $values[] = $time;
                $sql = "UPDATE space_weather_conditions SET " . implode(', ', $setClauses) . " WHERE timestamp = ?";
                $updateStmt = $db->prepare($sql);
                $updateStmt->execute($values);
                $updated++;
            }
        } else {
            $columns = array_merge(['timestamp'], array_keys($fields));
            $placeholders = array_fill(0, count($columns), '?');
            $values = array_merge([$time], array_values($fields));
            $sql = sprintf(
                "INSERT INTO space_weather_conditions (%s) VALUES (%s)",
                implode(', ', $columns),
                implode(', ', $placeholders)
            );
            $insertStmt = $db->prepare($sql);
            $insertStmt->execute($values);
            $inserted++;
        }
    };

    // Helper to normalize NOAA array responses (skip header row)
    $normalizeNoaaArray = static function(?array $data, int $maxEntries = 48) {
        if (!$data || !is_array($data)) {
            return [];
        }

        $rows = [];
        foreach ($data as $row) {
            if (!is_array($row) || empty($row)) {
                continue;
            }

            // Skip header rows that usually contain strings like "time_tag"
            if (!empty($row[0]) && !preg_match('/\d{4}-\d{2}-\d{2}/', (string)$row[0])) {
                continue;
            }
            $rows[] = $row;
        }

        if ($maxEntries > 0 && count($rows) > $maxEntries) {
            $rows = array_slice($rows, -$maxEntries);
        }

        return $rows;
    };

    $nowUtc = new DateTimeImmutable('now', new DateTimeZone('UTC'));
    $maxAgeHours = 72; // keep last 3 days of snapshots per cron run

    $isRecentTimestamp = static function(string $time) use ($nowUtc, $maxAgeHours) {
        try {
            $date = new DateTimeImmutable($time, new DateTimeZone('UTC'));
        } catch (Exception $e) {
            return false;
        }

        $diffHours = ($nowUtc->getTimestamp() - $date->getTimestamp()) / 3600;
        return $diffHours >= 0 && $diffHours <= $maxAgeHours;
    };

    $determineGScale = static function (?float $kp) {
        if ($kp === null) {
            return null;
        }
        if ($kp >= 9.0) {
            return 'G5';
        }
        if ($kp >= 8.0) {
            return 'G4';
        }
        if ($kp >= 7.0) {
            return 'G3';
        }
        if ($kp >= 6.0) {
            return 'G2';
        }
        if ($kp >= 5.0) {
            return 'G1';
        }
        return 'G0';
    };

    $determineSScale = static function (?float $pfu) {
        if ($pfu === null) {
            return null;
        }
        if ($pfu >= 100000) {
            return 'S5';
        }
        if ($pfu >= 10000) {
            return 'S4';
        }
        if ($pfu >= 1000) {
            return 'S3';
        }
        if ($pfu >= 100) {
            return 'S2';
        }
        if ($pfu >= 10) {
            return 'S1';
        }
        return 'S0';
    };

    // Fetch Kp Index
    $kp_url = 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json';
    logMessage("Fetching Kp index from: $kp_url");

    $kp_response = httpRequest($kp_url);
    if ($kp_response) {
        $kp_data = parseJSON($kp_response);
        foreach ($normalizeNoaaArray($kp_data, 96) as $row) {
            if (!isset($row[0], $row[1])) {
                continue;
            }

            $kp_time = toMySQLDateTime($row[0]);
            if (!$kp_time || !$isRecentTimestamp($kp_time)) {
                continue;
            }

            $kp_value = is_numeric($row[1]) ? (float)$row[1] : null;
            $kp_3h = isset($row[2]) && is_numeric($row[2]) ? (float)$row[2] : null;

            // Validate and clamp Kp values to valid range (0-99.99 for DECIMAL(4,2))
            // Kp index is typically 0-9, but allow up to column max to handle edge cases
            if ($kp_value !== null) {
                if ($kp_value < 0 || $kp_value > 99.99) {
                    logMessage(sprintf("Kp index value out of range: %f (clamping to 0-99.99)", $kp_value), 'WARNING');
                    $kp_value = max(0, min(99.99, $kp_value));
                }
            }
            if ($kp_3h !== null) {
                if ($kp_3h < 0 || $kp_3h > 99.99) {
                    logMessage(sprintf("Kp index 3h value out of range: %f (clamping to 0-99.99)", $kp_3h), 'WARNING');
                    $kp_3h = max(0, min(99.99, $kp_3h));
                }
            }

            $geomagneticStorm = ($kp_value !== null && $kp_value >= 5.0) ? 1 : null;
            $gScale = $kp_value !== null ? $determineGScale($kp_value) : null;

            $saveEntry($kp_time, [
                'kp_index' => $kp_value,
                'kp_index_3h' => $kp_3h,
                'geomagnetic_storm' => $geomagneticStorm,
                'solar_g_scale' => $gScale
            ]);
        }
    }

    // Fetch Solar Wind Speed (from ACE/DSCOVR satellites)
    $wind_url = 'https://services.swpc.noaa.gov/products/solar-wind/plasma-1-day.json';
    logMessage("Fetching solar wind speed from: $wind_url");

    $wind_response = httpRequest($wind_url);
    if ($wind_response) {
        $wind_data = parseJSON($wind_response);
        foreach ($normalizeNoaaArray($wind_data, 144) as $row) {
            // Format: ['time_tag', 'density', 'speed', 'temperature']
            if (!isset($row[0])) {
                continue;
            }

            $wind_time = toMySQLDateTime($row[0]);
            if (!$wind_time || !$isRecentTimestamp($wind_time)) {
                continue;
            }

            $density = isset($row[1]) && is_numeric($row[1]) ? (float)$row[1] : null;
            $speed = isset($row[2]) && is_numeric($row[2]) ? (float)$row[2] : null;

            $saveEntry($wind_time, [
                'solar_wind_speed' => $speed,
                'solar_wind_density' => $density
            ]);
        }
    }

    // Fetch Geomagnetic Data (ACE/DSCOVR magnetic field)
    $geo_url = 'https://services.swpc.noaa.gov/products/solar-wind/mag-1-day.json';
    logMessage("Fetching geomagnetic data from: $geo_url");

    $geo_response = httpRequest($geo_url);
    if ($geo_response) {
        $geo_data = parseJSON($geo_response);
        foreach ($normalizeNoaaArray($geo_data, 144) as $row) {
            // Format: ['time_tag', 'bx_gsm', 'by_gsm', 'bz_gsm', 'bt']
            if (!isset($row[0])) {
                continue;
            }

            $geo_time = toMySQLDateTime($row[0]);
            if (!$geo_time || !$isRecentTimestamp($geo_time)) {
                continue;
            }

            $bz = isset($row[3]) && is_numeric($row[3]) ? (float)$row[3] : null;
            $bt = isset($row[4]) && is_numeric($row[4]) ? (float)$row[4] : null;

            $saveEntry($geo_time, [
                'bz_component' => $bz,
                'bt' => $bt
            ]);
        }
    }

    // Attempt to capture ultra-high-energy proton flux (>500 MeV) for GLE detection
    $proton_high_url = 'https://services.swpc.noaa.gov/json/goes/primary/proton-flux-1-day.json';
    logMessage("Fetching high-energy proton flux from: $proton_high_url");

    $proton_high_response = httpRequest($proton_high_url);
    if ($proton_high_response) {
        $proton_high_data = parseJSON($proton_high_response);

        if (is_array($proton_high_data)) {
            $grouped = [];

            foreach ($proton_high_data as $entry) {
                if (is_array($entry)) {
                    if (isset($entry['time_tag'], $entry['energy'], $entry['flux'])) {
                        $timeTag = $entry['time_tag'];
                        $energy = is_numeric($entry['energy']) ? (float)$entry['energy'] : null;
                        $flux = is_numeric($entry['flux']) ? (float)$entry['flux'] : null;
                    } elseif (isset($entry[0], $entry[1], $entry[2])) {
                        $timeTag = $entry[0];
                        $energy = is_numeric($entry[1]) ? (float)$entry[1] : null;
                        $flux = is_numeric($entry[2]) ? (float)$entry[2] : null;
                    } else {
                        continue;
                    }

                    if ($timeTag && $energy !== null && $flux !== null && $energy >= 500) {
                        $timeKey = toMySQLDateTime($timeTag);
                        if (!$timeKey || !$isRecentTimestamp($timeKey)) {
                            continue;
                        }
                        if (!isset($grouped[$timeKey]) || $flux > $grouped[$timeKey]) {
                            $grouped[$timeKey] = $flux;
                        }
                    }
                }
            }

            foreach ($grouped as $timeKey => $flux500) {
                $saveEntry($timeKey, [
                    'proton_flux_500mev' => $flux500,
                    'gle_flag' => $flux500 >= 1 ? 1 : 0
                ]);
            }
        }
    }

    // Fetch Proton Flux (GOES integral protons)
    $proton_url = 'https://services.swpc.noaa.gov/json/goes/primary/integral-protons-1-day.json';
    logMessage("Fetching proton flux from: $proton_url");

    $proton_response = httpRequest($proton_url);
    if ($proton_response) {
        $proton_data = parseJSON($proton_response);

        if ($proton_data && is_array($proton_data)) {
            $preferredSatellites = [18, 16, 17, 15, 14]; // Prioritise GOES-R era spacecraft first
            $satellitePriority = array_flip($preferredSatellites);
            $groupedFlux = [];

            foreach ($proton_data as $entry) {
                if (!is_array($entry)) {
                    continue;
                }

                $timeTag = $entry['time_tag'] ?? null;
                $energyLabel = isset($entry['energy']) ? strtoupper(trim((string)$entry['energy'])) : null;
                $fluxValue = isset($entry['flux']) && is_numeric($entry['flux']) ? (float)$entry['flux'] : null;
                $satellite = isset($entry['satellite']) && is_numeric($entry['satellite']) ? (int)$entry['satellite'] : null;

                if (!$timeTag || !$energyLabel || $fluxValue === null) {
                    continue;
                }

                $time = toMySQLDateTime($timeTag);
                if (!$time || !$isRecentTimestamp($time)) {
                    continue;
                }

                $priority = $satellite !== null && isset($satellitePriority[$satellite])
                    ? $satellitePriority[$satellite]
                    : 99;

                if (!isset($groupedFlux[$time])) {
                    $groupedFlux[$time] = [
                        '10mev' => ['value' => null, 'priority' => 100],
                        '50mev' => ['value' => null, 'priority' => 100],
                        '100mev' => ['value' => null, 'priority' => 100],
                    ];
                }

                if (preg_match('/>=\\s*100/', $energyLabel)) {
                    if ($priority < $groupedFlux[$time]['100mev']['priority']) {
                        $groupedFlux[$time]['100mev'] = [
                            'value' => $fluxValue,
                            'priority' => $priority,
                        ];
                    }
                } elseif (preg_match('/>=\\s*50/', $energyLabel)) {
                    if ($priority < $groupedFlux[$time]['50mev']['priority']) {
                        $groupedFlux[$time]['50mev'] = [
                            'value' => $fluxValue,
                            'priority' => $priority,
                        ];
                    }
                } elseif (preg_match('/>=\\s*10/', $energyLabel)) {
                    if ($priority < $groupedFlux[$time]['10mev']['priority']) {
                        $groupedFlux[$time]['10mev'] = [
                            'value' => $fluxValue,
                            'priority' => $priority,
                        ];
                    }
                }
            }

            foreach ($groupedFlux as $time => $channels) {
                $fields = [];

                if ($channels['10mev']['value'] !== null) {
                    $fields['proton_flux_10mev'] = $channels['10mev']['value'];
                    $fields['solar_s_scale'] = $determineSScale($channels['10mev']['value']);
                }

                if ($channels['50mev']['value'] !== null) {
                    $fields['proton_flux_50mev'] = $channels['50mev']['value'];
                }

                if ($channels['100mev']['value'] !== null) {
                    $fields['proton_flux_100mev'] = $channels['100mev']['value'];
                }

                if (!empty($fields)) {
                    $saveEntry($time, $fields);
                }
            }
        }
    }

    // Scrape current conditions from SWPC impacts page
    $current_url = $config['noaa_swpc_current'];
    logMessage("Fetching current conditions from: $current_url");

    $html = httpRequest($current_url);
    if ($html) {
        $dom = new DOMDocument();
        @$dom->loadHTML($html);
        $xpath = new DOMXPath($dom);

        // Try to capture textual summary if present
        $summaryNode = $xpath->query("//div[contains(@class, 'panel')]//p")->item(0);
        $summaryText = $summaryNode ? trim($summaryNode->textContent) : null;

        $current_time = getCurrentUTC();
        $rawPayload = [
            'html_snippet' => substr($html, 0, 5000),
        ];
        if ($summaryText) {
            $rawPayload['summary'] = $summaryText;
        }
        $raw_data = json_encode($rawPayload);

        $stmt = $db->prepare("SELECT id FROM space_weather_conditions WHERE timestamp >= DATE_SUB(?, INTERVAL 20 MINUTE) ORDER BY timestamp DESC LIMIT 1");
        $stmt->execute([$current_time]);
        $recent = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($recent) {
            $updateStmt = $db->prepare("UPDATE space_weather_conditions SET raw_data = ? WHERE id = ?");
            $updateStmt->execute([$raw_data, $recent['id']]);
        }
    }

    logMessage("Space weather fetch complete: $inserted inserted, $updated updated");

} catch (Exception $e) {
    logMessage("Error fetching space weather: " . $e->getMessage(), 'ERROR');
    exit(1);
}


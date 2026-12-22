<?php
/**
 * Summary Builder
 *
 * Generates headline-style summaries for solar, geomagnetic, radiation, and seismic activity.
 */

class SummaryBuilder
{
    private const MODE_WINDOWS = [
        'daily' => 24,
        '72h' => 72,
        'weekly' => 168,
    ];

    private PDO $db;

    public function __construct(PDO $db)
    {
        $this->db = $db;
        $this->ensureSchema();
    }

    public function build(string $mode = 'daily'): array
    {
        $mode = strtolower($mode);
        if (!array_key_exists($mode, self::MODE_WINDOWS)) {
            $mode = 'daily';
        }

        $hours = self::MODE_WINDOWS[$mode];
        $windowLabel = $this->formatWindowLabel($hours);

        $end = new DateTimeImmutable('now', new DateTimeZone('UTC'));
        $start = $end->sub(new DateInterval('PT' . $hours . 'H'));

        $timeframe = [
            'start' => $start->format('Y-m-d H:i:s'),
            'end' => $end->format('Y-m-d H:i:s'),
            'hours' => $hours,
            'label' => $windowLabel,
            'mode' => $mode,
        ];

        $flares = $this->fetchFlares($timeframe);
        $cmes = $this->fetchCmes($timeframe);
        $spaceWeather = $this->fetchSpaceWeatherStats($timeframe);
        $forecast = $this->fetchGeomagneticForecast();
        $radiation = $this->analyseRadiationStorm($spaceWeather);
        $earthquakes = $this->fetchEarthquakeStats($timeframe);

        $sentences = [];
        $sentences[] = $this->composeFlareSentence($flares, $windowLabel);
        $sentences[] = $this->composeCmeSentence($cmes);
        $sentences[] = $this->composeGeomagneticSentence($spaceWeather, $forecast);
        $sentences[] = $this->composeRadiationSentence($radiation);
        $sentences[] = $this->composeEarthquakeSentence($earthquakes, $windowLabel);

        $sentences = array_values(array_filter($sentences));

        $summary = !empty($sentences) ? implode(' ', $sentences) : 'No significant solar or seismic activity detected in the selected window.';

        return [
            'summary' => $summary,
            'sentences' => $sentences,
            'timeframe' => $timeframe,
            'flares' => $flares,
            'cmes' => $cmes,
            'space_weather' => $spaceWeather,
            'forecast' => $forecast,
            'radiation' => $radiation,
            'earthquakes' => $earthquakes,
            'generated_at' => (new DateTimeImmutable('now', new DateTimeZone('UTC')))->format('Y-m-d H:i:s'),
        ];
    }

    private function formatWindowLabel(int $hours): string
    {
        if ($hours === 24) {
            return '24 hours';
        }
        if ($hours === 72) {
            return '72 hours';
        }
        if ($hours % 24 === 0) {
            $days = $hours / 24;
            return $days . ' day' . ($days > 1 ? 's' : '');
        }
        return $hours . ' hours';
    }

    private function fetchFlares(array $timeframe): array
    {
        $sql = "
            SELECT intensity, peak_time, start_time, location, source
            FROM solar_events
            WHERE event_type = 'solar_flare'
              AND peak_time BETWEEN :start AND :end
              AND intensity IS NOT NULL
            ORDER BY peak_time DESC
        ";
        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            'start' => $timeframe['start'],
            'end' => $timeframe['end'],
        ]);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

        foreach ($rows as &$row) {
            $parsed = $this->parseFlareIntensity($row['intensity']);
            $row['parsed_intensity'] = $parsed;
        }
        unset($row);

        usort($rows, function ($a, $b) {
            $rankA = $a['parsed_intensity']['rank'] ?? 0;
            $rankB = $b['parsed_intensity']['rank'] ?? 0;
            if ($rankA === $rankB) {
                return strcmp($b['peak_time'] ?? '', $a['peak_time'] ?? '');
            }
            return $rankB <=> $rankA;
        });

        return $rows;
    }

    private function fetchCmes(array $timeframe): array
    {
        $sql = "
            SELECT start_time, peak_time, intensity, location,
                   cme_speed_kms, cme_width_deg, cme_is_earth_directed,
                   earth_impact_probability, source
            FROM solar_events
            WHERE event_type = 'cme'
              AND (
                    (start_time BETWEEN ? AND ?)
                 OR (peak_time BETWEEN ? AND ?)
              )
            ORDER BY COALESCE(peak_time, start_time) DESC
        ";
        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            $timeframe['start'],
            $timeframe['end'],
            $timeframe['start'],
            $timeframe['end'],
        ]);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    private function fetchSpaceWeatherStats(array $timeframe): array
    {
        $sql = "
            SELECT
                MAX(kp_index) AS max_kp,
                MAX(solar_wind_speed) AS max_wind,
                MIN(bz_component) AS min_bz,
                MAX(proton_flux_10mev) AS max_pf10,
                MAX(proton_flux_50mev) AS max_pf50,
                MAX(proton_flux_100mev) AS max_pf100,
                MAX(proton_flux_500mev) AS max_pf500,
                MAX(gle_flag) AS gle_detected,
                MAX(solar_s_scale) AS max_s_scale,
                MAX(solar_g_scale) AS max_g_scale
            FROM space_weather_conditions
            WHERE timestamp BETWEEN :start AND :end
        ";
        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            'start' => $timeframe['start'],
            'end' => $timeframe['end'],
        ]);
        $stats = $stmt->fetch(PDO::FETCH_ASSOC) ?: [];

        $latestStmt = $this->db->prepare("
            SELECT *
            FROM space_weather_conditions
            WHERE timestamp BETWEEN :start AND :end
            ORDER BY timestamp DESC
            LIMIT 1
        ");
        $latestStmt->execute([
            'start' => $timeframe['start'],
            'end' => $timeframe['end'],
        ]);
        $stats['latest'] = $latestStmt->fetch(PDO::FETCH_ASSOC) ?: null;

        return $stats;
    }

    private function fetchGeomagneticForecast(): ?array
    {
        $sql = "
            SELECT *
            FROM space_weather_forecasts
            ORDER BY issue_time DESC
            LIMIT 1
        ";
        $stmt = $this->db->query($sql);
        $row = $stmt ? $stmt->fetch(PDO::FETCH_ASSOC) : false;
        return $row ?: null;
    }

    private function analyseRadiationStorm(array $spaceWeather): array
    {
        $result = [
            'max_scale' => $spaceWeather['max_s_scale'] ?? null,
            'max_pf10' => $spaceWeather['max_pf10'] ?? null,
            'max_pf50' => $spaceWeather['max_pf50'] ?? null,
            'max_pf100' => $spaceWeather['max_pf100'] ?? null,
            'max_pf500' => $spaceWeather['max_pf500'] ?? null,
            'gle_detected' => !empty($spaceWeather['gle_detected']),
        ];

        return $result;
    }

    private function fetchEarthquakeStats(array $timeframe): array
    {
        $stats = [
            'count_m45' => 0,
            'count_m55' => 0,
            'count_m65' => 0,
            'strongest' => null,
            'japan_m55' => 0,
            'japan_recent_strong' => null,
        ];

        $stmt = $this->db->prepare("
            SELECT *
            FROM earthquakes
            WHERE event_time BETWEEN :start AND :end
              AND magnitude IS NOT NULL
            ORDER BY magnitude DESC
        ");
        $stmt->execute([
            ':start' => $timeframe['start'],
            ':end' => $timeframe['end'],
        ]);
        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

        foreach ($rows as $row) {
            $mag = (float)$row['magnitude'];
            if ($mag >= 4.5) {
                $stats['count_m45']++;
            }
            if ($mag >= 5.5) {
                $stats['count_m55']++;
            }
            if ($mag >= 6.5) {
                $stats['count_m65']++;
            }
            if ($stats['strongest'] === null || $mag > (float)$stats['strongest']['magnitude']) {
                $stats['strongest'] = $row;
            }

            if ($this->isWithinJapanRegion($row)) {
                if ($mag >= 5.5) {
                    $stats['japan_m55']++;
                    if ($stats['japan_recent_strong'] === null || $mag > (float)$stats['japan_recent_strong']['magnitude']) {
                        $stats['japan_recent_strong'] = $row;
                    }
                }
            }
        }

        return $stats;
    }

    private function isWithinJapanRegion(array $earthquake): bool
    {
        $lat = isset($earthquake['latitude']) ? (float)$earthquake['latitude'] : null;
        $lon = isset($earthquake['longitude']) ? (float)$earthquake['longitude'] : null;
        if ($lat === null || $lon === null) {
            return false;
        }
        return $lat >= 20 && $lat <= 50 && $lon >= 122 && $lon <= 150;
    }

    private function composeFlareSentence(array $flares, string $windowLabel): ?string
    {
        if (empty($flares)) {
            return "Solar flaring stayed below M-class thresholds over the last {$windowLabel}.";
        }

        $top = array_slice($flares, 0, 3);
        $intensities = array_map(static function ($flare) {
            return $flare['intensity'];
        }, $top);

        $intensityList = $this->formatList($intensities);

        $firstFlare = $top[0];
        $location = $firstFlare['location'] ?? null;
        $locationSnippet = $location ? " from {$location}" : '';

        return "Solar activity over the last {$windowLabel} produced {$intensityList} flares{$locationSnippet}.";
    }

    private function composeCmeSentence(array $cmes): ?string
    {
        if (empty($cmes)) {
            return null;
        }

        $earthDirected = array_filter($cmes, static function ($cme) {
            return !empty($cme['cme_is_earth_directed']);
        });
        $fastCmes = array_filter($cmes, static function ($cme) {
            return isset($cme['cme_speed_kms']) && (float)$cme['cme_speed_kms'] >= 1500;
        });

        $sentences = [];
        $count = count($cmes);
        $sentences[] = "{$count} CME" . ($count > 1 ? 's' : '') . " were logged.";

        if (!empty($earthDirected)) {
            $countEd = count($earthDirected);
            $sentences[] = "{$countEd} appear Earth-directed based on SWPC analysis.";
        }

        if (!empty($fastCmes)) {
            $maxSpeed = max(array_map(static function ($cme) {
                return (float)$cme['cme_speed_kms'];
            }, $fastCmes));
            $sentences[] = "Fastest ejecta measured near " . number_format($maxSpeed, 0) . " km/s.";
        }

        return implode(' ', $sentences);
    }

    private function composeGeomagneticSentence(array $spaceWeather, ?array $forecast): ?string
    {
        $parts = [];
        if (!empty($spaceWeather['max_kp'])) {
            $maxKp = (float)$spaceWeather['max_kp'];
            $parts[] = "Kp peaked at " . number_format($maxKp, 1);
        }
        if (!empty($spaceWeather['min_bz'])) {
            $parts[] = "Bz bottomed at " . number_format((float)$spaceWeather['min_bz'], 1) . " nT";
        }
        if (!empty($spaceWeather['max_wind'])) {
            $parts[] = "solar wind speeds reached " . number_format((float)$spaceWeather['max_wind'], 0) . " km/s";
        }

        if ($forecast) {
            $maxG = $forecast['expected_max_g'] ?? null;
            if ($maxG) {
                $period = $this->formatForecastPeriod($forecast['valid_from'] ?? null, $forecast['valid_to'] ?? null);
                $parts[] = "SWPC outlook calls for {$maxG}" . ($period ? " {$period}" : '');
            }
        }

        return !empty($parts) ? implode(', ', $parts) . '.' : null;
    }

    private function composeRadiationSentence(array $radiation): ?string
    {
        if (empty($radiation['max_scale']) && empty($radiation['gle_detected'])) {
            return null;
        }

        $parts = [];
        if (!empty($radiation['max_scale']) && $radiation['max_scale'] !== 'S0') {
            $parts[] = "Radiation storm levels hit {$radiation['max_scale']}";
        }
        if (!empty($radiation['gle_detected'])) {
            $parts[] = "GOES registered a >500 MeV enhancement (GLE)";
        }

        return !empty($parts) ? implode(' and ', $parts) . '.' : null;
    }

    private function composeEarthquakeSentence(array $earthquakes, string $windowLabel): ?string
    {
        if (empty($earthquakes['count_m45'])) {
            return "No magnitude 4.5 or greater earthquakes recorded in the last {$windowLabel}.";
        }

        $parts = [];
        $parts[] = "{$earthquakes['count_m55']} earthquakes reached magnitude 5.5 or greater";

        if (!empty($earthquakes['strongest'])) {
            $strongest = $earthquakes['strongest'];
            $parts[] = "strongest was magnitude " . number_format((float)$strongest['magnitude'], 1) . " near " . ($strongest['place'] ?? 'unknown location');
        }

        if (!empty($earthquakes['japan_m55'])) {
            $jp = $earthquakes['japan_m55'];
            $jpPart = "{$jp} earthquakes of magnitude 5.5 or greater clustered near Japan";
            if (!empty($earthquakes['japan_recent_strong'])) {
                $jpMag = number_format((float)$earthquakes['japan_recent_strong']['magnitude'], 1);
                $jpPlace = $earthquakes['japan_recent_strong']['place'] ?? 'Japan region';
                $jpPart .= ", strongest magnitude {$jpMag} ({$jpPlace})";
            }
            $parts[] = $jpPart;
        }

        return implode('; ', $parts) . '.';
    }

    private function formatForecastPeriod(?string $start, ?string $end): ?string
    {
        if (!$start && !$end) {
            return null;
        }

        $format = static function (?string $dt) {
            if (!$dt) {
                return null;
            }
            try {
                $date = new DateTimeImmutable($dt, new DateTimeZone('UTC'));
                return $date->format('d M H\Hi \U\T\C');
            } catch (Exception $e) {
                return $dt;
            }
        };

        $startFmt = $format($start);
        $endFmt = $format($end);

        if ($startFmt && $endFmt) {
            return "between {$startFmt} and {$endFmt}";
        }
        if ($startFmt) {
            return "from {$startFmt}";
        }
        if ($endFmt) {
            return "through {$endFmt}";
        }
        return null;
    }

    private function formatList(array $items): string
    {
        $count = count($items);
        if ($count === 0) {
            return '';
        }
        if ($count === 1) {
            return $items[0];
        }
        if ($count === 2) {
            return $items[0] . ' and ' . $items[1];
        }
        $last = array_pop($items);
        return implode(', ', $items) . ', and ' . $last;
    }

    private function parseFlareIntensity(?string $intensity): ?array
    {
        if (!$intensity) {
            return null;
        }
        if (!preg_match('/^([A-Z])(\d+(?:\.\d+)?)/i', $intensity, $matches)) {
            return null;
        }
        $class = strtoupper($matches[1]);
        $value = (float)$matches[2];
        $classWeights = ['A' => 1, 'B' => 2, 'C' => 3, 'M' => 4, 'X' => 5];
        $rank = ($classWeights[$class] ?? 0) * 1000 + $value;
        return [
            'class' => $class,
            'value' => $value,
            'rank' => $rank,
        ];
    }

    private function ensureSchema(): void
    {
        $this->db->exec("
            CREATE TABLE IF NOT EXISTS space_weather_forecasts (
                id INT PRIMARY KEY AUTO_INCREMENT,
                product_type VARCHAR(100) NOT NULL,
                issue_time DATETIME NOT NULL,
                valid_from DATETIME,
                valid_to DATETIME,
                expected_max_g VARCHAR(5),
                expected_max_s VARCHAR(5),
                expected_max_r VARCHAR(5),
                probability_g1plus DECIMAL(5,2),
                probability_g4plus DECIMAL(5,2),
                summary TEXT,
                source VARCHAR(100),
                raw_data JSON,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                UNIQUE KEY idx_product_issue (product_type, issue_time)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        ");

        $definitions = [
            'solar_events' => [
                'cme_speed_kms' => "ALTER TABLE solar_events ADD COLUMN cme_speed_kms DECIMAL(10,2) AFTER location",
                'cme_width_deg' => "ALTER TABLE solar_events ADD COLUMN cme_width_deg DECIMAL(6,2) AFTER cme_speed_kms",
                'cme_is_earth_directed' => "ALTER TABLE solar_events ADD COLUMN cme_is_earth_directed TINYINT(1) AFTER cme_width_deg",
                'earth_impact_probability' => "ALTER TABLE solar_events ADD COLUMN earth_impact_probability DECIMAL(5,2) AFTER cme_is_earth_directed",
            ],
            'space_weather_conditions' => [
                'proton_flux_50mev' => "ALTER TABLE space_weather_conditions ADD COLUMN proton_flux_50mev DECIMAL(12,4) AFTER proton_flux_10mev",
                'proton_flux_500mev' => "ALTER TABLE space_weather_conditions ADD COLUMN proton_flux_500mev DECIMAL(12,4) AFTER proton_flux_100mev",
                'solar_r_scale' => "ALTER TABLE space_weather_conditions ADD COLUMN solar_r_scale VARCHAR(5) AFTER geomagnetic_storm",
                'solar_s_scale' => "ALTER TABLE space_weather_conditions ADD COLUMN solar_s_scale VARCHAR(5) AFTER solar_r_scale",
                'solar_g_scale' => "ALTER TABLE space_weather_conditions ADD COLUMN solar_g_scale VARCHAR(5) AFTER solar_s_scale",
                'gle_flag' => "ALTER TABLE space_weather_conditions ADD COLUMN gle_flag TINYINT(1) DEFAULT 0 AFTER solar_g_scale",
            ],
        ];

        foreach ($definitions as $table => $columns) {
            foreach ($columns as $name => $sql) {
                $quoted = $this->db->quote($name);
                $check = $this->db->query("SHOW COLUMNS FROM {$table} LIKE {$quoted}");
                if ($check === false || $check->rowCount() === 0) {
                    $this->db->exec($sql);
                }
            }
        }
    }
}



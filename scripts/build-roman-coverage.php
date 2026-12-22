<?php
// One MAST cone per MGCLS field, plus the local examples. Writes roman-sources.json as it goes.
if (PHP_SAPI !== 'cli') {
    exit(1);
}
$root = dirname(__DIR__);
$outFile = $root . '/data/radio-galaxy/roman-sources.json';
$catalogue = json_decode(file_get_contents($root . '/data/radio-galaxy/mgcls-catalogue.json'), true);
$manifest = json_decode(file_get_contents($root . '/data/radio-galaxy/manifest.json'), true);
$existing = is_file($outFile) ? json_decode(file_get_contents($outFile), true) : [];
$ids = [];
foreach (($existing['ids'] ?? []) as $id) {
    $ids[(string) $id] = true;
}
$done = array_fill_keys($existing['fields'] ?? [], true);

$groups = [];
foreach ($catalogue['sources'] as $row) {
    $groups[$row['field']][] = $row;
}
foreach ($manifest['sources'] as $row) {
    $groups['local:' . $row['id']][] = $row;
}

$fields = array_keys($groups);
sort($fields);
$n = count($fields);
$i = 0;
foreach ($fields as $field) {
    $i++;
    if (isset($done[$field])) {
        continue;
    }
    $rows = $groups[$field];
    [$ra, $dec] = roman_centroid($rows);
    fwrite(STDERR, sprintf("[%d/%d] %s  %.3f %.3f\n", $i, $n, $field, $ra, $dec));
    $products = roman_cone($ra, $dec);
    if ($products === null) {
        fwrite(STDERR, "  miss\n");
        continue;
    }
    $hits = 0;
    foreach ($rows as $row) {
        if (roman_sep($ra, $dec, $row['ra'], $row['dec']) > 30) {
            continue;
        }
        foreach ($products as $poly) {
            if (roman_contains($poly, $row['ra'], $row['dec'])) {
                $ids[(string) $row['id']] = true;
                $hits++;
                break;
            }
        }
    }
    $done[$field] = true;
    roman_write($outFile, $ids, $done);
    fwrite(STDERR, "  hits $hits\n");
}
$cones = [];
foreach (($existing['cones'] ?? []) as $cone) {
    $cones[(string) $cone] = true;
}
$allRows = $catalogue['sources'];
foreach ($manifest['sources'] as $row) {
    $allRows[] = $row;
}
$seeds = roman_seeds($groups);
fwrite(STDERR, 'seeds ' . count($seeds) . PHP_EOL);
foreach ($seeds as $seed) {
    $key = sprintf('%.3f,%.3f', $seed['ra'], $seed['dec']);
    if (isset($cones[$key])) {
        continue;
    }
    if (roman_sep($seed['cra'], $seed['cdec'], $seed['ra'], $seed['dec']) <= 20) {
        $cones[$key] = true;
        continue;
    }
    fwrite(STDERR, "cone $key\n");
    $products = roman_cone($seed['ra'], $seed['dec']);
    if ($products === null) {
        fwrite(STDERR, "  miss\n");
        continue;
    }
    $hits = 0;
    foreach ($allRows as $row) {
        if (roman_sep($seed['ra'], $seed['dec'], $row['ra'], $row['dec']) > 30) {
            continue;
        }
        foreach ($products as $poly) {
            if (roman_contains($poly, $row['ra'], $row['dec'])) {
                if (!isset($ids[(string) $row['id']])) {
                    $hits++;
                }
                $ids[(string) $row['id']] = true;
                break;
            }
        }
    }
    $cones[$key] = true;
    roman_write($outFile, $ids, $done);
    fwrite(STDERR, "  hits $hits\n");
}
fwrite(STDERR, 'done ' . count($ids) . PHP_EOL);

function roman_seeds($groups)
{
    $seeds = [];
    foreach ($groups as $rows) {
        [$cra, $cdec] = roman_centroid($rows);
        $left = array_values($rows);
        while ($left) {
            $seed = array_shift($left);
            $keep = [];
            foreach ($left as $row) {
                if (roman_sep($seed['ra'], $seed['dec'], $row['ra'], $row['dec']) > 22) {
                    $keep[] = $row;
                }
            }
            $left = $keep;
            $seeds[] = ['ra' => $seed['ra'], 'dec' => $seed['dec'], 'cra' => $cra, 'cdec' => $cdec];
        }
    }
    return $seeds;
}

function roman_write($file, $ids, $done)
{
    $list = array_keys($ids);
    sort($list);
    $fields = array_keys($done);
    sort($fields);
    global $cones;
    $coneList = array_keys($cones ?? []);
    sort($coneList);
    file_put_contents($file, json_encode([
        'updated' => gmdate('c'),
        'ids' => $list,
        'fields' => $fields,
        'cones' => $coneList,
    ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));
}

function roman_centroid($rows)
{
    $x = 0.0;
    $y = 0.0;
    $z = 0.0;
    foreach ($rows as $row) {
        $ra = deg2rad($row['ra']);
        $dec = deg2rad($row['dec']);
        $x += cos($dec) * cos($ra);
        $y += cos($dec) * sin($ra);
        $z += sin($dec);
    }
    $dec = rad2deg(atan2($z, hypot($x, $y)));
    $ra = rad2deg(atan2($y, $x));
    if ($ra < 0) {
        $ra += 360;
    }
    return [$ra, $dec];
}

function roman_sep($ra1, $dec1, $ra2, $dec2)
{
    $r = M_PI / 180;
    $a = sin(($dec2 - $dec1) * $r / 2) ** 2
        + cos($dec1 * $r) * cos($dec2 * $r) * sin(($ra2 - $ra1) * $r / 2) ** 2;
    return 2 * asin(min(1, sqrt($a))) / $r * 60;
}

function roman_cone($ra, $dec)
{
    $body = json_encode([
        'target' => [sprintf('%.5f %.5f', $ra, $dec)],
        'radius' => 30,
        'radius_units' => 'arcminutes',
        'limit' => 80,
        'skip_count' => true,
        'select_cols' => ['s_region'],
    ]);
    $ch = curl_init('https://mast.stsci.edu/search/roman/api/v0.1/search');
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 50,
        CURLOPT_CONNECTTIMEOUT => 8,
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $body,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Accept: application/json', 'User-Agent: sol-geo-radio-galaxy'],
    ]);
    $raw = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    $json = json_decode(is_string($raw) ? $raw : '', true);
    if ($code !== 200 || !is_array($json['results'] ?? null)) {
        return null;
    }
    $out = [];
    foreach ($json['results'] as $row) {
        $poly = roman_polygon($row['s_region'] ?? '');
        if ($poly) {
            $out[] = $poly;
        }
    }
    return $out;
}

function roman_polygon($stcs)
{
    if (!is_string($stcs) || !preg_match('/POLYGON\s+ICRS\s+(.+)$/i', trim($stcs), $match)) {
        return null;
    }
    $nums = preg_split('/\s+/', trim($match[1]));
    $points = [];
    for ($i = 0; $i + 1 < count($nums); $i += 2) {
        if (!is_numeric($nums[$i]) || !is_numeric($nums[$i + 1])) {
            return null;
        }
        $points[] = [(float) $nums[$i], (float) $nums[$i + 1]];
    }
    return count($points) >= 4 ? $points : null;
}

function roman_contains($polygon, $ra, $dec)
{
    $inside = false;
    $count = count($polygon);
    for ($i = 0, $j = $count - 1; $i < $count; $j = $i++) {
        $yi = $polygon[$i][1];
        $yj = $polygon[$j][1];
        $xi = $polygon[$i][0];
        $xj = $polygon[$j][0];
        $cross = ($yi > $dec) !== ($yj > $dec)
            && ($ra < ($xj - $xi) * ($dec - $yi) / (($yj - $yi) ?: 1e-15) + $xi);
        if ($cross) {
            $inside = !$inside;
        }
    }
    return $inside;
}

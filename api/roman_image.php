<?php
// Roman WFI preview placed with the skycell tangent-plane coordinates from the association file.
header('X-Content-Type-Options: nosniff');
ignore_user_abort(true);
@set_time_limit(40);

$part = (string) ($_GET['part'] ?? 'image');
$name = trim((string) ($_GET['name'] ?? ''));
if ($name !== '' && !preg_match('/^[A-Za-z0-9_]+$/', $name)) {
    http_response_code(400);
    header('Content-Type: application/json; charset=utf-8');
    echo '{"error":"bad product"}';
    exit;
}

$cacheDir = dirname(__DIR__) . '/data/radio-galaxy/cache/roman-image';
if (!is_dir($cacheDir) && !mkdir($cacheDir, 0775, true) && !is_dir($cacheDir)) {
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo '{"error":"cache unavailable"}';
    exit;
}

if ($name !== '' && ($part === 'preview' || $part === 'image')) {
    $metaFile = $cacheDir . '/' . preg_replace('/[^a-z0-9_-]+/i', '_', $name) . '.color.json';
    $meta = is_file($metaFile) ? json_decode(file_get_contents($metaFile), true) : null;
    if (!is_array($meta) || empty($meta['png']) || !is_file($cacheDir . '/' . $meta['png'])) {
        @set_time_limit(48);
        $filter = '';
        $program = 0;
        if (preg_match('/_f(\d+)$/i', $name, $match)) {
            $filter = 'F' . $match[1];
        }
        if (preg_match('/^r(\d+)/i', $name, $match)) {
            $program = (int) $match[1];
        }
        $meta = roman_color_meta(['name' => $name, 'filter' => $filter, 'program' => $program, 'polygon' => []], $cacheDir);
        if (!is_array($meta)) {
            http_response_code(502);
            header('Content-Type: application/json; charset=utf-8');
            echo json_encode(['error' => $meta]);
            exit;
        }
    }
    $pngFile = roman_preview_png($cacheDir . '/' . $meta['png'], $cacheDir);
    if ($part === 'preview') {
        header('Content-Type: image/png');
        header('Cache-Control: public, max-age=86400');
        header('Content-Length: ' . filesize($pngFile));
        readfile($pngFile);
        exit;
    }
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: public, max-age=86400');
    echo json_encode([
        'preview' => 'api/roman_image.php?part=preview&name=' . rawurlencode($name),
        'name' => $name,
        'ra' => $meta['ra'],
        'dec' => $meta['dec'],
        'width' => $meta['width'],
        'corners' => $meta['corners'],
        'filter' => $meta['filter'] ?? '',
        'program' => $meta['program'] ?? '',
    ]);
    exit;
}

$ra = filter_var($_GET['ra'] ?? null, FILTER_VALIDATE_FLOAT);
$dec = filter_var($_GET['dec'] ?? null, FILTER_VALIDATE_FLOAT);
if ($ra === false || $dec === false || $ra < 0 || $ra >= 360 || $dec < -90 || $dec > 90) {
    http_response_code(400);
    header('Content-Type: application/json; charset=utf-8');
    echo '{"error":"out of range"}';
    exit;
}
$radius = filter_var($_GET['radius'] ?? ($part === 'list' ? 20 : 8), FILTER_VALIDATE_FLOAT);
if ($radius === false) {
    $radius = $part === 'list' ? 20 : 8;
}
$radius = max(3, min(30, $radius));

$searchKey = sprintf('mosaic2|%.2f_%.2f_%.0f', $ra, $dec, $radius);
$searchFile = $cacheDir . '/search-' . hash('sha256', $searchKey) . '.json';
$products = null;
if (is_file($searchFile) && (time() - filemtime($searchFile)) < 6 * 3600) {
    $products = json_decode(file_get_contents($searchFile), true);
}
if (!is_array($products)) {
    @set_time_limit(70);
    $products = roman_products_at($ra, $dec, $radius);
    if (is_array($products)) {
        $lock = fopen($cacheDir . '/roman.lock', 'c');
        if ($lock) {
            flock($lock, LOCK_EX);
        }
        if (!(is_file($searchFile) && (time() - filemtime($searchFile)) < 6 * 3600)) {
            file_put_contents($searchFile, json_encode($products));
        }
        if ($lock) {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }
}
if (!is_array($products)) {
    http_response_code(502);
    header('Content-Type: application/json; charset=utf-8');
    echo '{"error":"MAST did not answer"}';
    exit;
}

if ($part === 'list') {
    $cells = roman_mosaic($products);
    usort($cells, function ($a, $b) use ($ra, $dec) {
        return roman_sep($ra, $dec, $a['ra'], $a['dec']) <=> roman_sep($ra, $dec, $b['ra'], $b['dec']);
    });
    if (!$cells) {
        http_response_code(404);
        header('Content-Type: application/json; charset=utf-8');
        echo '{"error":"no Roman WFI skycell"}';
        exit;
    }
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: public, max-age=3600');
    echo json_encode(['cells' => $cells, 'radius' => $radius]);
    exit;
}

$chosen = roman_choose($products, $ra, $dec);
if ($chosen === null) {
    http_response_code(404);
    header('Content-Type: application/json; charset=utf-8');
    echo '{"error":"no Roman WFI skycell"}';
    exit;
}
if ($part === 'search') {
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'name' => $chosen['name'],
        'filter' => $chosen['filter'],
        'program' => $chosen['program'],
    ]);
    exit;
}

$metaFile = $cacheDir . '/' . preg_replace('/[^a-z0-9_-]+/i', '_', $chosen['name']) . '.color.json';
$meta = is_file($metaFile) ? json_decode(file_get_contents($metaFile), true) : null;
if (!is_array($meta) || empty($meta['png']) || !is_file($cacheDir . '/' . $meta['png'])) {
    @set_time_limit(48);
    $meta = roman_color_meta($chosen, $cacheDir);
    if (!is_array($meta)) {
        http_response_code(502);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['error' => $meta]);
        exit;
    }
}
$pngFile = roman_preview_png($cacheDir . '/' . $meta['png'], $cacheDir);
if ($part === 'preview') {
    header('Content-Type: image/png');
    header('Cache-Control: public, max-age=86400');
    header('Content-Length: ' . filesize($pngFile));
    readfile($pngFile);
    exit;
}
$placed = roman_place_polygon($chosen['polygon'], $meta);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: public, max-age=86400');
echo json_encode([
    'preview' => 'api/roman_image.php?part=preview&ra=' . rawurlencode((string) $ra) . '&dec=' . rawurlencode((string) $dec),
    'ra' => $placed['ra'],
    'dec' => $placed['dec'],
    'width' => $placed['width'],
    'corners' => $placed['corners'],
    'filter' => $meta['filter'] ?? '',
    'program' => $meta['program'] ?? '',
]);

function roman_sep($ra1, $dec1, $ra2, $dec2)
{
    $r = M_PI / 180;
    $a = sin(($dec2 - $dec1) * $r / 2) ** 2 + cos($dec1 * $r) * cos($dec2 * $r) * sin(($ra2 - $ra1) * $r / 2) ** 2;
    return 2 * asin(min(1, sqrt($a)));
}

function roman_skycell_key($item)
{
    $name = (string) ($item['name'] ?? '');
    if (preg_match('/_(\d{3}[mp]\d{2}x\d+y\d+)_/i', $name, $match)) {
        return strtolower($match[1]);
    }
    return implode(';', array_map(function ($point) {
        return sprintf('%.4f,%.4f', $point[0], $point[1]);
    }, $item['polygon'] ?? []));
}

function roman_preview_png($pngFile, $cacheDir)
{
    $info = @getimagesize($pngFile);
    if (!$info || empty($info[0]) || empty($info[1]) || $info[0] <= 768) {
        return $pngFile;
    }
    $out = $cacheDir . '/' . basename($pngFile, '.png') . '-768.png';
    if (is_file($out) && filemtime($out) >= filemtime($pngFile)) {
        return $out;
    }
    $src = @imagecreatefrompng($pngFile);
    if (!$src) {
        return $pngFile;
    }
    $dst = imagecreatetruecolor(768, 768);
    imagealphablending($dst, false);
    imagesavealpha($dst, true);
    $clear = imagecolorallocatealpha($dst, 0, 0, 0, 127);
    imagefilledrectangle($dst, 0, 0, 767, 767, $clear);
    imagecopyresampled($dst, $src, 0, 0, 0, 0, 768, 768, imagesx($src), imagesy($src));
    imagepng($dst, $out, 6);
    imagedestroy($src);
    imagedestroy($dst);
    return is_file($out) ? $out : $pngFile;
}

function roman_products_at($ra, $dec, $radius = 8)
{
    $out = [];
    $seen = [];
    $offset = 0;
    $limit = 500;
    while ($offset < 4000) {
        $body = json_encode([
            'target' => [sprintf('%.6f %.6f', $ra, $dec)],
            'radius' => $radius,
            'radius_units' => 'arcminutes',
            'limit' => $limit,
            'offset' => $offset,
            'skip_count' => true,
            'select_cols' => ['fileSetName', 'program', 'optical_element', 'detector', 's_region'],
            'conditions' => [['program_category' => 'COM']],
        ]);
        [$code, $raw] = roman_http('https://mast.stsci.edu/search/roman/api/v0.1/search', $body, 26);
        $json = json_decode($raw, true);
        if ($code !== 200 || !is_array($json['results'] ?? null)) {
            return null;
        }
        foreach ($json['results'] as $row) {
            $name = trim((string) ($row['fileSetName'] ?? ''));
            $poly = roman_polygon($row['s_region'] ?? '');
            if ($name === '' || $poly === null || isset($seen[$name])) {
                continue;
            }
            $seen[$name] = true;
            $out[] = [
                'name' => $name,
                'program' => (int) ($row['program'] ?? 0),
                'filter' => trim((string) ($row['optical_element'] ?? '')),
                'detector' => trim((string) ($row['detector'] ?? '')),
                'polygon' => $poly,
            ];
        }
        if (count($json['results']) < $limit) {
            break;
        }
        $offset += $limit;
    }
    return $out;
}

function roman_mosaic($products)
{
    $rank = ['F062' => 0, 'F087' => 1, 'F106' => 2, 'F129' => 3, 'F146' => 4, 'F158' => 5, 'F184' => 6, 'F213' => 7];
    $skycells = array_values(array_filter($products, function ($item) {
        return ($item['detector'] ?? '') === '';
    }));
    if ($skycells) {
        $products = $skycells;
    }
    $groups = [];
    foreach ($products as $item) {
        $filter = strtoupper((string) ($item['filter'] ?? ''));
        if ($filter === '' || !isset($rank[$filter])) {
            continue;
        }
        $key = roman_skycell_key($item);
        if (!isset($groups[$key]) || ($rank[$filter] ?? 9) < ($rank[$groups[$key]['filter']] ?? 9)) {
            $groups[$key] = $item;
        }
    }
    $cells = [];
    foreach ($groups as $item) {
        $placed = roman_place_polygon($item['polygon'], ['ra' => 0, 'dec' => 0, 'width' => 0.08, 'corners' => $item['polygon']]);
        $cells[] = [
            'name' => $item['name'],
            'filter' => $item['filter'],
            'program' => $item['program'],
            'ra' => $placed['ra'],
            'dec' => $placed['dec'],
            'width' => $placed['width'],
            'corners' => $placed['corners'],
            'preview' => 'api/roman_image.php?part=preview&name=' . rawurlencode($item['name']),
        ];
    }
    return $cells;
}

function roman_choose($products, $ra, $dec)
{
    $rank = ['F062' => 0, 'F087' => 1, 'F106' => 2, 'F129' => 3, 'F146' => 4, 'F158' => 5, 'F184' => 6, 'F213' => 7];
    $hits = [];
    foreach ($products as $item) {
        if (roman_contains($item['polygon'], $ra, $dec)) {
            $hits[] = $item;
        }
    }
    if (!$hits) {
        return null;
    }
    usort($hits, function ($a, $b) use ($rank) {
        return ($rank[$a['filter']] ?? 9) <=> ($rank[$b['filter']] ?? 9);
    });
    return $hits[0];
}

function roman_build_fits($chosen, $fitsFile, $metaFile, $cacheDir)
{
    $listUrl = 'https://mast.stsci.edu/search/roman/api/v0.1/list_products?dataset_ids=' . rawurlencode($chosen['name']);
    [$code, $raw] = roman_http($listUrl, null, 14);
    $json = json_decode($raw, true);
    if ($code !== 200 || !is_array($json['products'] ?? null)) {
        return 'MAST product list failed';
    }
    $preview = null;
    $asn = null;
    foreach ($json['products'] as $item) {
        if (($item['type'] ?? '') === 'preview' && !empty($item['uri'])) {
            $preview = $item['uri'];
        }
        if (($item['type'] ?? '') === 'asn' && !empty($item['uri'])) {
            $asn = $item['uri'];
        }
    }
    if ($preview === null) {
        return 'No Roman preview';
    }
    $pngFile = $cacheDir . '/' . hash('sha256', $preview) . '.png';
    if (!is_file($pngFile)) {
        [$pcode, $praw] = roman_http('https://mast.stsci.edu/search/roman/api/v0.1/retrieve_product?product_name=' . rawurlencode($preview), null, 18);
        if ($pcode !== 200 || !is_string($praw) || strncmp($praw, "\x89PNG", 4) !== 0) {
            return 'Roman preview did not download';
        }
        file_put_contents($pngFile, $praw);
    }
    $image = @imagecreatefrompng($pngFile);
    if (!$image) {
        return 'Roman preview could not be read';
    }
    $widthPx = imagesx($image);
    $heightPx = imagesy($image);
    $wcs = roman_wcs_from_asn($asn, $cacheDir, $widthPx, $heightPx);
    if ($wcs === null) {
        $wcs = roman_wcs($chosen['polygon'], $widthPx, $heightPx);
    }
    if ($wcs === null || empty($wcs['corners'])) {
        imagedestroy($image);
        return 'Roman footprint has no WCS';
    }
    $meta = [
        'png' => basename($pngFile),
        'ra' => $wcs['crval1'],
        'dec' => $wcs['crval2'],
        'width' => $wcs['width'],
        'corners' => $wcs['corners'],
        'filter' => $chosen['filter'],
        'program' => $chosen['program'],
    ];
    file_put_contents($metaFile, json_encode($meta));
    imagedestroy($image);
    return $meta;
}

function roman_color_meta($chosen, $cacheDir)
{
    $metaFile = $cacheDir . '/' . preg_replace('/[^a-z0-9_-]+/i', '_', $chosen['name']) . '.color.json';
    return roman_build_fits($chosen, '', $metaFile, $cacheDir);
}

function roman_wcs_from_asn($asnUri, $cacheDir, $widthPx, $heightPx)
{
    if (!$asnUri) {
        return null;
    }
    $asnFile = $cacheDir . '/' . hash('sha256', $asnUri) . '.json';
    if (!is_file($asnFile)) {
        [$code, $raw] = roman_http('https://mast.stsci.edu/search/roman/api/v0.1/retrieve_product?product_name=' . rawurlencode($asnUri), null, 25);
        if ($code !== 200 || !is_string($raw) || ($raw[0] ?? '') !== '{') {
            return null;
        }
        file_put_contents($asnFile, $raw);
    }
    $info = json_decode(file_get_contents($asnFile), true)['skycell_wcs_info'] ?? null;
    if (!is_array($info) || empty($info['nx']) || empty($info['ny']) || empty($info['pixel_scale'])) {
        return null;
    }
    $nx = (float) $info['nx'];
    $ny = (float) $info['ny'];
    $ra = (float) $info['ra_center'];
    $dec = (float) $info['dec_center'];
    $width = max($nx, $ny) * (float) $info['pixel_scale'];
    return [
        'crval1' => $ra,
        'crval2' => $dec,
        'crpix1' => ($widthPx + 1) / 2,
        'crpix2' => ($heightPx + 1) / 2,
        'cd1_1' => -((float) $info['pixel_scale']) * $nx / $widthPx,
        'cd2_2' => ((float) $info['pixel_scale']) * $ny / $heightPx,
        'width' => $width,
        'corners' => roman_box_corners($ra, $dec, $width),
    ];
}

function roman_wcs($polygon, $widthPx, $heightPx)
{
    if (count($polygon) < 4) {
        return null;
    }
    $pts = array_slice($polygon, 0, 4);
    usort($pts, function ($a, $b) {
        return $b[1] <=> $a[1];
    });
    $north = [$pts[0], $pts[1]];
    $south = [$pts[2], $pts[3]];
    usort($north, function ($a, $b) {
        return $b[0] <=> $a[0];
    });
    usort($south, function ($a, $b) {
        return $b[0] <=> $a[0];
    });
    $ne = $north[0];
    $nw = $north[1];
    $se = $south[0];
    $sw = $south[1];
    $east = [($ne[0] + $se[0]) / 2, ($ne[1] + $se[1]) / 2];
    $west = [($nw[0] + $sw[0]) / 2, ($nw[1] + $sw[1]) / 2];
    $northMid = [($ne[0] + $nw[0]) / 2, ($ne[1] + $nw[1]) / 2];
    $southMid = [($se[0] + $sw[0]) / 2, ($se[1] + $sw[1]) / 2];
    $ra = 0.0;
    $dec = 0.0;
    foreach ([$ne, $nw, $se, $sw] as $point) {
        $ra += $point[0];
        $dec += $point[1];
    }
    $cos = cos(deg2rad($dec / 4));
    $raSpan = abs(($west[0] - $east[0]) * $cos);
    $decSpan = abs($northMid[1] - $southMid[1]);
    return [
        'crval1' => $ra / 4,
        'crval2' => $dec / 4,
        'cd1_1' => ($west[0] - $east[0]) / $widthPx,
        'cd2_1' => ($west[1] - $east[1]) / $widthPx,
        'cd1_2' => ($northMid[0] - $southMid[0]) / $heightPx,
        'cd2_2' => ($northMid[1] - $southMid[1]) / $heightPx,
        'crpix1' => ($widthPx + 1) / 2,
        'crpix2' => ($heightPx + 1) / 2,
        'width' => max($raSpan, $decSpan),
        'corners' => roman_box_corners($ra / 4, $dec / 4, max($raSpan, $decSpan)),
    ];
}

function roman_place_polygon($polygon, $meta)
{
    if (!is_array($polygon) || count($polygon) < 4) {
        return [
            'ra' => $meta['ra'],
            'dec' => $meta['dec'],
            'width' => $meta['width'],
            'corners' => $meta['corners'],
        ];
    }
    $ras = array_column($polygon, 0);
    $decs = array_column($polygon, 1);
    $dec = array_sum($decs) / count($decs);
    $cos = cos(deg2rad($dec));
    if (abs($cos) < 0.2) {
        $cos = $cos < 0 ? -0.2 : 0.2;
    }
    return [
        'ra' => array_sum($ras) / count($ras),
        'dec' => $dec,
        'width' => max((max($ras) - min($ras)) * abs($cos), max($decs) - min($decs)),
        'corners' => array_values($polygon),
    ];
}

function roman_box_corners($ra, $dec, $width)
{
    $half = $width / 2;
    $cos = cos(deg2rad($dec));
    if (abs($cos) < 0.2) {
        $cos = $cos < 0 ? -0.2 : 0.2;
    }
    $raHalf = $half / $cos;
    return [
        [$ra + $raHalf, $dec + $half],
        [$ra - $raHalf, $dec + $half],
        [$ra - $raHalf, $dec - $half],
        [$ra + $raHalf, $dec - $half],
    ];
}

function roman_header($widthPx, $heightPx, $wcs, $chosen)
{
    $cards = [
        roman_card('SIMPLE', true),
        roman_card('BITPIX', 16),
        roman_card('NAXIS', 2),
        roman_card('NAXIS1', $widthPx),
        roman_card('NAXIS2', $heightPx),
        roman_card('CTYPE1', 'RA---TAN'),
        roman_card('CTYPE2', 'DEC--TAN'),
        roman_card('CUNIT1', 'deg'),
        roman_card('CUNIT2', 'deg'),
        roman_card('CRVAL1', $wcs['crval1']),
        roman_card('CRVAL2', $wcs['crval2']),
        roman_card('CRPIX1', $wcs['crpix1']),
        roman_card('CRPIX2', $wcs['crpix2']),
        roman_card('CDELT1', $wcs['cd1_1']),
        roman_card('CDELT2', $wcs['cd2_2']),
        roman_card('CROTA2', 0.0),
        roman_card('EQUINOX', 2000.0),
        roman_card('RADESYS', 'ICRS'),
        roman_card('FILTER', $chosen['filter']),
        roman_card('PROGID', $chosen['program']),
        roman_card('ORIGIN', 'MAST Roman WFI preview'),
        'END' . str_repeat(' ', 77),
    ];
    $header = implode('', $cards);
    $block = 2880;
    if (strlen($header) % $block !== 0) {
        $header .= str_repeat(' ', $block - (strlen($header) % $block));
    }
    return $header;
}

function roman_card($key, $value)
{
    if ($value === true || $value === false) {
        $body = sprintf('%-8s= %20s', $key, $value ? 'T' : 'F');
    } elseif (is_int($value)) {
        $body = sprintf('%-8s= %20d', $key, $value);
    } elseif (is_float($value)) {
        $body = sprintf('%-8s= %20s', $key, roman_float($value));
    } else {
        $text = str_replace("'", "''", (string) $value);
        $body = sprintf("%-8s= '%s'", $key, $text);
    }
    return str_pad(substr($body, 0, 80), 80);
}

function roman_float($value)
{
    return sprintf('% .10f', $value);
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

function roman_http($url, $body, $timeout)
{
    $ch = curl_init($url);
    $headers = ['Accept: */*', 'User-Agent: sol-geo-radio-galaxy'];
    if ($body !== null) {
        $headers[] = 'Content-Type: application/json';
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
    }
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => $timeout,
        CURLOPT_CONNECTTIMEOUT => 8,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_HTTPHEADER => $headers,
    ]);
    $raw = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    return [$code, is_string($raw) ? $raw : ''];
}

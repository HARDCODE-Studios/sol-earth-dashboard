<?php
/**
 * Sky Object Lookup API for Sky Chart.
 * Fetches Wikimedia/Wikipedia images & summaries, SIMBAD observation data
 * (spectral type, parallax/distance, object type, radial velocity),
 * and NASA SkyView DSS2 cutout fallback, cached locally on disk.
 */
header('Content-Type: application/json; charset=utf-8');

$kind = strtolower(trim((string) ($_GET['kind'] ?? 'star')));
if (!in_array($kind, ['star', 'constellation', 'dso', 'planet', 'moon', 'solar', 'comet'], true)) {
    $kind = 'star';
}
$name = trim((string) ($_GET['name'] ?? ''));
$name = preg_replace('/[\x00-\x1F]/', '', $name);
$name = function_exists('mb_substr') ? mb_substr($name, 0, 120) : substr($name, 0, 120);

$code = trim((string) ($_GET['code'] ?? ''));
$code = preg_replace('/[^A-Za-z0-9 \-]/', '', $code);

$ra = filter_var($_GET['ra'] ?? null, FILTER_VALIDATE_FLOAT);
$dec = filter_var($_GET['dec'] ?? null, FILTER_VALIDATE_FLOAT);
if ($ra === false || $dec === false || $ra < 0 || $ra > 360 || $dec < -90 || $dec > 90) {
    http_response_code(400);
    echo '{"error":"invalid coordinates"}';
    exit;
}

$cacheDir = dirname(__DIR__) . '/data/constellations/cache';
if (!is_dir($cacheDir)) {
    mkdir($cacheDir, 0775, true);
}

$cacheKey = hash('sha256', 'v3|' . $kind . '|' . strtolower($name) . '|' . strtolower($code) . '|' . sprintf('%.3f_%.3f', $ra, $dec));
$cacheFile = $cacheDir . '/' . $cacheKey . '.json';
$cutoutFile = $cacheDir . '/' . $cacheKey . '.jpg';

// Serve cached DSS2 Color (CDS Aladin / SIMBAD) sky cutout when requested
if (isset($_GET['cutout'])) {
    $fovDeg = ($kind === 'constellation') ? 22.0 : (($kind === 'dso') ? 0.35 : 0.22);
    if (!is_file($cutoutFile)) {
        sky_fetch_cutout($ra, $dec, $fovDeg, $cutoutFile, $kind === 'constellation');
    }
    if (!is_file($cutoutFile)) {
        http_response_code(404);
        echo '{"error":"no cutout"}';
        exit;
    }
    header('Content-Type: image/jpeg');
    header('Cache-Control: public, max-age=86400');
    readfile($cutoutFile);
    exit;
}

// Serve cached JSON lookup (7 days)
if (is_file($cacheFile) && (time() - filemtime($cacheFile)) < 7 * 86400) {
    header('Cache-Control: public, max-age=3600');
    readfile($cacheFile);
    exit;
}

// 1. Query SIMBAD for stars and DSOs to get real observational data
$simbad = null;
if ($kind === 'star' || $kind === 'dso' || $kind === 'comet') {
    $simbad = sky_simbad_lookup($name, $code, $ra, $dec, $kind === 'comet' ? 'dso' : $kind);
}

// 2. Query Wikipedia REST summary with astronomy-aware candidate titles
$wiki = sky_wikipedia_lookup($name, $code, $kind, $simbad['main_id'] ?? '');

// 3. Pick best image: Wikipedia thumbnail -> Wikipedia article media-list photo -> Wikimedia Commons -> DSS2 SkyView cutout
$image = '';
$imageFull = '';
$imagePage = '';
$credit = '';

if ($wiki && sky_image_ok($wiki['image'] ?? '', $kind)) {
    $image = $wiki['image'];
    $imageFull = $wiki['imageFull'] ?: $image;
    $imagePage = $wiki['page'] ?? '';
    $credit = 'Wikipedia / Wikimedia';
}

if ($image === '' && $wiki && !empty($wiki['title'])) {
    $media = sky_wiki_media_photo($wiki['title'], $kind, $name);
    if ($media) {
        $image = $media['image'];
        $imageFull = $media['imageFull'] ?: $image;
        $imagePage = $media['page'];
        $credit = $media['credit'];
    }
}

if ($image === '') {
    $searchTerm = $name !== '' ? $name : ($simbad['main_id'] ?? $code);
    if ($searchTerm !== '') {
        $commons = sky_commons_image($searchTerm, $kind);
        if ($commons) {
            $image = $commons['image'];
            $imageFull = $commons['imageFull'] ?: $image;
            $imagePage = $commons['page'];
            $credit = $commons['credit'];
        }
    }
}

$cutoutUrl = '';
if (($kind === 'star' || $kind === 'dso' || $kind === 'constellation') && $image === '') {
    $fovDeg = ($kind === 'constellation') ? 22.0 : (($kind === 'dso') ? 0.35 : 0.22);
    $cutoutSource = sky_fetch_cutout($ra, $dec, $fovDeg, $cutoutFile, $kind === 'constellation');
    if ($cutoutSource) {
        $cutoutUrl = 'api/sky_object.php?' . http_build_query([
            'v' => '3',
            'cutout' => '1',
            'kind' => $kind,
            'name' => $name,
            'code' => $code,
            'ra' => sprintf('%.4f', $ra),
            'dec' => sprintf('%.4f', $dec),
        ]);
        $image = $cutoutUrl;
        $imageFull = $cutoutUrl;
        $credit = $kind === 'constellation'
            ? 'Mellinger All-Sky Optical (CDS Aladin)'
            : ($cutoutSource === 'aladin' ? 'DSS2 Color (CDS Aladin / SIMBAD)' : 'DSS2 Red (NASA SkyView)');
    }
}

// Build observational facts map
$obs = [];
if ($simbad) {
    if (!empty($simbad['main_id'])) {
        $obs['catalogId'] = $simbad['main_id'];
    }
    if (!empty($simbad['otype'])) {
        $obs['objectType'] = $simbad['otype'];
    }
    if (!empty($simbad['sp_type'])) {
        $obs['spectralType'] = $simbad['sp_type'];
    }
    if (isset($simbad['plx']) && is_numeric($simbad['plx']) && (float) $simbad['plx'] > 0.05) {
        $plx = (float) $simbad['plx'];
        $ly = 3261.56 / $plx;
        if ($ly < 100) {
            $obs['distance'] = sprintf('%.1f ly', $ly);
        } elseif ($ly < 10000) {
            $obs['distance'] = number_format(round($ly)) . ' ly';
        } else {
            $obs['distance'] = sprintf('%.1f kly', $ly / 1000);
        }
        $obs['parallax'] = sprintf('%.2f mas', $plx);
    }
    if (isset($simbad['rv']) && is_numeric($simbad['rv'])) {
        $rv = (float) $simbad['rv'];
        $obs['radialVel'] = sprintf('%+.1f km/s', $rv);
    }
    if (isset($simbad['v_mag']) && is_numeric($simbad['v_mag'])) {
        $obs['vMag'] = sprintf('%.2f', (float) $simbad['v_mag']);
    }
}

$simbadLink = '';
if ($kind === 'star' || $kind === 'dso') {
    if (!empty($simbad['url'])) {
        $simbadLink = $simbad['url'];
    } else {
        $simbadLink = 'https://simbad.cds.unistra.fr/simbad/sim-coo?Coord=' . rawurlencode(sprintf('%.5f %.5f', $ra, $dec)) . '&Radius=2&Radius.unit=arcmin';
    }
}

if ($imageFull === '') {
    $imageFull = $image;
}

$payload = [
    'name' => $wiki['title'] ?? ($simbad['name'] ?? $name),
    'summary' => $wiki['extract'] ?? '',
    'image' => $image,
    'imageFull' => $imageFull,
    'credit' => $credit,
    'wikiUrl' => $wiki['page'] ?? '',
    'commonsUrl' => $imagePage,
    'simbadUrl' => $simbadLink,
    'obs' => $obs,
];

$json = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
file_put_contents($cacheFile, $json);
header('Cache-Control: public, max-age=3600');
echo $json;

// -----------------------------------------------------------------------------

function sky_http($url, $timeout = 10, $postForm = null, $accept = 'application/json')
{
    $ch = curl_init($url);
    $headers = [
        'Accept: ' . $accept,
        'User-Agent: SolEarthDashboard/1.0 (constellation-map; educational)',
    ];
    if ($postForm !== null) {
        curl_setopt($ch, CURLOPT_POST, true);
        curl_setopt($ch, CURLOPT_POSTFIELDS, $postForm);
        $headers[] = 'Content-Type: application/x-www-form-urlencoded';
    }
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => $timeout,
        CURLOPT_CONNECTTIMEOUT => 6,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_HTTPHEADER => $headers,
    ]);
    $body = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    return [$code, is_string($body) ? $body : ''];
}

function sky_wikipedia_lookup($name, $code, $kind, $simbadId = '')
{
    $candidates = [];
    $clean = trim($name);
    if (preg_match('/^Star(\s+in\s+|\s*\()/i', $clean)) {
        $clean = '';
    }

    if ($kind === 'constellation') {
        if ($clean !== '') {
            $candidates[] = $clean . ' (constellation)';
            $candidates[] = $clean;
        }
    } elseif ($kind === 'planet') {
        if ($clean !== '') {
            if (in_array(strtolower($clean), ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto', 'ceres'], true)) {
                $candidates[] = $clean . ' (dwarf planet)';
                $candidates[] = $clean . ' (planet)';
            }
            $candidates[] = $clean;
        }
    } elseif ($kind === 'star') {
        if ($clean !== '') {
            $candidates[] = $clean . ' (star)';
            $candidates[] = $clean;
        }
        if ($simbadId !== '' && stripos($simbadId, 'NAME ') === 0) {
            $candidates[] = trim(substr($simbadId, 5));
        }
    } elseif ($kind === 'dso') {
        if ($clean !== '') {
            $candidates[] = $clean;
        }
        if ($code !== '' && strcasecmp($code, $clean) !== 0) {
            $candidates[] = $code;
        }
    } else {
        if ($clean !== '') {
            $candidates[] = $clean;
        }
    }

    $seen = [];
    foreach ($candidates as $title) {
        $k = strtolower($title);
        if (isset($seen[$k]) || $title === '') {
            continue;
        }
        $seen[$k] = true;
        $summary = sky_wiki_summary($title, $kind);
        if ($summary) {
            return $summary;
        }
    }

    // Fallback Wikipedia search with astronomy hint
    $queryHint = $clean !== '' ? $clean : $code;
    if ($queryHint === '') {
        return null;
    }
    $suffix = match ($kind) {
        'constellation' => ' constellation',
        'star' => ' star',
        'planet' => ' planet',
        'dso' => ' astronomy',
        default => '',
    };
    $url = 'https://en.wikipedia.org/w/api.php?' . http_build_query([
        'action' => 'query',
        'list' => 'search',
        'srsearch' => $queryHint . $suffix,
        'srlimit' => 3,
        'srnamespace' => 0,
        'format' => 'json',
    ]);
    [$httpCode, $raw] = sky_http($url, 10);
    $hits = json_decode($raw, true)['query']['search'] ?? null;
    if ($httpCode === 200 && is_array($hits)) {
        foreach ($hits as $hit) {
            $t = (string) ($hit['title'] ?? '');
            if ($t === '') continue;
            $summary = sky_wiki_summary($t, $kind);
            if ($summary) {
                return $summary;
            }
        }
    }
    return null;
}

function sky_wiki_summary($title, $kind)
{
    $url = 'https://en.wikipedia.org/api/rest_v1/page/summary/' . rawurlencode(str_replace(' ', '_', $title));
    [$code, $raw] = sky_http($url, 10);
    $data = json_decode($raw, true);
    if ($code !== 200 || !is_array($data) || ($data['type'] ?? '') === 'disambiguation') {
        return null;
    }
    $extract = trim((string) ($data['extract'] ?? ''));
    $desc = strtolower((string) ($data['description'] ?? ''));
    if ($extract === '') {
        return null;
    }

    // Ensure the matched article is actually astronomical (avoid e.g. "Mercury" element or "Vega" car)
    $haystack = strtolower($desc . ' ' . substr($extract, 0, 260));
    $astroWords = '/\b(star|constellation|nebula|galaxy|cluster|planet|moon|solar|astronom|celestial|supergiant|giant|binary|dwarf|pulsar|magnitude|light-year|milky way|messier|ngc|zodiac|iau)\b/i';
    if (!preg_match($astroWords, $haystack)) {
        return null;
    }

    if (strlen($extract) > 420) {
        $cut = substr($extract, 0, 420);
        $stop = strrpos($cut, '. ');
        $extract = $stop > 160 ? substr($cut, 0, $stop + 1) : rtrim($cut) . '...';
    }

    // Keep Wikimedia's exact thumbnail URL (thumb.wikimedia.org only allows standard widths)
    $thumb = (string) ($data['thumbnail']['source'] ?? '');
    $orig = (string) ($data['originalimage']['source'] ?? '');

    return [
        'title' => (string) ($data['title'] ?? $title),
        'extract' => $extract,
        'image' => $thumb,
        'imageFull' => ($orig !== '' && sky_image_ok($orig, $kind)) ? $orig : $thumb,
        'page' => (string) ($data['content_urls']['desktop']['page'] ?? ''),
    ];
}

function sky_image_ok($url, $kind)
{
    if (!is_string($url) || $url === '') {
        return false;
    }
    if (preg_match('/\.(svg|gif)(\?|$)/i', $url)) {
        return false;
    }
    if (preg_match('/(logo|icon|symbol|flag|coat_of_arms|signature|constellation_map|_IAU\.svg|hr_diagram|hertzsprung)/i', $url)) {
        return false;
    }
    if (preg_match('/(chart|diagram|map|spectrum|plot|lightcurve|illustration|drawing|graph)/i', $url)) {
        return false;
    }
    return (bool) preg_match('/\.(jpe?g|png|webp)(\?|$)/i', $url);
}

function sky_wiki_media_photo($wikiTitle, $kind, $objName = '')
{
    $url = 'https://en.wikipedia.org/api/rest_v1/page/media-list/' . rawurlencode(str_replace(' ', '_', $wikiTitle));
    [$code, $raw] = sky_http($url, 10);
    $items = json_decode($raw, true)['items'] ?? null;
    if ($code !== 200 || !is_array($items)) {
        return null;
    }

    $needle = strtolower(preg_replace('/[^a-z0-9]+/', '', $objName !== '' ? $objName : $wikiTitle));
    $best = null;
    $bestScore = 0;

    foreach ($items as $item) {
        if (($item['type'] ?? '') !== 'image') continue;
        $title = (string) ($item['title'] ?? '');
        $captionRaw = trim(strip_tags((string) ($item['caption']['text'] ?? '')));
        $combined = $title . ' ' . $captionRaw;

        if ($title === '' || preg_match('/\.(svg|gif|tiff?)(\?|$)/i', $title)) {
            continue;
        }
        // Reject charts, light curves, historical portraits, maps, manuscripts, diagrams, artist impressions
        if (preg_match('/(light.?curve|aavso|hr_diagram|hertzsprung|spectrum|plot|graph|diagram|chart|logo|icon|symbol|flag|coat_of_arms|signature|portrait|engraving|painting|bust|statue|manuscript|syntagma|uranometria|artist.?s?.?impression|comparison|size_comparison|map\.|constellation_map|_IAU)/i', $combined)) {
            continue;
        }
        // Reject portraits of historical astronomers (e.g. "Sir John Herschel in 1846")
        if (preg_match('/\b(sir|herschel|galileo|tycho|kepler|flamsteed|ptolemy|halley|hipparchus|bayer|al-sufi)\b/i', $combined)
            && !preg_match('/\b(telescope|observatory|space|hubble|hst|jwst|alma|vlt|vlti|eso|dss|nasa)\b/i', $combined)) {
            continue;
        }

        $srcset = $item['srcset'] ?? [];
        $src = '';
        $srcFull = '';
        if (is_array($srcset) && count($srcset) > 0) {
            $src = (string) ($srcset[0]['src'] ?? '');
            $srcFull = (string) ($srcset[count($srcset) - 1]['src'] ?? $src);
        }
        if ($src === '') continue;
        if (str_starts_with($src, '//')) {
            $src = 'https:' . $src;
        }
        if (str_starts_with($srcFull, '//')) {
            $srcFull = 'https:' . $srcFull;
        }
        if (!str_starts_with($src, 'https://upload.wikimedia.org/') && !str_starts_with($src, 'https://thumb.wikimedia.org/')) {
            continue;
        }
        if (!preg_match('/\.(jpe?g|png|webp)(\?|$)/i', $src)) {
            continue;
        }

        $flatTitle = strtolower(preg_replace('/[^a-z0-9]+/', '', $title));
        $flatCap = strtolower(preg_replace('/[^a-z0-9]+/', '', $captionRaw));
        $hasNameInTitle = ($needle !== '' && strlen($needle) >= 3 && str_contains($flatTitle, $needle));
        $hasNameInCap = ($needle !== '' && strlen($needle) >= 3 && str_contains($flatCap, $needle));
        $hasObservatory = (bool) preg_match('/\b(hubble|hst|jwst|webb|alma|eso|vlt|vlti|sphere|dss|dss2|spitzer|chandra|nasa|telescope|optical|infrared|ultraviolet|chara|surface|nebula|galaxy|cluster)\b/i', $combined);

        // Must be clearly relevant to the sky object or real astronomical imagery
        if (!$hasNameInTitle && !$hasNameInCap && !$hasObservatory) {
            continue;
        }

        $score = 1;
        if ($hasNameInTitle) $score += 6;
        if ($hasObservatory) $score += 5;
        if ($hasNameInCap) $score += 3;
        if (preg_match('/\b(optical|hubble|hst|jwst|webb|alma|vlti|dss2?|nasa)\b/i', $combined)) $score += 3;
        if ($kind === 'constellation' && preg_match('/\b(constellation|night sky|stars|cc\.jpg)\b/i', $combined)) $score += 4;
        if (preg_match('/\b(illustration|drawing|myth|atlas|1[678]\d\d)\b/i', $combined)) $score -= 5;

        if ($score > $bestScore) {
            $bestScore = $score;
            $caption = $captionRaw;
            if (strlen($caption) > 95) {
                $caption = substr($caption, 0, 92) . '...';
            }
            $best = [
                'image' => $src,
                'imageFull' => $srcFull,
                'page' => 'https://commons.wikimedia.org/wiki/' . rawurlencode(str_replace(' ', '_', $title)),
                'credit' => $caption !== '' ? $caption . ' · Wikimedia' : 'Wikimedia Commons',
            ];
        }
    }
    return $best;
}

function sky_commons_image($name, $kind)
{
    $search = match ($kind) {
        'constellation' => 'intitle:"' . $name . '" constellation',
        'star' => 'intitle:"' . $name . '" star OR astronomy',
        'planet' => 'intitle:"' . $name . '" planet NASA',
        default => 'intitle:"' . $name . '"',
    };

    $url = 'https://commons.wikimedia.org/w/api.php?' . http_build_query([
        'action' => 'query',
        'format' => 'json',
        'generator' => 'search',
        'gsrnamespace' => 6,
        'gsrlimit' => 8,
        'gsrsearch' => $search,
        'prop' => 'imageinfo',
        'iiprop' => 'url|mime|extmetadata',
        'iiurlwidth' => 500,
    ]);
    [$code, $raw] = sky_http($url, 10);
    $pages = json_decode($raw, true)['query']['pages'] ?? null;
    if ($code !== 200 || !is_array($pages)) {
        return null;
    }

    $needle = strtolower(preg_replace('/[^a-z0-9]+/', '', $name));
    $best = null;
    $bestScore = -1;

    foreach ($pages as $page) {
        $title = (string) ($page['title'] ?? '');
        $flat = strtolower(preg_replace('/[^a-z0-9]+/', '', $title));
        if ($needle === '' || !str_contains($flat, $needle)) {
            continue;
        }
        if (preg_match('/\b(logo|icon|symbol|spectrum|plot|lightcurve|graph)\b/i', $title)) {
            continue;
        }
        if ($kind !== 'constellation' && preg_match('/\b(chart|diagram|map|illustration|drawing)\b/i', $title)) {
            continue;
        }
        $info = $page['imageinfo'][0] ?? null;
        $thumb = is_array($info) ? (string) ($info['thumburl'] ?? '') : '';
        $mime = is_array($info) ? (string) ($info['mime'] ?? '') : '';
        $allowedHost = str_starts_with($thumb, 'https://upload.wikimedia.org/') || str_starts_with($thumb, 'https://thumb.wikimedia.org/');
        if (!$allowedHost || !in_array($mime, ['image/jpeg', 'image/png', 'image/webp'], true)) {
            continue;
        }

        $score = 5;
        if (preg_match('/hubble|jwst|webb|eso|nasa|dss|photo|sky/i', $title)) {
            $score += 3;
        }
        if (preg_match('/IAU|map|chart|annotated/i', $title)) {
            $score -= 2;
        }
        if ($score <= $bestScore) {
            continue;
        }

        $meta = $info['extmetadata'] ?? [];
        $artist = trim(preg_replace('/\s+/', ' ', strip_tags((string) ($meta['Artist']['value'] ?? ''))));
        $license = trim(strip_tags((string) ($meta['LicenseShortName']['value'] ?? '')));
        if (strlen($artist) > 70) {
            $artist = substr($artist, 0, 67) . '...';
        }
        $credit = $artist !== '' ? $artist : 'Wikimedia Commons';
        if ($license !== '') {
            $credit .= ' · ' . $license;
        }

        $bestScore = $score;
        $best = [
            'image' => $thumb,
            'imageFull' => (string) ($info['url'] ?? $thumb),
            'page' => 'https://commons.wikimedia.org/wiki/' . rawurlencode(str_replace(' ', '_', $title)),
            'credit' => $credit,
        ];
    }
    return $best;
}

function sky_simbad_lookup($name, $code, $ra, $dec, $kind)
{
    $mirrors = [
        'https://simbad.cfa.harvard.edu/simbad/sim-tap/sync',
        'https://simbad.idia.ac.za/simbad/sim-tap/sync',
    ];

    $runTap = function ($query) use ($mirrors) {
        $form = http_build_query([
            'REQUEST' => 'doQuery',
            'LANG' => 'ADQL',
            'FORMAT' => 'json',
            'QUERY' => $query,
        ]);
        foreach ($mirrors as $url) {
            [$httpCode, $raw] = sky_http($url, 10, $form);
            $decoded = json_decode($raw, true);
            if ($httpCode === 200 && is_array($decoded['data'] ?? null) && count($decoded['data']) > 0) {
                return $decoded;
            }
        }
        return null;
    };

    $json = null;

    // 1. Prefer exact identifier lookup for named stars and DSOs (avoids faint nearby IR sources)
    $identCandidates = [];
    $rawName = trim($name);
    if (preg_match('/^Star(\s+in\s+|\s*\()/i', $rawName)) {
        $rawName = '';
    }
    // Map Unicode Greek Bayer letters (e.g. "α Pav") to SIMBAD 3-letter format ("* alf Pav")
    $greekMap = [
        'α' => 'alf', 'β' => 'bet', 'γ' => 'gam', 'δ' => 'del', 'ε' => 'eps', 'ζ' => 'zet',
        'η' => 'eta', 'θ' => 'tet', 'ι' => 'iot', 'κ' => 'kap', 'λ' => 'lam', 'μ' => 'mu.',
        'ν' => 'nu.', 'ξ' => 'ksi', 'ο' => 'omi', 'π' => 'pi.', 'ρ' => 'rho', 'σ' => 'sig',
        'τ' => 'tau', 'υ' => 'ups', 'φ' => 'phi', 'χ' => 'chi', 'ψ' => 'psi', 'ω' => 'ome',
    ];
    foreach ($greekMap as $sym => $abbr) {
        if (str_starts_with($rawName, $sym . ' ')) {
            $rest = preg_replace('/[^A-Za-z0-9 ]/', '', substr($rawName, strlen($sym) + 1));
            if ($rest !== '') {
                $identCandidates[] = '* ' . $abbr . ' ' . $rest;
            }
            $rawName = '';
            break;
        }
    }

    $cleanName = preg_replace("/[^A-Za-z0-9 \-\+\.]/", '', $rawName);
    $cleanCode = ($kind === 'dso') ? preg_replace("/[^A-Za-z0-9 \-\+\.]/", '', trim($code)) : '';
    if ($cleanCode !== '') {
        // Normalize "M42" -> "M 42" for SIMBAD ident format
        if (preg_match('/^M(\d{1,3})$/i', $cleanCode, $m)) {
            $identCandidates[] = 'M ' . $m[1];
        }
        $identCandidates[] = $cleanCode;
    }
    if ($cleanName !== '') {
        $identCandidates[] = 'NAME ' . $cleanName;
        $identCandidates[] = $cleanName;
    }
    if ($identCandidates) {
        $inList = implode(',', array_map(fn($s) => "'" . str_replace("'", "''", $s) . "'", array_unique($identCandidates)));
        $idQuery = "SELECT TOP 3 b.main_id, b.otype, b.sp_type, b.plx_value, b.rvz_radvel, b.ra, b.dec, f.V AS vmag " .
            "FROM basic AS b " .
            "JOIN ident AS i ON i.oidref = b.oid " .
            "LEFT JOIN allfluxes AS f ON f.oidref = b.oid " .
            "WHERE i.id IN ($inList)";
        $json = $runTap($idQuery);
    }

    // 2. Coordinate cone fallback (PHP picks brightest nearest star)
    if (!$json) {
        $radiusDeg = ($kind === 'dso') ? 0.1 : 0.04;
        $coneQuery = sprintf(
            "SELECT TOP 15 b.main_id, b.otype, b.sp_type, b.plx_value, b.rvz_radvel, b.ra, b.dec, f.V AS vmag " .
            "FROM basic AS b JOIN allfluxes AS f ON f.oidref = b.oid " .
            "WHERE f.V IS NOT NULL AND CONTAINS(POINT('ICRS', b.ra, b.dec), CIRCLE('ICRS', %.5f, %.5f, %.5f)) = 1",
            $ra,
            $dec,
            $radiusDeg
        );
        $json = $runTap($coneQuery);
    }
    if (!$json) {
        return null;
    }

    $cols = [];
    foreach (($json['metadata'] ?? []) as $col) {
        $cols[] = $col['name'] ?? '';
    }
    $rows = [];
    foreach ($json['data'] as $row) {
        if (!is_array($row)) continue;
        $rec = [];
        foreach ($cols as $i => $colName) {
            $rec[$colName] = $row[$i] ?? null;
        }
        $rows[] = $rec;
    }
    if (!$rows) {
        return null;
    }

    $best = $rows[0];
    $bestScore = INF;
    foreach ($rows as $r) {
        if (!is_numeric($r['ra'] ?? null) || !is_numeric($r['dec'] ?? null)) continue;
        $d = hypot(((float) $r['ra'] - $ra) * cos(deg2rad($dec)), (float) $r['dec'] - $dec);
        $vVal = $r['vmag'] ?? $r['V'] ?? null;
        $vMag = is_numeric($vVal) ? (float) $vVal : 18.0;
        $score = $d * 20.0 + $vMag;
        if ($score < $bestScore) {
            $bestScore = $score;
            $best = $r;
        }
    }

    $otypeLabels = [
        '*' => 'Star', '**' => 'Double / Multiple Star', 'V*' => 'Variable Star',
        'dS*' => 'Delta Scuti Variable', 'bC*' => 'Beta Cephei Variable', 'Ce*' => 'Cepheid Variable',
        'RR*' => 'RR Lyrae Variable', 'Mi*' => 'Mira Variable', 'EB*' => 'Eclipsing Binary',
        'SB*' => 'Spectroscopic Binary', 'PM*' => 'High Proper Motion Star', 'RG*' => 'Red Giant',
        'SG*' => 'Supergiant', 's*r' => 'Red Supergiant', 's*b' => 'Blue Supergiant',
        's*y' => 'Yellow Supergiant', 'AB*' => 'Asymptotic Giant Branch Star', 'WD*' => 'White Dwarf',
        'G' => 'Galaxy', 'GlC' => 'Globular Cluster', 'OpC' => 'Open Cluster',
        'Cl*' => 'Star Cluster', 'HII' => 'HII Emission Nebula', 'PN' => 'Planetary Nebula',
        'Neb' => 'Nebula', 'RNe' => 'Reflection Nebula', 'DNe' => 'Dark Nebula', 'SNR' => 'Supernova Remnant',
    ];
    $rawOtype = trim((string) ($best['otype'] ?? ''));
    $otypeLabel = $otypeLabels[$rawOtype] ?? $rawOtype;

    $mainId = trim(preg_replace('/\s+/', ' ', (string) ($best['main_id'] ?? '')));
    return [
        'main_id' => $mainId,
        'otype' => $otypeLabel,
        'sp_type' => trim((string) ($best['sp_type'] ?? '')),
        'plx' => $best['plx_value'] ?? null,
        'rv' => $best['rvz_radvel'] ?? null,
        'v_mag' => $best['vmag'] ?? $best['V'] ?? null,
        'url' => $mainId !== '' ? 'https://simbad.cfa.harvard.edu/simbad/sim-id?Ident=' . rawurlencode($mainId) : '',
    ];
}

function sky_fetch_cutout($ra, $dec, $fovDeg, $file, $wideField = false)
{
    if (is_file($file) && filesize($file) > 800) {
        return 'aladin';
    }

    // 1. Primary: CDS HiPS2FITS (Mellinger Optical for wide constellation fields, DSS2 Color for stars/DSOs)
    $hipsSurvey = $wideField ? 'CDS/P/Mellinger/color' : 'CDS/P/DSS2/color';
    $aladinUrl = 'https://alasky.cds.unistra.fr/hips-image-services/hips2fits?' . http_build_query([
        'hips' => $hipsSurvey,
        'ra' => sprintf('%.5f', $ra),
        'dec' => sprintf('%.5f', $dec),
        'fov' => sprintf('%.3f', $fovDeg),
        'width' => 480,
        'height' => 340,
        'format' => 'jpg',
    ]);
    [$code, $raw] = sky_http($aladinUrl, 12, null, 'image/jpeg,*/*');
    if ($code === 200 && strlen($raw) > 800 && substr($raw, 0, 2) === "\xFF\xD8") {
        file_put_contents($file, $raw);
        return 'aladin';
    }

    // 2. Fallback: NASA SkyView DSS2 Red
    $url = 'https://skyview.gsfc.nasa.gov/current/cgi/runquery.pl?' . http_build_query([
        'Survey' => 'DSS2 Red',
        'position' => sprintf('%.5f,%.5f', $ra, $dec),
        'coordinates' => 'J2000',
        'projection' => 'Tan',
        'pixels' => 360,
        'size' => sprintf('%.3f', $fovDeg),
        'Return' => 'JPEG',
    ]);
    [$code, $raw] = sky_http($url, 15, null, 'image/jpeg,*/*');
    if ($code === 200 && strlen($raw) > 800 && substr($raw, 0, 2) === "\xFF\xD8") {
        file_put_contents($file, $raw);
        return 'skyview';
    }
    return false;
}

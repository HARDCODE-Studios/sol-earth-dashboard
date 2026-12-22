<?php
$footerContext = $footerContext ?? 'dashboard';
$footerCardId = $footerCardId ?? '';
$footerCompact = in_array($footerContext, ['radio', 'aavso', 'constellation', 'world'], true);
$footerShowUpdate = in_array($footerContext, ['dashboard', 'cards', 'card'], true);

$footerSourceSets = [
    'dashboard' => [
        ['USGS', 'https://earthquake.usgs.gov'],
        ['NOAA SWPC', 'https://www.swpc.noaa.gov'],
        ['NASA DONKI', 'https://kauai.ccmc.gsfc.nasa.gov/DONKI/'],
        ['SOHO', 'https://soho.nascom.nasa.gov'],
        ['SDO/HMI', 'https://sdo.gsfc.nasa.gov'],
        ['Stanford JSOC', 'https://jsoc.stanford.edu'],
        ['NOAA CCOR-1', 'https://services.swpc.noaa.gov/products/ccor1/'],
        ['Helioviewer', 'https://helioviewer.org'],
        ['AAVSO', 'https://www.aavso.org'],
        ['ATel', 'https://www.astronomerstelegram.org'],
        ['COBS', 'https://cobs.si'],
        ['JPL Horizons', 'https://ssd.jpl.nasa.gov/horizons/'],
        ['Open-Meteo', 'https://open-meteo.com'],
        ['OpenStreetMap', 'https://www.openstreetmap.org/copyright'],
        ['Natural Earth', 'https://www.naturalearthdata.com'],
    ],
    'radio' => [
        ['NVSS', 'https://www.cv.nrao.edu/nvss/'],
        ['VLASS', 'https://science.nrao.edu/vlass'],
        ['DSS', 'https://archive.stsci.edu/dss/'],
        ['2MASS', 'https://irsa.ipac.caltech.edu/Missions/2mass.html'],
        ['WISE', 'https://wise.ssl.berkeley.edu/'],
        ['PanSTARRS', 'https://panstarrs.stsci.edu/'],
        ['NASA SkyView', 'https://skyview.gsfc.nasa.gov/'],
        ['NED', 'https://ned.ipac.caltech.edu/'],
        ['Roman WFI', 'https://mast.stsci.edu/search/#/roman'],
        ['Gaia DR4', 'https://www.cosmos.esa.int/web/gaia/dr4'],
        ['SIMBAD', 'https://simbad.cds.unistra.fr/simbad/'],
        ['Aladin Lite', 'https://aladin.cds.unistra.fr/AladinLite/'],
    ],
    'aavso' => [
        ['AAVSO', 'https://www.aavso.org'],
        ['VSP', 'https://apps.aavso.org/vsp/'],
        ['VSX', 'https://www.aavso.org/vsx/'],
        ['NASA SkyView', 'https://skyview.gsfc.nasa.gov/'],
        ['DSS', 'https://archive.stsci.edu/dss/'],
        ['2MASS', 'https://irsa.ipac.caltech.edu/Missions/2mass.html'],
        ['Aladin Lite', 'https://aladin.cds.unistra.fr/AladinLite/'],
    ],
    'constellation' => [
        ['Hipparcos / IAU', 'https://www.cosmos.esa.int/web/hipparcos'],
        ['NASA', 'https://www.nasa.gov'],
        ['SDO', 'https://sdo.gsfc.nasa.gov'],
        ['Solar System Scope', 'https://www.solarsystemscope.com/textures/'],
        ['Wikimedia Commons', 'https://commons.wikimedia.org'],
        ['SIMBAD', 'https://simbad.cds.unistra.fr/simbad/'],
        ['Aladin Lite', 'https://aladin.cds.unistra.fr/AladinLite/'],
        ['OpenStreetMap', 'https://www.openstreetmap.org/copyright'],
        ['JPL Horizons', 'https://ssd.jpl.nasa.gov/horizons/'],
    ],
    'world' => [
        ['Natural Earth', 'https://www.naturalearthdata.com'],
        ['OpenStreetMap', 'https://www.openstreetmap.org/copyright'],
        ['Wikimedia Commons', 'https://commons.wikimedia.org'],
    ],
];

$footerCardSources = [
    'summary' => ['USGS', 'NOAA SWPC', 'NASA DONKI'],
    'noaa-headlines' => ['NOAA SWPC'],
    'solar-events' => ['NOAA SWPC', 'NASA DONKI', 'Helioviewer'],
    'sun-daily' => ['NOAA SWPC', 'SDO/HMI', 'SOHO'],
    'soho-hmi' => ['SOHO', 'SDO/HMI', 'Stanford JSOC', 'NOAA SWPC', 'NOAA CCOR-1'],
    'earthquakes' => ['USGS'],
    'earthquake-map' => ['USGS', 'OpenStreetMap'],
    'weather-integration' => ['Open-Meteo', 'OpenStreetMap'],
    'aavso' => ['AAVSO'],
    'astronomers-telegram' => ['ATel'],
];

$allSources = [];
foreach ($footerSourceSets['dashboard'] as $source) {
    $allSources[$source[0]] = $source;
}

if (isset($footerSourceSets[$footerContext])) {
    $footerSources = $footerSourceSets[$footerContext];
} elseif ($footerContext === 'card' && isset($footerCardSources[$footerCardId])) {
    $footerSources = [];
    foreach ($footerCardSources[$footerCardId] as $label) {
        if (isset($allSources[$label])) {
            $footerSources[] = $allSources[$label];
        }
    }
} else {
    $footerSources = $footerSourceSets['dashboard'];
}

$footerNav = [];
if ($footerContext === 'dashboard') {
    $footerNav = [
        ['About & Docs', 'about.php'],
        ['All Tools', 'cards-index.php'],
        ['Status', 'status.php'],
    ];
} elseif ($footerContext === 'cards') {
    $footerNav = [
        ['Status', 'status.php'],
        ['Dashboard', 'index.php'],
    ];
} elseif ($footerContext === 'card') {
    $footerNav = [
        ['Status', 'status.php'],
        ['All Tools', 'cards-index.php'],
        ['Dashboard', 'index.php'],
    ];
} elseif ($footerContext === 'about') {
    $footerNav = [
        ['Dashboard', 'index.php'],
        ['All Tools', 'cards-index.php'],
        ['Docs', 'about.php'],
        ['llms.txt', 'llms.txt'],
        ['Status', 'status.php'],
    ];
} elseif ($footerContext === 'status') {
    $footerNav = [
        ['Dashboard', 'index.php'],
    ];
} else {
    $footerNav = [
        ['Status', 'status.php'],
        ['Dashboard', 'index.php'],
    ];
}

$footerClass = 'footer' . ($footerCompact ? ' footer-compact' : ' mt-3');
?>
<footer class="<?= htmlspecialchars($footerClass, ENT_QUOTES, 'UTF-8') ?>">
    <div class="container-fluid">
        <div class="footer-inner">
            <p class="footer-brand mb-0">
                Made by <a href="https://www.hardcode-studios.com" target="_blank" rel="noopener noreferrer">Hardcode Studios</a>
            </p>
            <?php if (!$footerCompact || in_array($footerContext, ['radio', 'aavso'], true)): ?>
            <button class="btn btn-sm btn-outline-primary footer-donate" id="btn-donate" type="button" title="Support this project">
                <i class="fas fa-heart" aria-hidden="true"></i> Donate
            </button>
            <?php endif; ?>
            <?php if ($footerSources): ?>
            <p class="footer-sources mb-0">
                <span class="footer-label">Sources</span>
                <?php foreach ($footerSources as $source): ?>
                    <a href="<?= htmlspecialchars($source[1], ENT_QUOTES, 'UTF-8') ?>" target="_blank" rel="noopener noreferrer"><?= htmlspecialchars($source[0], ENT_QUOTES, 'UTF-8') ?></a>
                <?php endforeach; ?>
            </p>
            <?php endif; ?>
            <p class="footer-meta mb-0">
                <?php if ($footerShowUpdate): ?>
                    <span class="footer-update">Last update <span id="last-update">-</span></span>
                <?php endif; ?>
                <?php if ($footerNav): ?>
                <span class="footer-nav">
                    <?php foreach ($footerNav as $nav): ?>
                        <a href="<?= htmlspecialchars($nav[1], ENT_QUOTES, 'UTF-8') ?>"><?= htmlspecialchars($nav[0], ENT_QUOTES, 'UTF-8') ?></a>
                    <?php endforeach; ?>
                </span>
                <?php endif; ?>
            </p>
        </div>
    </div>
</footer>

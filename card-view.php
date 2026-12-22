<?php
/**
 * Single Card View Page
 * Displays a single card in isolation for focused testing and development
 */

require_once __DIR__ . '/includes/functions.php';
require_once __DIR__ . '/includes/seo.php';

// Get card ID from query parameter
$requestedCard = isset($_GET['card']) ? (string)$_GET['card'] : null;
$cardId = $requestedCard !== null && $requestedCard !== '' ? $requestedCard : 'summary';

$retiredCards = [
    'space-weather-status',
    'impact-prediction',
    'solar-images',
    'timeline',
    'comet-atlas',
    'visible-comets',
    'scatter-chart',
    'bar-chart',
    'heatmap-chart',
    'swpc-products',
    'k-index-chart',
    'geomagnetic-storm-archive',
    'schumann-resonance',
    'sun-perspectives',
    'meteor-showers',
    'space-telescope-live',
    'astronomy-toolkit',
];

if (in_array($cardId, $retiredCards, true)) {
    http_response_code(410);
    $appName = htmlspecialchars((string)getConfig('app_name'), ENT_QUOTES, 'UTF-8');
    echo '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex, nofollow"><title>Tool offline - ' . $appName . '</title><link rel="icon" type="image/x-icon" href="favicon.ico"></head><body style="font-family: sans-serif; padding: 1.5rem;"><p>This tool is offline.</p><p><a href="cards-index.php">All Tools</a></p></body></html>';
    exit;
}

// Valid card IDs
$validCards = [
    'summary',
    'noaa-headlines',
    'soho-hmi',
    'solar-events',
    'earthquakes',
    'earthquake-map',
    'weather-integration',
    'sun-daily',
    'astronomers-telegram',
    'aavso'
];

// Validate card ID
$isInvalidCardRequest = ($requestedCard !== null && $requestedCard !== '' && !in_array($requestedCard, $validCards, true));
if (!in_array($cardId, $validCards, true)) {
    $cardId = 'summary';
}

// Get card metadata (including per-subpage SEO metadata)
$cardMetadata = [
    'summary' => [
        'title' => 'Latest Situation Summary',
        'seo_title' => 'Latest Space Weather & Earthquake Situation Summary',
        'description' => 'Live space weather and geophysical situation summary combining NOAA SWPC advisories, solar flare activity, and recent global USGS earthquakes.',
        'keywords' => 'space weather summary, solar activity overview, USGS earthquake summary, NOAA SWPC live status',
        'icon' => 'fa-bullhorn',
        'class' => 'text-warning',
    ],
    'noaa-headlines' => [
        'title' => 'NOAA Headline Alerts',
        'seo_title' => 'NOAA SWPC Headline Alerts & Advisories',
        'description' => 'Latest official NOAA Space Weather Prediction Center (SWPC) headline alerts, geomagnetic storm watches, radio blackouts, and solar advisories.',
        'keywords' => 'NOAA SWPC alerts, space weather headlines, geomagnetic storm watch, solar radiation alerts',
        'icon' => 'fa-newspaper',
        'class' => '',
    ],
    'soho-hmi' => [
        'title' => 'SOHO & HMI Images',
        'seo_title' => 'Live SOHO LASCO, EIT & Stanford SDO/HMI Solar Images',
        'description' => 'Latest near-real-time SOHO LASCO C2/C3 coronagraphs, SOHO EIT extreme ultraviolet images, and Stanford SDO/HMI magnetograms and intensitygrams.',
        'keywords' => 'SOHO LASCO C2 C3, SOHO EIT, SDO HMI magnetogram, HMI intensitygram, live solar images, sunspots',
        'icon' => 'fa-satellite',
        'class' => '',
    ],
    'solar-events' => [
        'title' => 'Recent Solar Events',
        'seo_title' => 'Recent Solar Flares, CMEs & Active Solar Events',
        'description' => 'Real-time log of recent X-class, M-class, and C-class solar flares, coronal mass ejections (CMEs), and active solar regions from NOAA SWPC and NASA DONKI.',
        'keywords' => 'solar flares today, CME tracker, coronal mass ejections, NASA DONKI, X-class flare, M-class flare',
        'icon' => 'fa-sun',
        'class' => '',
    ],
    'earthquakes' => [
        'title' => 'Recent Earthquakes',
        'seo_title' => 'Recent Global Earthquakes & Sun-Facing Seismic Feed',
        'description' => 'Live USGS global earthquake feed with magnitude, depth, coordinates, and sun-facing seismic alignment calculations.',
        'keywords' => 'recent earthquakes, USGS earthquake feed, live seismic monitor, sun-facing earthquakes',
        'icon' => 'fa-globe',
        'class' => '',
    ],
    'earthquake-map' => [
        'title' => 'Earthquake Map',
        'seo_title' => 'Interactive Global USGS Earthquake Map',
        'description' => 'Interactive worldwide USGS earthquake map with magnitude-coded markers, depth details, and sun-facing earthquake filtering.',
        'keywords' => 'earthquake map, live USGS seismic map, global earthquake tracker, interactive seismic map',
        'icon' => 'fa-map-marked-alt',
        'class' => '',
    ],
    'weather-integration' => [
        'title' => 'Local Weather',
        'seo_title' => 'Local Weather & Sky Observing Conditions',
        'description' => 'Current local weather conditions, temperature, wind, and sky visibility metrics tailored to your observing location.',
        'keywords' => 'local weather, observing conditions, sky visibility, astronomy weather',
        'icon' => 'fa-cloud-sun',
        'class' => '',
    ],
    'sun-daily' => [
        'title' => 'The Sun Daily',
        'seo_title' => 'The Sun Daily Synoptic Video & Solar Archive',
        'description' => 'Daily solar synoptic video, magnetogram overview, and historical solar activity viewer with date selector.',
        'keywords' => 'the sun daily, solar synoptic map, daily sun video, solar archive',
        'icon' => 'fa-sun',
        'class' => '',
    ],
    'astronomers-telegram' => [
        'title' => 'Astronomer\'s Telegram',
        'seo_title' => 'The Astronomer\'s Telegram Live Astronomical Feed',
        'description' => 'Latest astronomical transient reports, supernovae, novae, comets, and rapid space discoveries from The Astronomer\'s Telegram.',
        'keywords' => 'Astronomers Telegram, astronomical transients, supernovae alerts, astronomy news feed',
        'icon' => 'fa-satellite',
        'class' => '',
    ],
    'aavso' => [
        'title' => 'AAVSO',
        'seo_title' => 'AAVSO Variable Star Campaigns, Notices & Photometry',
        'description' => 'Active AAVSO variable-star observing campaigns, alert notices, and recent community photometry updates.',
        'keywords' => 'AAVSO campaigns, variable stars, AAVSO alert notices, photometry updates',
        'icon' => 'fa-star',
        'class' => '',
    ],
];

$cardInfo = $cardMetadata[$cardId];
$rawAppName = (string)(getConfig('app_name') ?? 'Sol-Earth Dashboard');
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <?php renderSeoHead([
        'title' => $cardInfo['seo_title'] . ' | ' . $rawAppName,
        'description' => $cardInfo['description'],
        'keywords' => $cardInfo['keywords'],
        'path' => 'card-view.php?card=' . $cardId,
        'robots' => $isInvalidCardRequest ? 'noindex, follow' : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
        'image' => $cardId === 'aavso' ? 'assets/images/seo/og-aavso-observer.png' : 'assets/images/seo/og-default.png',
        'image_alt' => $cardInfo['seo_title'] . ' on ' . $rawAppName,
        'schema_type' => 'WebPage',
        'breadcrumbs' => [
            ['name' => $rawAppName, 'path' => ''],
            ['name' => 'All Tools', 'path' => 'cards-index.php'],
            ['name' => $cardInfo['title'], 'path' => 'card-view.php?card=' . $cardId],
        ],
    ]); ?>
    
    <!-- Set theme immediately to prevent flash - MUST be before CSS -->
    <script>
        (function() {
            const savedTheme = localStorage.getItem('theme') || 'dark';
            document.documentElement.setAttribute('data-theme', savedTheme);
        })();
    </script>
    
    <style>
        /* Override card hiding for card-view page */
        body.card-view-page .card-wrapper[data-card-id] {
            display: block !important;
        }
    </style>
    
    <!-- Bootstrap 5 CSS -->
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">
    
    <!-- Font Awesome -->
    <link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css" rel="stylesheet">
    
    <!-- Bootstrap Icons -->
    <!-- Leaflet CSS -->
    <link href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" rel="stylesheet">
    
    <!-- Custom CSS -->
    <link href="assets/css/style.css?v=<?php echo filemtime(__DIR__ . '/assets/css/style.css'); ?>" rel="stylesheet">
    
    <!-- Viewer.js CSS -->
    <link href="https://cdn.jsdelivr.net/npm/viewerjs@1.11.6/dist/viewer.min.css" rel="stylesheet">
</head>
<body class="card-view-page">
    <!-- Header -->
    <header class="header">
        <div class="container-fluid">
            <div class="row align-items-center">
                <div class="col-md-4">
                    <h1 class="mb-0 d-flex align-items-center gap-2">
                        <img src="assets/images/Geophysics Dashboard Logo.png" alt="<?php echo htmlspecialchars(getConfig('app_name')); ?> Logo" height="24" style="display: inline-block;">
                        <?php echo htmlspecialchars(getConfig('app_name')); ?>
                    </h1>
                </div>
                <div class="col-md-8 text-end">
                    <div class="d-flex align-items-center justify-content-end gap-1 flex-nowrap navbar-buttons">
                        <a href="index.php" class="btn btn-outline-secondary">
                            <i class="fas fa-home"></i> Dashboard
                        </a>
                        <a href="cards-index.php" class="btn btn-outline-secondary" title="All Tools">
                            <i class="fas fa-th-large"></i> All Tools
                        </a>
                        <a href="about.php?tool=<?php echo urlencode($cardId); ?>" class="btn btn-outline-secondary" title="About this tool">
                            <i class="fas fa-circle-info"></i> About
                        </a>
                        <button class="btn btn-outline-warning" id="btn-whats-this" title="View Glossary">
                            <i class="fas fa-book"></i> Glossary
                        </button>
                        <button class="btn btn-outline-success btn-icon-only" id="btn-refresh-all" title="Refresh All Data">
                            <i class="fas fa-sync-alt"></i>
                        </button>
                        <button class="btn btn-outline-secondary" id="btn-theme-toggle" title="Toggle Theme">
                            <i class="fas fa-moon" id="theme-icon"></i>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    </header>

    <!-- External Links Bar (if needed for certain cards) -->
    <?php if (in_array($cardId, ['solar-images', 'soho-hmi'])): ?>
    <div class="external-links-bar">
        <!-- External links will be loaded here if needed -->
    </div>
    <?php endif; ?>

    <!-- Main Content -->
    <main class="container-fluid mt-2">
        <div class="row g-2">
            <div class="col-12 card-wrapper" data-card-id="<?php echo htmlspecialchars($cardId); ?>" data-card-width="col-12">
                <div class="card">
                    <?php
                    // Include card header based on card ID
                    if (file_exists('card-headers/' . $cardId . '.php')) {
                        // Start output buffering to modify the header content
                        ob_start();
                        include 'card-headers/' . $cardId . '.php';
                        $headerContent = ob_get_clean();
                        // Remove collapsed class to ensure card appears expanded
                        $headerContent = str_replace('collapsed', '', $headerContent);
                        // Update chevron to up arrow
                        $headerContent = str_replace('fa-chevron-down', 'fa-chevron-up', $headerContent);
                        echo $headerContent;
                    } else {
                        // Fallback header
                        echo '<div class="card-header collapsible d-flex justify-content-between align-items-center">';
                        echo '<h5 class="mb-0"><i class="fas fa-' . $cardInfo['icon'] . '"></i> ' . htmlspecialchars($cardInfo['title']) . '</h5>';
                        echo '<i class="fas fa-chevron-up collapse-arrow"></i>';
                        echo '</div>';
                    }
                    ?>
                    <div class="card-body" style="display: block !important;">
                        <?php 
                        // Check if card file exists before including
                        $cardFile = 'cards/' . $cardId . '.php';
                        if (file_exists($cardFile)) {
                            include $cardFile; 
                        } else {
                            echo '<div class="alert alert-warning">Card content file not found: ' . htmlspecialchars($cardFile) . '</div>';
                        }
                        ?>
                    </div>
                </div>
            </div>
        </div>
    </main>

    <!-- Flare Details Modal -->
    <div class="modal fade" id="flareDetailsModal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-xl">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title">
                        <i class="fas fa-sun"></i> Solar Flare Details
                    </h5>
                    <div class="d-flex align-items-center gap-2">
                        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                    </div>
                </div>
                <div class="modal-body" style="min-height: 500px;">
                    <div id="flareDetailsModalContent">
                        <!-- Content will be loaded dynamically -->
                    </div>
                </div>
            </div>
        </div>
    </div>

    <!-- Solar Event Modal (for event details) -->
    <div class="modal fade" id="solarEventModal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-xl">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title">
                        <i class="fas fa-sun"></i> Event Details
                    </h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                </div>
                <div class="modal-body" style="min-height: 500px;">
                    <div id="solarEventModalContent">
                        <!-- Content will be loaded dynamically -->
                    </div>
                </div>
            </div>
        </div>
    </div>

    <!-- Solar Image Modal -->
    <div class="modal fade" id="solarImageModal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-lg">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title" id="solarImageModalTitle">
                        <i class="fas fa-image"></i> Solar Image
                    </h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                </div>
                <div class="modal-body text-center" id="solarImageModalBody" style="min-height: 400px; display: flex; align-items: center; justify-content: center;">
                    <!-- Content will be loaded dynamically -->
                </div>
            </div>
        </div>
    </div>

    <!-- Storm Levels Modal -->
    <div class="modal fade" id="stormLevelsModal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-lg">
            <div class="modal-content" style="margin: 0; padding: 0;">
                <div class="modal-header border-0" style="padding: 1rem;">
                    <h5 class="modal-title">
                        <i class="fas fa-chart-bar"></i> Geomagnetic Storm Levels
                    </h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                </div>
                <div class="modal-body" style="padding: 0; margin: 0;">
                    <canvas id="stormLevelsChart" style="max-height: 400px;"></canvas>
                    <div id="stormLevelsExplanations" style="padding: 1.5rem; margin: 0;"></div>
                </div>
            </div>
        </div>
    </div>

    <!-- Intensity Guide Modal -->
    <div class="modal fade" id="intensityGuideModal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-lg">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title">
                        <i class="fas fa-info-circle"></i> Intensity Scale Guide
                    </h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                </div>
                <div class="modal-body">
                    <div class="row">
                        <div class="col-12 mb-4">
                            <h6 class="mb-3"><span class="glossary-term-highlight" data-glossary-key="flare_intensity">Solar Flare Classification</span></h6>
                            <div style="position: relative; height: 300px; width: 100%;">
                                <canvas id="flareIntensityChart"></canvas>
                            </div>
                            <div class="mt-3">
                                <p class="small text-muted mb-2">
                                    <strong>Flare Classification:</strong> Each class (A, B, C, M, X) represents a 10× increase in X-ray flux. 
                                    Subdivisions 1-9 further categorize intensity within each class (e.g., M5.2 is stronger than M1.0 but weaker than M9.9). 
                                    Hover over the bars for detailed descriptions and examples.
                                </p>
                            </div>
                        </div>
                        <div class="col-12">
                            <h6 class="mb-3"><span class="glossary-term-highlight" data-glossary-key="kp_index">Kp Index Scale</span></h6>
                            <div style="position: relative; height: 300px; width: 100%;">
                                <canvas id="kpIndexChart"></canvas>
                            </div>
                            <div class="mt-3">
                                <p class="small text-muted mb-2">
                                    <strong>Kp Index:</strong> Measures geomagnetic activity on a scale from 0 (quiet) to 9 (extreme storm). 
                                    Higher values indicate stronger geomagnetic storms that can affect power grids, satellite operations, 
                                    GPS navigation, and radio communications. Aurora visibility increases at lower latitudes as Kp increases. 
                                    Hover over the bars for detailed descriptions and effects.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>

    <!-- Magnitude Scales Modal -->
    <div class="modal fade" id="magnitudeScalesModal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-xl">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title">
                        <i class="fas fa-info-circle"></i> Earthquake Magnitude Scales Guide
                    </h5>
                    <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                </div>
                <div class="modal-body">
                    <div class="row">
                        <div class="col-12 mb-4">
                            <h6 class="mb-3"><span class="glossary-term-highlight" data-glossary-key="richter_scale">Richter Magnitude Scale</span></h6>
                            <div id="magnitude-scales-table-container"></div>
                            <div class="mt-3">
                                <p class="small text-muted mb-2">
                                    <strong>Magnitude Scale:</strong> The Richter scale measures earthquake magnitude logarithmically. 
                                    Each whole number increase represents approximately a 10× increase in amplitude and about 32× more energy released. 
                                    <span class="glossary-term-highlight" data-glossary-key="moment_magnitude">Modern measurements use the Moment Magnitude Scale (Mw)</span>, 
                                    which is more accurate for larger earthquakes.
                                </p>
                            </div>
                        </div>
                        <div class="col-12">
                            <h6 class="mb-3">Magnitude Categories & Effects</h6>
                            <div id="magnitude-effects-table-container"></div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>

    <!-- Glossary Modal -->
    <div class="modal fade" id="glossaryModal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-fullscreen">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title">
                        <i class="fas fa-book"></i> Glossary
                    </h5>
                    <div class="d-flex align-items-center gap-2">
                        <button type="button" class="btn btn-sm btn-light" id="glossary-layout-toggle" title="Toggle Layout">
                            <i class="fas fa-th" id="glossary-layout-icon"></i>
                        </button>
                        <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal" aria-label="Close"></button>
                    </div>
                </div>
                <div class="modal-body p-0">
                    <div class="row g-0 h-100">
                        <!-- Sidebar -->
                        <div class="glossary-sidebar">
                            <div class="p-2">
                                <div class="mb-2">
                                    <input type="text" class="form-control form-control-sm" id="glossary-search" placeholder="Search terms...">
                                </div>
                                <div id="glossary-sidebar-nav" style="max-height: calc(100vh - 120px); overflow-y: auto;">
                                    <!-- Sidebar navigation will be loaded here -->
                                </div>
                            </div>
                        </div>
                        <!-- Content -->
                        <div class="glossary-content-wrapper">
                            <div id="glossary-content" style="max-height: calc(100vh - 80px); overflow-y: auto; padding: 0.75rem;">
                                <!-- Glossary terms will be loaded here -->
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>

    <!-- Lightbox Modal -->
    <div class="modal fade" id="lightboxModal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-fullscreen">
            <div class="modal-content" style="background-color: #000;">
                <div class="modal-header border-0" style="background-color: #000;">
                    <h5 class="modal-title text-white" id="lightboxTitle">Solar Event</h5>
                    <button type="button" class="btn-close btn-close-white" data-bs-dismiss="modal" aria-label="Close"></button>
                </div>
                <div class="modal-body d-flex align-items-center justify-content-center" style="min-height: 80vh; overflow: hidden;">
                    <div id="lightbox-content" class="text-center" style="width: 100%; height: 100%; position: relative; display: flex; align-items: center; justify-content: center;">
                        <div id="lightbox-loader" class="lightbox-loader" role="status" aria-live="polite" aria-busy="true">
                            <div class="loader-inner">
                                <div class="spinner-border text-light" role="presentation"></div>
                                <span class="loader-text mt-3 d-block text-light" style="opacity: 0.75;">Loading image…</span>
                            </div>
                        </div>
                        <img id="lightbox-image" src="" alt="" style="max-width: none; max-height: none; cursor: move; user-select: none;">
                        <div id="lightbox-slider" style="display: none; position: absolute; bottom: 20px; left: 50%; transform: translateX(-50%); width: 90%; z-index: 10;">
                            <!-- Slider content will be loaded dynamically -->
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>

    <?php $footerContext = 'card'; $footerCardId = $cardId; include __DIR__ . '/includes/footer.php'; ?>

    <!-- Chart.js -->
    <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/chartjs-adapter-date-fns@3.0.0/dist/chartjs-adapter-date-fns.bundle.min.js"></script>
    
    <!-- jQuery -->
    <script src="https://code.jquery.com/jquery-3.7.0.min.js"></script>
    
    <!-- Bootstrap JS -->
    <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/js/bootstrap.bundle.min.js"></script>
    
    <!-- SortableJS -->
    <script src="https://cdn.jsdelivr.net/npm/sortablejs@1.15.0/Sortable.min.js"></script>
    
    <!-- Leaflet -->
    <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
    
    <!-- Three.js for 3D Globe (ES Modules) -->
    <script type="importmap">
    {
        "imports": {
            "three": "https://cdn.jsdelivr.net/npm/three@0.150.0/build/three.module.js",
            "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.150.0/examples/jsm/"
        }
    }
    </script>
    <script type="module">
        import * as THREE from 'three';
        import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
        window.THREE = THREE;
        // Store OrbitControls separately since THREE.OrbitControls is read-only
        window.OrbitControls = OrbitControls;
    </script>
    
    <!-- Globe.gl for Alternative Globe Mode -->
    <script src="https://unpkg.com/globe.gl@2.45.0/dist/globe.gl.min.js"></script>
    
    <!-- Viewer.js -->
    <script src="https://cdn.jsdelivr.net/npm/viewerjs@1.11.6/dist/viewer.min.js"></script>
    
    <!-- libgif -->
    <script src="assets/js/vendor/libgif.js"></script>
    
    <!-- Component JS Files -->
    <script src="assets/js/components/noaa-headlines.js?v=<?php echo filemtime('assets/js/components/noaa-headlines.js'); ?>"></script>
    <script src="assets/js/components/astronomers-telegram.js?v=<?php echo filemtime('assets/js/components/astronomers-telegram.js'); ?>"></script>
    <script src="assets/js/components/aavso.js?v=<?php echo filemtime('assets/js/components/aavso.js'); ?>"></script>
    <script src="assets/js/components/earthquakes.js?v=<?php echo filemtime('assets/js/components/earthquakes.js'); ?>"></script>
    <script src="assets/js/components/solar-events.js?v=<?php echo filemtime('assets/js/components/solar-events.js'); ?>"></script>
    <script src="assets/js/components/soho-hmi.js?v=<?php echo filemtime('assets/js/components/soho-hmi.js'); ?>"></script>
    <script src="assets/js/components/map.js?v=<?php echo filemtime('assets/js/components/map.js'); ?>"></script>
    <script src="assets/js/components/summary.js?v=<?php echo filemtime('assets/js/components/summary.js'); ?>"></script>
    <script src="assets/js/components/glossary.js?v=<?php echo filemtime('assets/js/components/glossary.js'); ?>"></script>
    <script src="assets/js/components/weather-integration.js?v=<?php echo filemtime('assets/js/components/weather-integration.js'); ?>"></script>
    <script src="assets/js/components/sun-daily.js?v=<?php echo filemtime('assets/js/components/sun-daily.js'); ?>"></script>
    
    <!-- Dashboard JS -->
    <script src="assets/js/dashboard.js?v=<?php echo filemtime('assets/js/dashboard.js'); ?>"></script>
    <script src="assets/js/donate.js?v=<?php echo filemtime('assets/js/donate.js'); ?>"></script>
    
    <script>
        // Initialize currentDateRange for card-view (needed for solar events loading)
        // Format: YYYY-MM-DD for start, YYYY-MM-DD HH:MM:SS for end (include current time)
        const now = new Date();
        const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        window.currentDateRange = {
            start: sevenDaysAgo.toISOString().split('T')[0],
            end: now.toISOString().split('T')[0] + ' ' + now.toTimeString().split(' ')[0]  // Include current time
        };
        
        // Auto-load card content on page load
        $(document).ready(function() {
            const cardId = '<?php echo $cardId; ?>';
            console.log('Card view page loaded for card:', cardId);
            
            // Ensure card body is visible
            const $card = $('[data-card-id="' + cardId + '"]');
            const $cardBody = $card.find('.card-body');
            
            // Force card body to be visible
            $cardBody.css('display', 'block').removeClass('collapse');
            
            // Function to load card content using dashboard.js loadCardContent
            function loadCardContentNow() {
                // Wait for dashboard.js to be fully loaded
                let attempts = 0;
                const maxAttempts = 50; // Wait up to 5 seconds (50 * 100ms)
                
                const tryLoad = function() {
                    attempts++;
                    
                    // Use loadCardContent from dashboard.js
                    if (typeof window.loadCardContent === 'function') {
                        console.log('Loading card content for:', cardId);
                        const $card = $('[data-card-id="' + cardId + '"]');
                        
                        // Reset loaded state to force reload in card-view mode
                        if (typeof window.cardLoadedState !== 'undefined') {
                            window.cardLoadedState = window.cardLoadedState || {};
                            window.cardLoadedState[cardId] = false;
                        }
                        
                        window.loadCardContent(cardId, $card);
                    } else if (attempts < maxAttempts) {
                        // Keep trying if loadCardContent isn't available yet
                        setTimeout(tryLoad, 100);
                    } else {
                        console.error('Failed to load card content - loadCardContent function not available after', maxAttempts * 100, 'ms');
                    }
                };
                
                // Start trying to load
                tryLoad();
            }
            
            // Wait a bit for dashboard.js to start loading, then try to load content
            setTimeout(loadCardContentNow, 200);
            
            // Refresh button handler for card-view page
            $('#btn-refresh-all').on('click', function() {
                const $btn = $(this);
                const $icon = $btn.find('i');
                $btn.prop('disabled', true);
                $icon.addClass('fa-spin');
                
                // Reset loaded state to force reload
                if (typeof window.cardLoadedState !== 'undefined') {
                    window.cardLoadedState[cardId] = false;
                }
                
                // Reload card content
                if (typeof window.loadCardContent === 'function') {
                    const $card = $('[data-card-id="' + cardId + '"]');
                    window.loadCardContent(cardId, $card);
                }
                
                // Re-enable button after a delay
                setTimeout(() => {
                    $btn.prop('disabled', false);
                    $icon.removeClass('fa-spin');
                }, 2000);
            });
        });
        
        // Update last update time
        $(document).ready(function() {
            $('#last-update').text(new Date().toLocaleString());
        });
    </script>
</body>
</html>


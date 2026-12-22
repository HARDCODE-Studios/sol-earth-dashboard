<?php
require_once __DIR__ . '/includes/functions.php';
require_once __DIR__ . '/includes/seo.php';
$appName = (string)(getConfig('app_name') ?? 'Sol-Earth Dashboard');
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <?php renderSeoHead([
        'title' => $appName . ' | Live Space Weather, Solar & Earthquake Monitor',
        'description' => 'Live space weather, solar flares, SOHO and SDO/HMI imagery, USGS earthquakes, NOAA SWPC alerts, Sky Chart, World Atlas, and sky tools.',
        'keywords' => 'space weather dashboard, solar flares, SOHO LASCO, SDO HMI, NOAA SWPC alerts, USGS earthquakes, sun-facing earthquakes, constellation map, world atlas, radio galaxy explorer, AAVSO observer',
        'path' => '',
        'image' => 'assets/images/seo/og-default.png',
        'image_alt' => $appName . ' - Live Space Weather, Solar & Earthquake Monitor',
        'schema_type' => 'WebApplication',
        'application_category' => 'ScienceApplication',
        'features' => [
            'Real-time NOAA SWPC space weather alerts and solar flare tracking',
            'SOHO LASCO and Stanford SDO/HMI live solar imagery',
            'USGS global earthquake monitoring with interactive map and sun-facing analysis',
            'Interactive live Sky Chart with mobile gyroscope aiming',
            'Interactive 2D and 3D World Atlas with geography quiz modes',
            'Radio Galaxy Explorer with Roman WFI, Gaia DR4, NVSS, and VLASS sky surveys',
            'AAVSO Variable Star Observer visual photometry notebook',
        ],
    ]); ?>
    
    <!-- Set theme immediately to prevent flash - MUST be before CSS -->
    <script>
        (function() {
            const savedTheme = localStorage.getItem('theme') || 'dark';
            document.documentElement.setAttribute('data-theme', savedTheme);
        })();
    </script>
    
    <!-- Bootstrap 5 CSS -->
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">
    
    <!-- FontAwesome Icons -->
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    
    <!-- Leaflet CSS for Map -->
    <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
    
    <!-- Custom CSS -->
    <link rel="stylesheet" href="assets/css/style.css?v=<?php echo filemtime(__DIR__ . '/assets/css/style.css'); ?>">
</head>
<body>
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
                        <button class="btn btn-outline-secondary" id="btn-toggle-cards" title="Toggle Card Visibility">
                            <i class="fas fa-th"></i> Options
                        </button>
                        <a href="cards-index.php" class="btn btn-outline-secondary" title="All Tools">
                            <i class="fas fa-th-large"></i> All Tools
                        </a>
                        <a href="about.php" class="btn btn-outline-secondary" title="About & Tool Guides">
                            <i class="fas fa-circle-info"></i> Docs
                        </a>
                        <button class="btn btn-outline-warning" id="btn-whats-this" title="View Glossary">
                            <i class="fas fa-book"></i> Glossary
                        </button>
                        <button class="btn btn-outline-secondary" id="btn-theme-toggle" title="Toggle Theme">
                            <i class="fas fa-moon" id="theme-icon"></i>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    </header>

    <!-- Card Visibility Control Panel -->
    <div id="card-visibility-panel" class="card-visibility-panel" style="display: none;">
        <div class="container-fluid">
            <div class="card-visibility-header">
                <h6 class="mb-0">Card Visibility</h6>
                <button class="btn-close btn-close-sm" id="btn-close-card-visibility" aria-label="Close"></button>
            </div>
            <div class="card-visibility-body" id="card-visibility-list">
                <!-- Card checkboxes will be populated here -->
            </div>
        </div>
    </div>

    <!-- External Links Bar -->
    <div class="external-links-bar">
        <div class="container-fluid">
            <div class="d-flex flex-wrap align-items-center gap-2 py-2">
                <a href="https://theskylive.com/3dsolarsystem" target="_blank" rel="noopener noreferrer" class="external-link-btn" title="3D Solar System Viewer">
                    <img src="https://www.google.com/s2/favicons?domain=theskylive.com&sz=16" alt="" class="external-link-icon">
                    <span>3D Solar</span>
                </a>
                <a href="https://theskylive.com/3dsolarsystem?objs=asteroids" target="_blank" rel="noopener noreferrer" class="external-link-btn" title="Asteroid Tracker">
                    <img src="https://www.google.com/s2/favicons?domain=theskylive.com&sz=16" alt="" class="external-link-icon">
                    <span>Asteroids</span>
                </a>
                <a href="https://stellarium-web.org/" target="_blank" rel="noopener noreferrer" class="external-link-btn" title="Stellarium Web">
                    <img src="https://www.google.com/s2/favicons?domain=stellarium-web.org&sz=16" alt="" class="external-link-icon">
                    <span>Stellarium</span>
                </a>
                <a href="https://eyes.nasa.gov/apps/solar-system/#/" target="_blank" rel="noopener noreferrer" class="external-link-btn" title="NASA Eyes on the Solar System">
                    <img src="https://www.google.com/s2/favicons?domain=nasa.gov&sz=16" alt="" class="external-link-icon">
                    <span>NASA Eyes</span>
                </a>
                <a href="https://helioviewer.org/" target="_blank" rel="noopener noreferrer" class="external-link-btn" title="Helioviewer">
                    <img src="https://www.google.com/s2/favicons?domain=helioviewer.org&sz=16" alt="" class="external-link-icon">
                    <span>Helioviewer</span>
                </a>
                <a href="https://cruiser.lmsal.com/" target="_blank" rel="noopener noreferrer" class="external-link-btn" title="Cruiser - SDO Data Viewer">
                    <img src="https://www.google.com/s2/favicons?domain=lmsal.com&sz=16" alt="" class="external-link-icon">
                    <span>Cruiser</span>
                </a>
                <a href="https://earthquake.usgs.gov/earthquakes/map/" target="_blank" rel="noopener noreferrer" class="external-link-btn" title="USGS Earthquake Map">
                    <img src="https://www.google.com/s2/favicons?domain=usgs.gov&sz=16" alt="" class="external-link-icon">
                    <span>USGS Map</span>
                </a>
                <a href="https://cobs.si/" target="_blank" rel="noopener noreferrer" class="external-link-btn" title="COBS - Comet Observation Database">
                    <img src="https://www.google.com/s2/favicons?domain=cobs.si&sz=16" alt="" class="external-link-icon">
                    <span>COBS</span>
                </a>
            </div>
        </div>
    </div>

    <!-- Main Content -->
    <main class="container-fluid mt-2">
        <!-- Cards Container - All cards in one dynamic container -->
        <div class="row g-2" id="cards-container">
            <div class="col-12 col-md-6 card-wrapper" data-card-id="summary" data-card-width="col-md-6">
                <div class="card summary-card">
                    <div class="card-header collapsible collapsed d-flex flex-wrap justify-content-between align-items-center gap-2">
                        <div class="d-flex align-items-center gap-2">
                            <i class="fas fa-bullhorn text-warning"></i>
                            <h5 class="mb-0">Latest Situation Summary</h5>
                            <span class="badge bg-secondary" id="summary-window-label">--</span>
                        </div>
                        <div class="d-flex align-items-center gap-2">
                            <div class="btn-group btn-group-sm" role="group" id="summary-mode-buttons">
                                <button type="button" class="btn btn-outline-secondary" data-mode="daily">24h</button>
                                <button type="button" class="btn btn-outline-secondary" data-mode="72h">72h</button>
                                <button type="button" class="btn btn-outline-secondary" data-mode="weekly">7d</button>
                            </div>
                            <button class="btn btn-sm btn-outline-secondary card-width-toggle" title="Toggle Width" type="button">
                                <i class="fas fa-arrows-alt-h"></i>
                            </button>
                            <i class="fas fa-chevron-down collapse-arrow"></i>
                        </div>
                    </div>
                    <div class="card-body collapse">
                        <p class="summary-text mb-2" id="summary-text" hidden></p>
                        <?php include 'cards/summary.php'; ?>
                    </div>
                </div>
            </div>
            <div class="col-12 col-md-6 card-wrapper" data-card-id="noaa-headlines" data-card-width="col-md-6">
                <div class="card">
                    <div class="card-header collapsible collapsed d-flex justify-content-between align-items-center">
                        <h5 class="mb-0">
                            <i class="fas fa-newspaper"></i> NOAA Headline Alerts
                        </h5>
                        <div class="d-flex align-items-center gap-2">
                            <small class="text-muted">Latest featured advisories from SWPC</small>
                            <button class="btn btn-sm btn-outline-secondary card-width-toggle" title="Toggle Width" type="button">
                                <i class="fas fa-arrows-alt-h"></i>
                            </button>
                            <i class="fas fa-chevron-down collapse-arrow"></i>
                        </div>
                    </div>
                    <div class="card-body collapse">
                        <?php include 'cards/noaa-headlines.php'; ?>
                    </div>
                </div>
            </div>
            
            
            
            <div class="col-12 card-wrapper" data-card-id="sun-daily" data-card-width="col-12">
                <div class="card">
                    <?php include 'card-headers/sun-daily.php'; ?>
                    <div class="card-body collapse">
                        <?php include 'cards/sun-daily.php'; ?>
                    </div>
                </div>
            </div>

            <div class="col-12 card-wrapper" data-card-id="soho-hmi" data-card-width="col-12">
                <div class="card">
                    <?php include 'card-headers/soho-hmi.php'; ?>
                    <div class="card-body collapse p-0">
                        <?php include 'cards/soho-hmi.php'; ?>
                    </div>
                </div>
            </div>

            <div class="col-12 card-wrapper" data-card-id="radio-galaxy" data-card-width="col-12">
                <div class="card radio-galaxy-link-card">
                    <div class="d-flex align-items-stretch">
                        <div class="card-header collapsible radio-galaxy-grip" title="Drag to reorder">
                            <i class="fas fa-grip-vertical" aria-hidden="true"></i>
                        </div>
                        <a href="radio-galaxy-explorer.php" class="radio-galaxy-link">
                            <div class="card-header d-flex justify-content-between align-items-center gap-2">
                                <h5 class="mb-0">
                                    <i class="fas fa-satellite-dish"></i> Radio Galaxy Explorer
                                </h5>
                                <span class="text-muted small text-end">Optical and radio at the same sky position <i class="fas fa-arrow-right"></i></span>
                            </div>
                        </a>
                    </div>
                </div>
            </div>

            <div class="col-12 card-wrapper" data-card-id="constellation-map" data-card-width="col-12">
                <div class="card radio-galaxy-link-card">
                    <div class="d-flex align-items-stretch">
                        <div class="card-header collapsible radio-galaxy-grip" title="Drag to reorder">
                            <i class="fas fa-grip-vertical" aria-hidden="true"></i>
                        </div>
                        <a href="constellation-map.php" class="radio-galaxy-link">
                            <div class="card-header d-flex justify-content-between align-items-center gap-2">
                                <h5 class="mb-0">
                                    <i class="fas fa-compass"></i> Sky Chart
                                </h5>
                                <span class="text-muted small text-end">Live local night sky with mobile gyro aim and seasonal explorer <i class="fas fa-arrow-right"></i></span>
                            </div>
                        </a>
                    </div>
                </div>
            </div>

            <div class="col-12 card-wrapper" data-card-id="world-atlas" data-card-width="col-12">
                <div class="card radio-galaxy-link-card">
                    <div class="d-flex align-items-stretch">
                        <div class="card-header collapsible radio-galaxy-grip" title="Drag to reorder">
                            <i class="fas fa-grip-vertical" aria-hidden="true"></i>
                        </div>
                        <a href="world-map.php" class="radio-galaxy-link">
                            <div class="card-header d-flex justify-content-between align-items-center gap-2">
                                <h5 class="mb-0">
                                    <i class="fas fa-globe-africa"></i> World Atlas
                                </h5>
                                <span class="text-muted small text-end">2D &amp; 3D Earth map with countries, cities, flags, rivers, peaks, volcanoes &amp; quiz <i class="fas fa-arrow-right"></i></span>
                            </div>
                        </a>
                    </div>
                </div>
            </div>
            
            <div class="col-12 col-md-6 card-wrapper" data-card-id="solar-events" data-card-width="col-md-6">
                <div class="card">
                    <?php include 'card-headers/solar-events.php'; ?>
                    <div class="card-body collapse p-0">
                        <?php include 'cards/solar-events.php'; ?>
                    </div>
                </div>
            </div>
            <div class="col-12 col-md-6 card-wrapper" data-card-id="earthquakes" data-card-width="col-md-6">
                <div class="card">
                    <?php include 'card-headers/earthquakes.php'; ?>
                    <div class="card-body collapse p-0">
                        <?php include 'cards/earthquakes.php'; ?>
                    </div>
                </div>
            </div>
            <div class="col-12 card-wrapper" data-card-id="earthquake-map" data-card-width="col-12">
                <div class="card">
                    <?php include 'card-headers/earthquake-map.php'; ?>
                    <div class="card-body collapse p-0">
                        <?php include 'cards/earthquake-map.php'; ?>
                    </div>
                </div>
            </div>
            
            
            
            
            
            
            <!-- SWPC Products & Animations Card -->
            
            
            <!-- Planetary K-Index Chart Card -->
            
            
            <!-- Geomagnetic Storm Archive Card -->
            
            
            <!-- Schumann Resonance Card -->
            
            
            <!-- Sun Perspectives Card -->
            
            
            <!-- Weather Integration Card -->
            <div class="col-12 col-md-6 card-wrapper" data-card-id="weather-integration" data-card-width="col-md-6">
                <div class="card">
                    <?php include 'card-headers/weather-integration.php'; ?>
                    <div class="card-body collapse">
                        <?php include 'cards/weather-integration.php'; ?>
                    </div>
                </div>
            </div>
            
            <!-- Meteor Showers Card -->
            
            
            <!-- Space Telescope Live Card -->
            
            
            <!-- Astronomy Toolkit Card -->
            
            
            <!-- AAVSO Card -->
            <div class="col-12 card-wrapper" data-card-id="aavso" data-card-width="col-12">
                <div class="card">
                    <?php include 'card-headers/aavso.php'; ?>
                    <div class="card-body collapse">
                        <?php include 'cards/aavso.php'; ?>
                    </div>
                </div>
            </div>

            <!-- Astronomer's Telegram Card -->
            <div class="col-12 card-wrapper" data-card-id="astronomers-telegram" data-card-width="col-12">
                <div class="card">
                    <?php include 'card-headers/astronomers-telegram.php'; ?>
                    <div class="card-body collapse">
                        <?php include 'cards/astronomers-telegram.php'; ?>
                    </div>
                </div>
            </div>
        </div>
    </main>

    <?php $footerContext = 'dashboard'; include __DIR__ . '/includes/footer.php'; ?>

    <!-- jQuery -->
    <script src="https://code.jquery.com/jquery-3.7.0.min.js"></script>
    
    <!-- Bootstrap 5 JS -->
    <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/js/bootstrap.bundle.min.js"></script>
    
    <!-- SortableJS for drag and drop -->
    <script src="https://cdn.jsdelivr.net/npm/sortablejs@1.15.0/Sortable.min.js"></script>
    
    <!-- Leaflet JS for Map -->
    <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
    
    <!-- Three.js for 3D Globe -->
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
    
    <!-- Viewer.js for smooth image zooming -->
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/viewerjs@1.11.6/dist/viewer.min.css">
    <script src="https://cdn.jsdelivr.net/npm/viewerjs@1.11.6/dist/viewer.min.js"></script>
    
    <!-- libgif.js for GIF frame control in lightbox -->
    <script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/chartjs-adapter-date-fns@3.0.0/dist/chartjs-adapter-date-fns.bundle.min.js"></script>
    <script src="assets/js/vendor/libgif.js"></script>
    
    <!-- Component JS Files -->
    <script src="assets/js/components/noaa-headlines.js?v=<?php echo filemtime(__DIR__ . '/assets/js/components/noaa-headlines.js'); ?>"></script>
    <script src="assets/js/components/earthquakes.js?v=<?php echo filemtime(__DIR__ . '/assets/js/components/earthquakes.js'); ?>"></script>
    <script src="assets/js/components/solar-events.js?v=<?php echo filemtime(__DIR__ . '/assets/js/components/solar-events.js'); ?>"></script>
    <script src="assets/js/components/soho-hmi.js?v=<?php echo filemtime(__DIR__ . '/assets/js/components/soho-hmi.js'); ?>"></script>
    <script src="assets/js/components/map.js?v=<?php echo filemtime(__DIR__ . '/assets/js/components/map.js'); ?>"></script>
    <script src="assets/js/components/summary.js?v=<?php echo filemtime(__DIR__ . '/assets/js/components/summary.js'); ?>"></script>
    <script src="assets/js/components/glossary.js?v=<?php echo filemtime(__DIR__ . '/assets/js/components/glossary.js'); ?>"></script>
    <script src="assets/js/components/weather-integration.js?v=<?php echo filemtime(__DIR__ . '/assets/js/components/weather-integration.js'); ?>"></script>
    <script src="assets/js/components/sun-daily.js?v=<?php echo filemtime(__DIR__ . '/assets/js/components/sun-daily.js'); ?>"></script>
    <script src="assets/js/components/astronomers-telegram.js?v=<?php echo filemtime(__DIR__ . '/assets/js/components/astronomers-telegram.js'); ?>"></script>
    <script src="assets/js/components/aavso.js?v=<?php echo filemtime(__DIR__ . '/assets/js/components/aavso.js'); ?>"></script>
    
    <!-- Custom JS -->
    <script src="assets/js/dashboard.js?v=<?php echo filemtime(__DIR__ . '/assets/js/dashboard.js'); ?>"></script>
    <script src="assets/js/donate.js?v=<?php echo filemtime(__DIR__ . '/assets/js/donate.js'); ?>"></script>
    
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

    <!-- Solar Event Modal (Split View) -->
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

    <div class="modal fade" id="solarEventModal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-xl">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title">
                        <i class="fas fa-sun"></i> Solar Event Details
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

    <!-- USGS Earthquake Map Modal -->
    <div class="modal fade" id="usgsMapModal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-fullscreen">
            <div class="modal-content">
                <div class="modal-header">
                    <h5 class="modal-title">
                        <i class="fas fa-map"></i> USGS Earthquake Map
                    </h5>
                    <div>
                        <button class="btn btn-sm btn-outline-secondary" id="btn-toggle-fullscreen" title="Toggle Fullscreen">
                            <i class="fas fa-expand"></i>
                        </button>
                        <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                    </div>
                </div>
                <div class="modal-body p-0">
                    <iframe id="usgs-map-iframe" src="https://earthquake.usgs.gov/earthquakes/map/" frameborder="0" style="width: 100%; height: calc(100vh - 120px);"></iframe>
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
                            <div class="d-flex justify-content-between align-items-center mb-3">
                                <button class="btn btn-outline-light" id="slider-prev"><i class="fas fa-chevron-left"></i></button>
                                <span class="text-white" id="slider-counter">1 / 1</span>
                                <button class="btn btn-outline-light" id="slider-next"><i class="fas fa-chevron-right"></i></button>
                            </div>
                            <input type="range" class="form-range" id="slider-range" min="0" max="0" value="0" style="width: 100%;">
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</body>
</html>


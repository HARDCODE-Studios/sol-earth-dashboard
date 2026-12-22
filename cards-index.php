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
        'title' => 'All Tools & Interactive Sky Apps | ' . $appName,
        'description' => 'Browse all Sol-Earth tools: NOAA SWPC alerts, SOHO/HMI imagery, USGS earthquakes, Sky Chart, 2D/3D World Atlas, AAVSO, and Radio Galaxies.',
        'keywords' => 'space weather tools, astronomy web apps, constellation map, world atlas, radio galaxy explorer, AAVSO observer, solar monitoring, earthquake map',
        'path' => 'cards-index.php',
        'image' => 'assets/images/seo/og-default.png',
        'image_alt' => 'All Tools directory on ' . $appName,
        'schema_type' => 'CollectionPage',
        'breadcrumbs' => [
            ['name' => $appName, 'path' => ''],
            ['name' => 'All Tools', 'path' => 'cards-index.php'],
        ],
        'item_list' => [
            ['name' => 'Sky Chart', 'path' => 'constellation-map.php', 'description' => 'Live local night sky with mobile gyroscope aiming, all 88 IAU constellations, planets, comets, and seasonal explorer.'],
            ['name' => 'World Atlas', 'path' => 'world-map.php', 'description' => 'Interactive 2D and 3D Earth geography map with countries, flags, capitals, cities, oceans, rivers, peaks, volcanoes, and quiz modes.'],
            ['name' => 'AAVSO Observer', 'path' => 'aavso-observer.php', 'description' => 'Visual variable-star estimate notebook with DSS2 and 2MASS finder charts and AAVSO comparison stars.'],
            ['name' => 'Radio Galaxy Explorer', 'path' => 'radio-galaxy-explorer.php', 'description' => 'Compare optical and radio sky surveys including Roman WFI, Gaia DR4, NVSS, VLASS, and MGCLS.'],
            ['name' => 'Latest Situation Summary', 'path' => 'card-view.php?card=summary', 'description' => 'Overview of current space weather conditions and recent events.'],
            ['name' => 'NOAA Headline Alerts', 'path' => 'card-view.php?card=noaa-headlines', 'description' => 'Latest featured advisories from NOAA SWPC.'],
            ['name' => 'SOHO & HMI Images', 'path' => 'card-view.php?card=soho-hmi', 'description' => 'Latest SOHO LASCO/EIT and Stanford SDO/HMI solar imagery.'],
            ['name' => 'Recent Solar Events', 'path' => 'card-view.php?card=solar-events', 'description' => 'Recent solar flares, CMEs, and active solar events.'],
            ['name' => 'The Sun Daily', 'path' => 'card-view.php?card=sun-daily', 'description' => 'Daily synoptic video and solar data with date selector.'],
            ['name' => 'Recent Earthquakes', 'path' => 'card-view.php?card=earthquakes', 'description' => 'Latest global USGS earthquake feed and sun-facing analysis.'],
            ['name' => 'Earthquake Map', 'path' => 'card-view.php?card=earthquake-map', 'description' => 'Interactive global map showing recent USGS earthquake locations.'],
            ['name' => 'Local Weather', 'path' => 'card-view.php?card=weather-integration', 'description' => 'Current local weather conditions based on your location.'],
            ['name' => 'AAVSO Feed', 'path' => 'card-view.php?card=aavso', 'description' => 'Variable-star campaigns, alert notices, and recent photometry.'],
            ['name' => "Astronomer's Telegram", 'path' => 'card-view.php?card=astronomers-telegram', 'description' => "Latest space news and transient discoveries from The Astronomer's Telegram."],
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
    
    <!-- Font Awesome -->
    <link href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css" rel="stylesheet">
    
    <!-- Custom CSS -->
    <link href="assets/css/style.css?v=<?php echo filemtime(__DIR__ . '/assets/css/style.css'); ?>" rel="stylesheet">
    
    <style>
        .card-index-grid {
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
            gap: 1rem;
            padding: 0;
            margin-top: 0;
        }
        
        .card-index-item-wrapper {
            position: relative;
            background: var(--bg-card);
            border: 1px solid var(--border-color);
            border-radius: 8px;
            padding: 0.75rem;
            transition: all 0.3s ease;
            display: flex;
            flex-direction: column;
        }
        
        .card-index-item-wrapper:hover {
            transform: translateY(-3px);
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
            border-color: var(--primary-color);
        }
        
        .card-index-item-wrapper.complete {
            border-color: var(--success-color);
            background: linear-gradient(135deg, var(--bg-card) 0%, rgba(16, 185, 129, 0.05) 100%);
        }
        
        .card-index-item-wrapper.complete::before {
            content: '';
            position: absolute;
            top: 0;
            right: 0;
            width: 0;
            height: 0;
            border-style: solid;
            border-width: 0 25px 25px 0;
            border-color: transparent var(--success-color) transparent transparent;
        }
        
        .card-index-item-wrapper.complete::after {
            content: '\f00c';
            font-family: 'Font Awesome 6 Free';
            font-weight: 900;
            position: absolute;
            top: 3px;
            right: 3px;
            color: white;
            font-size: 10px;
            z-index: 1;
        }
        
        .card-index-item {
            text-decoration: none;
            color: var(--text-primary);
            flex: 1;
            display: flex;
            flex-direction: row;
            align-items: flex-start;
            gap: 0.75rem;
        }
        
        .card-index-item:hover {
            color: var(--text-primary);
            text-decoration: none;
        }
        
        .card-index-item-header {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            gap: 0.5rem;
            margin-bottom: 0.5rem;
        }
        
        .card-index-item-content {
            flex: 1;
            min-width: 0;
        }
        
        .card-index-item h5 {
            margin: 0 0 0.25rem 0;
            color: var(--primary-color);
            font-size: 0.95rem;
            font-weight: 600;
            line-height: 1.3;
        }
        
        .card-toggle-wrapper {
            display: flex;
            align-items: center;
            gap: 0.4rem;
            flex-shrink: 0;
            z-index: 10;
        }
        
        .card-toggle-label {
            font-size: 0.7rem;
            color: var(--text-muted);
            white-space: nowrap;
        }
        
        .card-toggle-switch {
            position: relative;
            display: inline-block;
            width: 40px;
            height: 22px;
            flex-shrink: 0;
        }
        
        .card-toggle-switch input {
            opacity: 0;
            width: 0;
            height: 0;
        }
        
        .card-toggle-slider {
            position: absolute;
            cursor: pointer;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background-color: var(--border-color);
            transition: 0.3s;
            border-radius: 22px;
        }
        
        .card-toggle-slider:before {
            position: absolute;
            content: "";
            height: 16px;
            width: 16px;
            left: 3px;
            bottom: 3px;
            background-color: white;
            transition: 0.3s;
            border-radius: 50%;
        }
        
        .card-toggle-switch input:checked + .card-toggle-slider {
            background-color: var(--success-color);
        }
        
        .card-toggle-switch input:checked + .card-toggle-slider:before {
            transform: translateX(18px);
        }
        
        .card-toggle-switch input:disabled + .card-toggle-slider {
            opacity: 0.5;
            cursor: not-allowed;
        }
        
        .card-index-item .icon {
            font-size: 1.5rem;
            opacity: 0.9;
            color: var(--primary-color);
            flex-shrink: 0;
            margin-top: 0.1rem;
        }
        
        .card-index-item-wrapper.complete .card-index-item .icon {
            color: var(--success-color);
        }
        
        .card-index-item-wrapper .description {
            color: var(--text-muted);
            font-size: 0.8rem;
            line-height: 1.4;
            margin: 0;
        }
        
        .card-index-header-section {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 0.75rem;
            flex-wrap: wrap;
            gap: 0.5rem;
        }
        
        .card-index-header-section h2 {
            margin: 0;
            color: var(--text-primary);
            font-size: 1.5rem;
            font-weight: 600;
        }
        
        .card-index-header-section p {
            margin: 0;
            color: var(--text-muted);
        }
        
        [data-theme="dark"] .card-index-header-section p {
            color: #cbd5e1 !important;
        }
        
        .tool-group {
            margin-bottom: 1rem;
        }

        .tool-group h3 {
            margin: 0 0 0.4rem;
            font-size: 0.8rem;
            font-weight: 600;
            letter-spacing: 0.04em;
            text-transform: uppercase;
            color: var(--primary-color);
            border-bottom: 1px solid var(--border-color);
            padding-bottom: 0.2rem;
        }

        @media (max-width: 768px) {
            .card-index-grid {
                grid-template-columns: 1fr;
                gap: 0.75rem;
            }
        }
    </style>
</head>
<body>
    <!-- Header -->
    <header class="header">
        <div class="container-fluid">
            <div class="row align-items-center">
                <div class="col-md-4">
                    <h1 class="mb-0 d-flex align-items-center gap-2">
                        <a href="index.php" style="color: inherit; text-decoration: none; display: flex; align-items: center; gap: 0.5rem;">
                            <img src="assets/images/Geophysics Dashboard Logo.png" alt="<?php echo htmlspecialchars(getConfig('app_name')); ?> Logo" height="24" style="display: inline-block;">
                            <?php echo htmlspecialchars(getConfig('app_name')); ?>
                        </a>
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
                        <a href="about.php" class="btn btn-outline-secondary" title="About & Tool Guides">
                            <i class="fas fa-circle-info"></i> Docs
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

    <!-- Main Content -->
    <main class="container-fluid mt-4 px-3 px-md-4">
        <div class="row">
            <div class="col-12">
                <div class="card-index-header-section">
                    <h2>
                        <i class="fas fa-th-large"></i> All Tools
                    </h2>
                    <p class="text-muted mb-0">
                        Enable a tool on your Dashboard, or click the tool to view it alone.
                    </p>
                </div>
                
                                <section class="tool-group">
                    <h3>News</h3>
                    <div class="card-index-grid">
<div class="card-index-item-wrapper" data-card-id="summary">
                        <div class="card-index-item-header">
                            <a href="card-view.php?card=summary" class="card-index-item">
                                <div class="icon"><i class="fas fa-bullhorn text-warning"></i></div>
                                <div class="card-index-item-content">
                                    <h5>Latest Situation Summary</h5>
                                    <div class="description">Overview of current space weather conditions and recent events</div>
                                </div>
                            </a>
                            <div class="card-toggle-wrapper">
                                <span class="card-toggle-label">Visible</span>
                                <label class="card-toggle-switch">
                                    <input type="checkbox" data-card-id="summary" disabled>
                                    <span class="card-toggle-slider"></span>
                                </label>
                            </div>
                        </div>
                    </div>
<div class="card-index-item-wrapper" data-card-id="noaa-headlines">
                        <div class="card-index-item-header">
                            <a href="card-view.php?card=noaa-headlines" class="card-index-item">
                                <div class="icon"><i class="fas fa-newspaper"></i></div>
                                <div class="card-index-item-content">
                                    <h5>NOAA Headline Alerts</h5>
                                    <div class="description">Latest featured advisories from SWPC</div>
                                </div>
                            </a>
                            <div class="card-toggle-wrapper">
                                <span class="card-toggle-label">Visible</span>
                                <label class="card-toggle-switch">
                                    <input type="checkbox" data-card-id="noaa-headlines" disabled>
                                    <span class="card-toggle-slider"></span>
                                </label>
                            </div>
                        </div>
                    </div>
<div class="card-index-item-wrapper" data-card-id="aavso">
                        <div class="card-index-item-header">
                            <a href="card-view.php?card=aavso" class="card-index-item">
                                <div class="icon"><i class="fas fa-star"></i></div>
                                <div class="card-index-item-content">
                                    <h5>AAVSO</h5>
                                    <div class="description">Variable-star campaigns, notices, and recent photometry</div>
                                </div>
                            </a>
                            <div class="card-toggle-wrapper">
                                <span class="card-toggle-label">Visible</span>
                                <label class="card-toggle-switch">
                                    <input type="checkbox" data-card-id="aavso" disabled>
                                    <span class="card-toggle-slider"></span>
                                </label>
                            </div>
                        </div>
                    </div>
<div class="card-index-item-wrapper" data-card-id="astronomers-telegram">
                        <div class="card-index-item-header">
                            <a href="card-view.php?card=astronomers-telegram" class="card-index-item">
                                <div class="icon"><i class="fas fa-satellite"></i></div>
                                <div class="card-index-item-content">
                                    <h5>Astronomer's Telegram</h5>
                                    <div class="description">Latest space news and astronomical discoveries from The Astronomer's Telegram</div>
                                </div>
                            </a>
                            <div class="card-toggle-wrapper">
                                <span class="card-toggle-label">Visible</span>
                                <label class="card-toggle-switch">
                                    <input type="checkbox" data-card-id="astronomers-telegram" disabled>
                                    <span class="card-toggle-slider"></span>
                                </label>
                            </div>
                        </div>
                    </div>
                    </div>
                </section>
                <section class="tool-group">
                    <h3>Sol</h3>
                    <div class="card-index-grid">
<div class="card-index-item-wrapper" data-card-id="solar-events">
                        <div class="card-index-item-header">
                            <a href="card-view.php?card=solar-events" class="card-index-item">
                                <div class="icon"><i class="fas fa-sun"></i></div>
                                <div class="card-index-item-content">
                                    <h5>Recent Solar Events</h5>
                                    <div class="description">Flares, CMEs, and other solar activity</div>
                                </div>
                            </a>
                            <div class="card-toggle-wrapper">
                                <span class="card-toggle-label">Visible</span>
                                <label class="card-toggle-switch">
                                    <input type="checkbox" data-card-id="solar-events" disabled>
                                    <span class="card-toggle-slider"></span>
                                </label>
                            </div>
                        </div>
                    </div>

<div class="card-index-item-wrapper" data-card-id="soho-hmi">
                        <div class="card-index-item-header">
                            <a href="card-view.php?card=soho-hmi" class="card-index-item">
                                <div class="icon"><i class="fas fa-satellite"></i></div>
                                <div class="card-index-item-content">
                                    <h5>SOHO & HMI Images</h5>
                                    <div class="description">Latest SOHO and HMI frames, kept until a newer image is published</div>
                                </div>
                            </a>
                            <div class="card-toggle-wrapper">
                                <span class="card-toggle-label">Visible</span>
                                <label class="card-toggle-switch">
                                    <input type="checkbox" data-card-id="soho-hmi" disabled>
                                    <span class="card-toggle-slider"></span>
                                </label>
                            </div>
                        </div>
                    </div>

<div class="card-index-item-wrapper" data-card-id="sun-daily">
                        <div class="card-index-item-header">
                            <a href="card-view.php?card=sun-daily" class="card-index-item">
                                <div class="icon"><i class="fas fa-sun"></i></div>
                                <div class="card-index-item-content">
                                    <h5>The Sun Daily</h5>
                                    <div class="description">Daily synoptic video and solar data with date selector</div>
                                </div>
                            </a>
                            <div class="card-toggle-wrapper">
                                <span class="card-toggle-label">Visible</span>
                                <label class="card-toggle-switch">
                                    <input type="checkbox" data-card-id="sun-daily" disabled>
                                    <span class="card-toggle-slider"></span>
                                </label>
                            </div>
                        </div>
                    </div>

                    </div>
                </section>
                <section class="tool-group">
                    <h3>Deep Sky</h3>
                    <div class="card-index-grid">
                        <div class="card-index-item-wrapper">
                            <a href="constellation-map.php" class="card-index-item">
                                <div class="icon"><i class="fas fa-compass"></i></div>
                                <div class="card-index-item-content">
                                    <h5>Sky Chart</h5>
                                    <div class="description">Live local night sky with mobile gyroscope aiming, all 88 constellations, grids, planets, comets, and month/year explorer.</div>
                                </div>
                            </a>
                        </div>
                        <div class="card-index-item-wrapper">
                            <a href="world-map.php" class="card-index-item">
                                <div class="icon"><i class="fas fa-globe-africa"></i></div>
                                <div class="card-index-item-content">
                                    <h5>World Atlas</h5>
                                    <div class="description">Interactive 2D &amp; 3D Earth geography map with countries, flags, nationalities, languages, cities, oceans, rivers, lakes, mountains, volcanoes &amp; quiz modes.</div>
                                </div>
                            </a>
                        </div>
                        <div class="card-index-item-wrapper">
                            <a href="aavso-observer.php" class="card-index-item">
                                <div class="icon"><i class="fas fa-binoculars"></i></div>
                                <div class="card-index-item-content">
                                    <h5>AAVSO Observer</h5>
                                    <div class="description">Visual estimate notebook. Other observers stay hidden until you ask. Use your own scope.</div>
                                </div>
                            </a>
                        </div>
                        <div class="card-index-item-wrapper">
                            <a href="radio-galaxy-explorer.php" class="card-index-item">
                                <div class="icon"><i class="fas fa-satellite-dish"></i></div>
                                <div class="card-index-item-content">
                                    <h5>Radio Galaxy Explorer</h5>
                                    <div class="description">Compare optical and radio observations at the same sky position; record candidate hosts and evidence.</div>
                                </div>
                            </a>
                        </div>
                    </div>
                </section>
                <section class="tool-group">
                    <h3>Earth</h3>
                    <div class="card-index-grid">
<div class="card-index-item-wrapper" data-card-id="earthquakes">
                        <div class="card-index-item-header">
                            <a href="card-view.php?card=earthquakes" class="card-index-item">
                                <div class="icon"><i class="fas fa-globe"></i></div>
                                <div class="card-index-item-content">
                                    <h5>Recent Earthquakes</h5>
                                    <div class="description">Latest earthquake data from USGS</div>
                                </div>
                            </a>
                            <div class="card-toggle-wrapper">
                                <span class="card-toggle-label">Visible</span>
                                <label class="card-toggle-switch">
                                    <input type="checkbox" data-card-id="earthquakes" disabled>
                                    <span class="card-toggle-slider"></span>
                                </label>
                            </div>
                        </div>
                    </div>
<div class="card-index-item-wrapper" data-card-id="earthquake-map">
                        <div class="card-index-item-header">
                            <a href="card-view.php?card=earthquake-map" class="card-index-item">
                                <div class="icon"><i class="fas fa-map-marked-alt"></i></div>
                                <div class="card-index-item-content">
                                    <h5>Earthquake Map</h5>
                                    <div class="description">Interactive map showing earthquake locations</div>
                                </div>
                            </a>
                            <div class="card-toggle-wrapper">
                                <span class="card-toggle-label">Visible</span>
                                <label class="card-toggle-switch">
                                    <input type="checkbox" data-card-id="earthquake-map" disabled>
                                    <span class="card-toggle-slider"></span>
                                </label>
                            </div>
                        </div>
                    </div>
<div class="card-index-item-wrapper" data-card-id="weather-integration">
                        <div class="card-index-item-header">
                            <a href="card-view.php?card=weather-integration" class="card-index-item">
                                <div class="icon"><i class="fas fa-cloud-sun"></i></div>
                                <div class="card-index-item-content">
                                    <h5>Local Weather</h5>
                                    <div class="description">Current local weather conditions based on your location</div>
                                </div>
                            </a>
                            <div class="card-toggle-wrapper">
                                <span class="card-toggle-label">Visible</span>
                                <label class="card-toggle-switch">
                                    <input type="checkbox" data-card-id="weather-integration" disabled>
                                    <span class="card-toggle-slider"></span>
                                </label>
                            </div>
                        </div>
                    </div>

                    </div>
                </section>

            </div>
        </div>
    </main>

    <?php $footerContext = 'cards'; include __DIR__ . '/includes/footer.php'; ?>

    <!-- Bootstrap JS -->
    <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/js/bootstrap.bundle.min.js"></script>
    
    <!-- jQuery (required for glossary) -->
    <script src="https://code.jquery.com/jquery-3.7.0.min.js"></script>
    
    <!-- Glossary Component -->
    <script src="assets/js/components/glossary.js?v=<?php echo filemtime(__DIR__ . '/assets/js/components/glossary.js'); ?>"></script>
    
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
    
    <script>
        // Theme toggle functionality
        const themeToggle = document.getElementById('btn-theme-toggle');
        const themeIcon = document.getElementById('theme-icon');
        const html = document.documentElement;
        
        // Load saved theme (already set in head, but update icon)
        const savedTheme = localStorage.getItem('theme') || 'dark';
        updateThemeIcon(savedTheme);
        
        if (themeToggle) {
            themeToggle.addEventListener('click', function() {
                const currentTheme = html.getAttribute('data-theme');
                const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
                html.setAttribute('data-theme', newTheme);
                localStorage.setItem('theme', newTheme);
                updateThemeIcon(newTheme);
            });
        }
        
        function updateThemeIcon(theme) {
            if (themeIcon) {
                if (theme === 'dark') {
                    themeIcon.classList.remove('fa-sun');
                    themeIcon.classList.add('fa-moon');
                } else {
                    themeIcon.classList.remove('fa-moon');
                    themeIcon.classList.add('fa-sun');
                }
            }
        }
        
        // Glossary button handler
        $(document).ready(function() {
            $('#btn-whats-this').on('click', function() {
                if (typeof window.loadGlossaryModal === 'function') {
                    window.loadGlossaryModal();
                    const modal = new bootstrap.Modal(document.getElementById('glossaryModal'));
                    modal.show();
                } else {
                    console.error('Glossary modal function not available');
                }
            });
            
            // Glossary search
            $('#glossary-search').on('input', function() {
                if (typeof window.filterGlossary === 'function') {
                    window.filterGlossary($(this).val());
                }
            });
            
            // Refresh button handler
            $('#btn-refresh-all').on('click', function() {
                location.reload();
            });
        });
        
        // Card visibility management (syncs with dashboard localStorage)
        let cardVisibility = {};
        
        // Load card visibility from localStorage (same as dashboard)
        function loadCardVisibility() {
            const savedVisibility = localStorage.getItem('cardVisibility');
            if (savedVisibility) {
                try {
                    cardVisibility = JSON.parse(savedVisibility);
                } catch (e) {
                    console.warn('Failed to parse saved card visibility:', e);
                    cardVisibility = {};
                }
            }
            updateCardUI();
        }
        
        // Save card visibility to localStorage (same as dashboard)
        function saveCardVisibility(cardId, visible) {
            cardVisibility[cardId] = visible;
            localStorage.setItem('cardVisibility', JSON.stringify(cardVisibility));
            updateCardUI();
        }
        
        // Update UI based on card visibility
        function updateCardUI() {
            const cardWrappers = document.querySelectorAll('.card-index-item-wrapper');
            const toggles = document.querySelectorAll('.card-toggle-switch input');
            
            cardWrappers.forEach(wrapper => {
                const cardId = wrapper.getAttribute('data-card-id');
                const isVisible = cardVisibility[cardId] === true;
                
                // Update wrapper class to show visual indicator
                if (isVisible) {
                    wrapper.classList.add('complete');
                } else {
                    wrapper.classList.remove('complete');
                }
            });
            
            toggles.forEach(toggle => {
                const cardId = toggle.getAttribute('data-card-id');
                // Default to false if not in saved state (cards are hidden by default on dashboard)
                toggle.checked = cardVisibility[cardId] === true;
            });
        }
        
        // Enable toggles and add event listeners
        function enableToggles() {
            const toggles = document.querySelectorAll('.card-toggle-switch input');
            toggles.forEach(toggle => {
                toggle.disabled = false;
                
                // Add change event listener
                toggle.addEventListener('change', function(e) {
                    const cardId = this.getAttribute('data-card-id');
                    const visible = this.checked;
                    saveCardVisibility(cardId, visible);
                });
            });
        }
        
        // Prevent card link navigation when clicking toggle area
        document.addEventListener('click', function(e) {
            const toggleWrapper = e.target.closest('.card-toggle-wrapper');
            const toggleSwitch = e.target.closest('.card-toggle-switch');
            const toggleLabel = e.target.closest('label.card-toggle-switch');
            
            // If clicking anywhere in the toggle area, prevent navigation
            if (toggleWrapper || toggleSwitch || toggleLabel) {
                e.stopPropagation();
            }
        });
        
        // Initialize on page load
        document.addEventListener('DOMContentLoaded', function() {
            loadCardVisibility();
            enableToggles();
            
            // Update last update time
            $('#last-update').text(new Date().toLocaleString());
        });
    </script>
    <script src="assets/js/donate.js?v=<?php echo filemtime(__DIR__ . '/assets/js/donate.js'); ?>"></script>
</body>
</html>


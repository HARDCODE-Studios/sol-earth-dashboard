<?php
header('Cache-Control: no-cache, no-store, must-revalidate');
require_once __DIR__ . '/includes/functions.php';
require_once __DIR__ . '/includes/seo.php';
$rawAppName = (string)(getConfig('app_name') ?? 'Sol-Earth Dashboard');
$appName = htmlspecialchars($rawAppName, ENT_QUOTES, 'UTF-8');
$cssVer = filemtime(__DIR__ . '/assets/css/style.css');
$cmCssVer = filemtime(__DIR__ . '/assets/css/constellation-map.css');
$cmJsVer = filemtime(__DIR__ . '/assets/js/components/constellation-map.mjs');
?>
<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<?php renderSeoHead([
    'title' => 'Interactive Sky Chart & Live Night Sky | ' . $rawAppName,
    'description' => 'Real-time interactive sky chart with mobile gyroscope aiming, local horizon grid, all 88 IAU constellations, planets, dwarf planets, comets, Messier objects, and time explorer.',
    'keywords' => 'sky chart, live night sky, interactive star chart, 88 constellations, gyroscope sky map, stargazing web app, planets tonight, deep sky objects, Messier catalog, comets',
    'path' => 'constellation-map.php',
    'image' => 'assets/images/seo/og-constellation-map.png',
    'image_alt' => 'Interactive Sky Chart on ' . $rawAppName,
    'schema_type' => 'WebApplication',
    'application_category' => 'EducationalApplication',
    'features' => [
        'All 88 IAU constellations with star stick figures and boundaries',
        'Mobile gyroscope live sky aiming with compass calibration trim',
        'Real-time local horizon, azimuth, altitude, and LST readout',
        'Planets, Moon, Sun, and deep-sky object inspector with photos',
        'Seasonal month and year time-travel sky explorer',
        'Night-vision red mode for telescope and dark-sky observing',
    ],
    'breadcrumbs' => [
        ['name' => $rawAppName, 'path' => ''],
        ['name' => 'All Tools', 'path' => 'cards-index.php'],
        ['name' => 'Sky Chart', 'path' => 'constellation-map.php'],
    ],
]); ?>
<script>
(function () {
    try { document.documentElement.dataset.theme = localStorage.getItem('theme') || 'dark'; } catch (e) {}
})();
</script>
<link rel="stylesheet" href="assets/vendor/bootstrap/bootstrap.min.css?v=5.3.0">
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
<link rel="stylesheet" href="assets/css/style.css?v=<?= $cssVer ?>">
<link rel="stylesheet" href="assets/css/constellation-map.css?v=<?= $cmCssVer ?>">
</head>
<body class="cm-page">

<header class="header">
    <div class="container-fluid">
        <div class="row align-items-center">
            <div class="col-6 col-md-5">
                <h1 class="mb-0 d-flex align-items-center gap-2">
                    <a href="index.php" style="color: inherit; text-decoration: none; display: flex; align-items: center; gap: 0.5rem;">
                        <img src="assets/images/Geophysics Dashboard Logo.png" alt="<?= $appName ?> Logo" height="22">
                        <span>Sky Chart</span>
                    </a>
                </h1>
            </div>
            <div class="col-6 col-md-7 text-end">
                <div class="d-flex align-items-center justify-content-end gap-1 flex-nowrap navbar-buttons">
                    <a href="index.php" class="btn btn-sm btn-outline-secondary" title="Dashboard">
                        <i class="fas fa-home"></i> <span class="cm-btn-text-sm">Dashboard</span>
                    </a>
                    <a href="cards-index.php" class="btn btn-sm btn-outline-secondary" title="All Tools">
                        <i class="fas fa-th-large"></i> <span class="cm-btn-text-sm">All Tools</span>
                    </a>
                    <a href="about.php?tool=constellation-map" class="btn btn-sm btn-outline-secondary" title="About Sky Chart">
                        <i class="fas fa-circle-info"></i> <span class="cm-btn-text-sm">About</span>
                    </a>
                    <button class="btn btn-sm btn-outline-secondary" id="btn-theme-toggle" type="button" title="Toggle Theme">
                        <i class="fas fa-moon" id="theme-icon"></i>
                    </button>
                </div>
            </div>
        </div>
    </div>
</header>

<div id="cm-toast" class="cm-toast" role="status" aria-live="polite">
    <i class="fas fa-info-circle" id="cm-toast-icon" aria-hidden="true"></i>
    <span id="cm-toast-msg"></span>
</div>

<main class="cm-stage" id="cm-stage">
    <svg class="cm-fx-svg" aria-hidden="true">
        <filter id="cm-cam-fx" x="-8%" y="-8%" width="116%" height="116%" color-interpolation-filters="sRGB">
            <feComponentTransfer result="gamma"><feFuncR type="gamma" amplitude="1" exponent="1" offset="0"/><feFuncG type="gamma" amplitude="1" exponent="1" offset="0"/><feFuncB type="gamma" amplitude="1" exponent="1" offset="0"/></feComponentTransfer>
            <feComponentTransfer in="gamma" result="clarity"><feFuncR type="table" tableValues="0 0.25 0.5 0.75 1"/><feFuncG type="table" tableValues="0 0.25 0.5 0.75 1"/><feFuncB type="table" tableValues="0 0.25 0.5 0.75 1"/></feComponentTransfer>
            <feConvolveMatrix in="clarity" order="3" kernelMatrix="0 0 0 0 1 0 0 0 0" preserveAlpha="true"/>
        </filter>
    </svg>
    <video id="cm-camera-video" class="cm-camera-video" autoplay playsinline muted hidden></video>
    <canvas id="cm-canvas" class="cm-canvas" aria-label="Interactive night sky chart"></canvas>
    <div id="cm-cam-edit-overlay" class="cm-cam-edit-overlay" hidden aria-label="Camera pan and zoom mode">
        <span class="cm-cam-edit-badge"><i class="fas fa-arrows-up-down-left-right" aria-hidden="true"></i> Camera Edit Mode · Drag to pan, scroll or pinch to zoom, tap to focus</span>
    </div>
    <div id="cm-cam-focus-ring" class="cm-cam-focus-ring" aria-hidden="true"></div>

    <!-- Full-Width Live Compass Ribbon (directly under nav) -->
    <div class="cm-compass-wrap" aria-hidden="true">
        <canvas id="cm-compass-canvas" class="cm-compass-canvas"></canvas>
        <div class="cm-compass-tick"></div>
    </div>

    <!-- Top-Left Live Coordinate Readout (Desktop) -->
    <div class="cm-top-bar">
        <div class="cm-top-left">
            <div class="cm-readout" id="cm-readout" aria-live="off">
                <span>Az <strong id="cm-az-val">180° S</strong></span>
                <span class="cm-readout-sep"></span>
                <span>Alt <strong id="cm-alt-val">+32°</strong></span>
                <span class="cm-readout-sep"></span>
                <span>LST <strong id="cm-lst-val">--:--</strong></span>
            </div>
        </div>
    </div>

    <!-- Unified Collapsible Floating Toolbox (Top-Right Gear) -->
    <nav class="cm-toolbox" id="cm-toolbox" aria-label="Sky map toolbox">
        <button type="button" class="cm-toolbox-toggle" id="cm-toolbox-toggle" aria-expanded="false" aria-controls="cm-toolbox-tray" title="Toggle Sky Toolbox">
            <i class="fas fa-gear cm-toolbox-gear" aria-hidden="true"></i>
            <span class="cm-toolbox-dot" id="cm-toolbox-dot" hidden></span>
        </button>

        <div class="cm-toolbox-tray" id="cm-toolbox-tray" aria-hidden="true">
            <div class="cm-tb-icons" role="group" aria-label="Quick tools">
                <button type="button" class="cm-tb-ico-btn" id="cm-btn-search" title="Search stars, planets, comets, and catalog names" aria-label="Search sky">
                    <i class="fas fa-search" aria-hidden="true"></i>
                </button>
                <button type="button" class="cm-tb-ico-btn" id="cm-btn-location" aria-pressed="false" title="Observer Location" aria-label="Observer location">
                    <i class="fas fa-location-dot" aria-hidden="true"></i>
                </button>
                <button type="button" class="cm-tb-ico-btn" id="cm-btn-night" aria-pressed="false" title="Night Vision Red Mode" aria-label="Night vision red mode">
                    <i class="fas fa-eye" aria-hidden="true"></i>
                </button>
                <button type="button" class="cm-tb-ico-btn" id="cm-btn-hide-ui" aria-pressed="false" title="Hide UI (double-tap sky to restore)" aria-label="Hide UI">
                    <i class="fas fa-eye-slash" aria-hidden="true"></i>
                </button>
                <button type="button" class="cm-tb-ico-btn" id="cm-btn-fullscreen" aria-pressed="false" title="Fullscreen" aria-label="Fullscreen">
                    <i class="fas fa-expand" aria-hidden="true"></i>
                </button>
            </div>

            <div class="cm-tb-grid" role="group" aria-label="Sky panels and modes">
                <button type="button" class="cm-tb-btn" id="cm-btn-pop-layers" data-pop="layers" aria-expanded="false">
                    <i class="fas fa-layer-group" aria-hidden="true"></i>
                    <span>Layers</span>
                </button>
                <button type="button" class="cm-tb-btn" id="cm-btn-pop-mag" data-pop="mag" aria-expanded="false">
                    <i class="fas fa-star-half-stroke" aria-hidden="true"></i>
                    <span>Mag</span>
                    <span class="cm-bar-mag-pill" id="cm-bar-mag-pill" hidden></span>
                </button>
                <button type="button" class="cm-tb-btn" id="cm-btn-pop-style" data-pop="style" aria-expanded="false">
                    <i class="fas fa-sliders" aria-hidden="true"></i>
                    <span>Style</span>
                </button>
                <button type="button" class="cm-tb-btn" id="cm-btn-learn" aria-pressed="false" title="Practice finding and naming constellations">
                    <i class="fas fa-graduation-cap" aria-hidden="true"></i>
                    <span>Learn</span>
                </button>
                <button type="button" class="cm-tb-btn cm-btn-gyro" id="cm-btn-gyro" aria-pressed="false" title="Toggle Gyroscope Sky Aim vs Manual Panning">
                    <i class="fas fa-compass" aria-hidden="true"></i>
                    <span id="cm-gyro-label">Manual</span>
                </button>
                <button type="button" class="cm-tb-btn" id="cm-btn-pop-time" data-pop="time" aria-expanded="false">
                    <i class="fas fa-calendar-alt" aria-hidden="true"></i>
                    <span>Time</span>
                </button>
            </div>

            <div class="cm-tb-zoom" role="group" aria-label="Zoom and zenith controls">
                <button type="button" class="cm-tb-ico-btn" id="cm-zoom-out" title="Zoom Out" aria-label="Zoom out"><i class="fas fa-minus" aria-hidden="true"></i></button>
                <span class="cm-fov-badge" id="cm-fov-val">75°</span>
                <button type="button" class="cm-tb-ico-btn" id="cm-zoom-in" title="Zoom In" aria-label="Zoom in"><i class="fas fa-plus" aria-hidden="true"></i></button>
                <button type="button" class="cm-tb-ico-btn" id="cm-aim-zenith" title="Look Straight Up (Zenith)" aria-label="Look at zenith"><i class="fas fa-arrow-up" aria-hidden="true"></i></button>
            </div>
        </div>
    </nav>

    <!-- Bottom-Center Floating Time Pill -->
    <div class="cm-time-dock" id="cm-time-dock">
        <button type="button" class="cm-bar-time" id="cm-bar-time" data-pop="time" aria-expanded="false" title="Open date, month and time controls">
            <span class="cm-live-dot" id="cm-live-dot"></span>
            <span id="cm-datetime-label">Loading...</span>
            <i class="fas fa-chevron-up cm-time-chev" aria-hidden="true"></i>
        </button>
    </div>

    <!-- Gyro Compass Offset Calibration Strip -->
    <div id="cm-gyro-bar" class="cm-gyro-bar" hidden>
        <span>Compass Trim</span>
        <button type="button" class="cm-mini-btn" id="cm-trim-minus">-5°</button>
        <input type="range" id="cm-trim-slider" min="-90" max="90" step="1" value="0" aria-label="Compass heading trim in degrees">
        <button type="button" class="cm-mini-btn" id="cm-trim-plus">+5°</button>
        <strong id="cm-trim-val">0°</strong>
        <button type="button" class="cm-mini-btn" id="cm-trim-reset" title="Reset compass trim">0</button>
    </div>

    <!-- Active Target Guide & Camera Star-Finder Banner -->
    <div id="cm-guide-pill" class="cm-guide-pill" hidden>
        <i class="fas fa-crosshairs cm-guide-ico" id="cm-guide-ico" aria-hidden="true"></i>
        <div class="cm-guide-info">
            <strong class="cm-guide-text" id="cm-guide-text">Guiding</strong>
            <span class="cm-guide-sub" id="cm-guide-sub" hidden></span>
        </div>
        <button type="button" class="cm-guide-action cm-guide-mode" id="cm-guide-mode" hidden title="Switch between Gyro tracking and Manual alignment">
            <i class="fas fa-compass" aria-hidden="true"></i>
            <span id="cm-guide-mode-label">Manual</span>
        </button>
        <button type="button" class="cm-guide-action cm-guide-confirm" id="cm-guide-confirm" hidden title="Confirm you spotted this object">
            <i class="fas fa-check" aria-hidden="true"></i>
            <span id="cm-guide-confirm-label">Confirm</span>
        </button>
        <button type="button" class="cm-mini-btn" id="cm-guide-clear" aria-label="Clear target guide"><i class="fas fa-times"></i></button>
    </div>

    <!-- Learn / Quiz Panel (Ultra-clean mastery board) -->
    <section id="cm-quiz-panel" class="cm-quiz-panel" aria-label="Constellation learning quiz" hidden>
        <div class="cm-quiz-head">
            <div class="cm-quiz-modes" role="tablist" aria-label="Quiz mode">
                <button type="button" class="cm-quiz-tab is-active" data-qmode="find" role="tab" aria-selected="true">
                    <i class="fas fa-search-location" aria-hidden="true"></i> Find
                </button>
                <button type="button" class="cm-quiz-tab" data-qmode="name" role="tab" aria-selected="false">
                    <i class="fas fa-list-ul" aria-hidden="true"></i> Identify
                </button>
            </div>
            <div class="cm-quiz-meta">
                <button type="button" class="cm-mini-btn" id="cm-quiz-pool" title="Switch between constellations above your horizon or all 88">Visible Sky</button>
                <span class="cm-quiz-score" id="cm-quiz-score" title="Mastered in current board">0/0</span>
                <button type="button" class="cm-mini-btn" id="cm-quiz-reset" title="Reset board progress" aria-label="Reset board progress"><i class="fas fa-undo" aria-hidden="true"></i></button>
                <button type="button" class="cm-mini-btn" id="cm-quiz-close" aria-label="Exit learn mode"><i class="fas fa-times"></i></button>
            </div>
        </div>

        <div class="cm-quiz-body">
            <div class="cm-quiz-prompt-row">
                <div class="cm-quiz-prompt-text">
                    <strong class="cm-quiz-target" id="cm-quiz-target" hidden></strong>
                    <span class="cm-quiz-sub" id="cm-quiz-sub" hidden></span>
                </div>
                <div class="cm-quiz-btns">
                    <button type="button" class="cm-mini-btn" id="cm-quiz-hint" title="Hint or reveal"><i class="fas fa-lightbulb" aria-hidden="true"></i> Hint</button>
                    <button type="button" class="cm-mini-btn" id="cm-quiz-inspect" hidden title="Open image and SIMBAD details"><i class="fas fa-info-circle" aria-hidden="true"></i></button>
                    <button type="button" class="cm-btn cm-btn-primary cm-quiz-next" id="cm-quiz-next">Next <i class="fas fa-arrow-right" aria-hidden="true"></i></button>
                </div>
            </div>

            <div class="cm-quiz-choices" id="cm-quiz-choices" hidden role="group" aria-label="Multiple choice answers"></div>
            <p class="cm-quiz-feedback" id="cm-quiz-feedback" aria-live="polite" hidden></p>
        </div>
    </section>

    <!-- Camera Layer Style & Focus Controls (same UI as Lightbox Image Controls) -->
    <aside id="cm-cam-fx-panel" class="cm-lb-fx-panel cm-cam-fx-panel" aria-label="Camera focus and image style adjustments" hidden>
        <div class="cm-lb-fx-head">
            <span>Camera Style &amp; Focus</span>
            <button id="cm-cam-fx-save" class="cm-lb-fx-ico" type="button" title="Save preset" aria-label="Save preset"><i class="fas fa-floppy-disk" aria-hidden="true"></i></button>
            <button id="cm-cam-fx-del" class="cm-lb-fx-ico" type="button" title="Delete selected custom preset" aria-label="Delete preset" hidden><i class="fas fa-trash" aria-hidden="true"></i></button>
            <button id="cm-cam-fx-reset" type="button" title="Reset camera filters">Reset</button>
            <button id="cm-cam-fx-close" type="button" aria-label="Close camera style"><i class="fas fa-times" aria-hidden="true"></i></button>
        </div>
        <div id="cm-cam-fx-save-row" class="cm-lb-fx-save" hidden>
            <input id="cm-cam-fx-name" type="text" maxlength="32" placeholder="Preset name" aria-label="Preset name">
            <button id="cm-cam-fx-save-ok" type="button" title="Save preset" aria-label="Save"><i class="fas fa-check" aria-hidden="true"></i></button>
        </div>
        <div id="cm-cam-optics" class="cm-cam-optics"></div>
        <div id="cm-cam-fx-rows" class="cm-lb-fx-rows"></div>
    </aside>

    <!-- Camera Layer Floating Image Toolbar (shown when Camera layer is enabled) -->
    <div id="cm-cam-bar" class="cm-lb-bar cm-cam-bar" role="toolbar" aria-label="Camera image controls" hidden>
        <button type="button" class="cm-lb-btn" id="cm-cam-edit-btn" aria-pressed="false" title="Pan, drag, pinch-zoom &amp; tap-to-focus the camera feed directly">
            <i class="fas fa-arrows-up-down-left-right" aria-hidden="true"></i>
            <span>Edit Cam</span>
        </button>
        <button type="button" class="cm-lb-btn" id="cm-cam-refocus" title="Trigger camera autofocus / refocus" aria-label="Refocus camera">
            <i class="fas fa-crosshairs" aria-hidden="true"></i>
            <span>Focus</span>
        </button>
        <button type="button" class="cm-lb-btn" id="cm-cam-switch-lens" title="Switch rear / front camera" aria-label="Switch camera lens">
            <i class="fas fa-sync-alt" aria-hidden="true"></i>
        </button>
        <span class="cm-lb-sep" aria-hidden="true"></span>
        <button type="button" class="cm-lb-btn" id="cm-cam-zoom-in" title="Zoom camera in" aria-label="Zoom camera in"><i class="fas fa-search-plus" aria-hidden="true"></i></button>
        <button type="button" class="cm-lb-btn" id="cm-cam-zoom-out" title="Zoom camera out" aria-label="Zoom camera out"><i class="fas fa-search-minus" aria-hidden="true"></i></button>
        <button type="button" class="cm-lb-btn" id="cm-cam-one-to-one" title="Reset camera zoom to 100%" aria-label="Reset camera zoom">1:1</button>
        <button type="button" class="cm-lb-btn" id="cm-cam-reset" title="Reset camera pan, zoom &amp; orientation" aria-label="Reset camera view"><i class="fas fa-compress-arrows-alt" aria-hidden="true"></i></button>
        <span class="cm-lb-sep" aria-hidden="true"></span>
        <button type="button" class="cm-lb-btn" id="cm-cam-rot-left" title="Rotate camera left" aria-label="Rotate camera left"><i class="fas fa-undo" aria-hidden="true"></i></button>
        <button type="button" class="cm-lb-btn" id="cm-cam-rot-right" title="Rotate camera right" aria-label="Rotate camera right"><i class="fas fa-redo" aria-hidden="true"></i></button>
        <button type="button" class="cm-lb-btn" id="cm-cam-flip-x" title="Flip camera horizontal" aria-label="Flip camera horizontal"><i class="fas fa-arrows-alt-h" aria-hidden="true"></i></button>
        <button type="button" class="cm-lb-btn" id="cm-cam-flip-y" title="Flip camera vertical" aria-label="Flip camera vertical"><i class="fas fa-arrows-alt-v" aria-hidden="true"></i></button>
        <span class="cm-lb-sep" aria-hidden="true"></span>
        <span class="cm-lb-zoom-val" id="cm-cam-zoom-val">100%</span>
        <select id="cm-cam-style-select" class="cm-lb-select" aria-label="Camera image style preset" title="Camera image style preset"></select>
        <button type="button" class="cm-lb-btn cm-lb-fx-btn" id="cm-cam-fx-toggle" aria-expanded="false" title="Adjust camera focus &amp; image filters">
            <i class="fas fa-sliders" aria-hidden="true"></i>
            <span>Style</span>
        </button>
    </div>

    <!-- Quick Object Popup (anchored next to clicked star/object) -->
    <div id="cm-star-pop" class="cm-star-pop" role="dialog" aria-label="Object quick preview" hidden>
        <div class="cm-star-pop-head">
            <span class="cm-star-pop-dot" id="cm-pop-dot"></span>
            <strong class="cm-star-pop-name" id="cm-pop-name">Star</strong>
            <button type="button" class="cm-mini-btn cm-star-pop-close" id="cm-pop-close" aria-label="Close popup"><i class="fas fa-times"></i></button>
        </div>
        <div class="cm-star-pop-media" id="cm-pop-media">
            <span class="cm-star-pop-loading" id="cm-pop-img-status">Loading sky view...</span>
            <img id="cm-pop-img" class="cm-star-pop-img" alt="" hidden>
        </div>
        <div class="cm-star-pop-body">
            <div class="cm-star-pop-coords" id="cm-pop-coords"></div>
            <p class="cm-star-pop-desc" id="cm-pop-desc"></p>
            <div class="cm-star-pop-actions">
                <button type="button" class="cm-btn cm-star-pop-find" id="cm-pop-find" title="Use phone camera to find and confirm in your sky">
                    <i class="fas fa-camera" aria-hidden="true"></i> Find
                </button>
                <button type="button" class="cm-btn cm-btn-primary cm-star-pop-cta" id="cm-pop-more">
                    Full Info <i class="fas fa-arrow-right" aria-hidden="true"></i>
                </button>
            </div>
        </div>
    </div>

    <!-- Popover: Time & Seasonal Controls (opens upward above bottom-center time pill) -->
    <section class="cm-popover cm-popover-bottom" id="cm-pop-time" aria-label="Date and time controls" hidden>
        <div class="cm-pop-head">
            <h3><i class="fas fa-calendar-alt me-1" aria-hidden="true"></i> Date &amp; Time</h3>
            <div class="cm-pop-head-actions">
                <button type="button" class="cm-mini-btn" id="cm-btn-night-hour" title="Set viewing time to 21:00 local">21:00</button>
                <button type="button" class="cm-mini-btn" id="cm-btn-live" title="Return to real-time now">Live</button>
                <button type="button" class="cm-mini-btn cm-pop-close" data-close-pop aria-label="Close"><i class="fas fa-times"></i></button>
            </div>
        </div>
        <div class="cm-pop-body">
            <div class="cm-date-grid">
                <div class="cm-stepper" role="group" aria-label="Select month">
                    <button type="button" class="cm-step-btn" id="cm-month-prev" title="Previous month" aria-label="Previous month">
                        <i class="fas fa-chevron-left" aria-hidden="true"></i>
                    </button>
                    <select id="cm-month-select" class="cm-step-select" aria-label="Month">
                        <option value="0">January</option>
                        <option value="1">February</option>
                        <option value="2">March</option>
                        <option value="3">April</option>
                        <option value="4">May</option>
                        <option value="5">June</option>
                        <option value="6">July</option>
                        <option value="7">August</option>
                        <option value="8">September</option>
                        <option value="9">October</option>
                        <option value="10">November</option>
                        <option value="11">December</option>
                    </select>
                    <button type="button" class="cm-step-btn" id="cm-month-next" title="Next month" aria-label="Next month">
                        <i class="fas fa-chevron-right" aria-hidden="true"></i>
                    </button>
                </div>

                <div class="cm-stepper" role="group" aria-label="Select date and year">
                    <button type="button" class="cm-step-btn" id="cm-year-prev" title="Previous year" aria-label="Previous year">
                        <i class="fas fa-chevron-left" aria-hidden="true"></i>
                    </button>
                    <input type="date" id="cm-date-input" class="cm-step-date" aria-label="Viewing date">
                    <button type="button" class="cm-step-btn" id="cm-year-next" title="Next year" aria-label="Next year">
                        <i class="fas fa-chevron-right" aria-hidden="true"></i>
                    </button>
                </div>
            </div>

            <div class="cm-time-row">
                <div class="cm-slider-wrap cm-slider-grow">
                    <i class="fas fa-clock" style="color: #94a3b8; font-size: 11px;" aria-hidden="true"></i>
                    <input type="range" id="cm-time-slider" min="0" max="1439" step="5" value="1260" aria-label="Local time of day">
                    <span class="cm-slider-val" id="cm-time-val">21:00</span>
                </div>
                <div class="cm-play-group">
                    <button type="button" class="cm-mini-btn" id="cm-play-night" aria-pressed="false" title="Animate sky through the night">
                        <i class="fas fa-play" aria-hidden="true"></i> Night
                    </button>
                    <button type="button" class="cm-mini-btn" id="cm-play-year" aria-pressed="false" title="Animate seasonal sky across the year">
                        <i class="fas fa-forward" aria-hidden="true"></i> Year
                    </button>
                </div>
            </div>
        </div>
    </section>

    <!-- Popover: Sky Layers (Left-wall vertical rail) -->
    <section class="cm-popover cm-popover-left-rail" id="cm-pop-layers" aria-label="Sky layer toggles" hidden>
        <div class="cm-pop-head">
            <h3><i class="fas fa-layer-group me-1" aria-hidden="true"></i> Layers</h3>
            <div class="cm-pop-head-actions">
                <button type="button" class="cm-mini-btn cm-pop-close" data-close-pop aria-label="Close"><i class="fas fa-times"></i></button>
            </div>
        </div>
        <div class="cm-layers-rail-actions">
            <button type="button" class="cm-mini-btn" id="cm-layers-none" title="Turn off all layers">None</button>
            <button type="button" class="cm-mini-btn" id="cm-layers-default" title="Restore default layers">Default</button>
        </div>
        <div class="cm-pop-body">
            <div class="cm-layers-grid" id="cm-layers-row" role="group" aria-label="Sky overlays">
                <button type="button" class="cm-layer-btn" data-layer="photos" aria-pressed="false"><span class="cm-check" aria-hidden="true"></span><span>Photos</span></button>
                <button type="button" class="cm-layer-btn" data-layer="camera" aria-pressed="false"><span class="cm-check" aria-hidden="true"></span><span>Camera</span></button>
                <button type="button" class="cm-layer-btn is-on" data-layer="lines" aria-pressed="true"><span class="cm-check" aria-hidden="true"></span><span>Const. Lines</span></button>
                <button type="button" class="cm-layer-btn" data-layer="art" aria-pressed="false"><span class="cm-check" aria-hidden="true"></span><span>Const. Art</span></button>
                <button type="button" class="cm-layer-btn is-on" data-layer="conLabels" aria-pressed="true"><span class="cm-check" aria-hidden="true"></span><span>Const. Labels</span></button>
                <button type="button" class="cm-layer-btn is-on" data-layer="stars" aria-pressed="true"><span class="cm-check" aria-hidden="true"></span><span>Star Points</span></button>
                <button type="button" class="cm-layer-btn is-on" data-layer="bgStars" aria-pressed="true"><span class="cm-check" aria-hidden="true"></span><span>Bg Stars</span></button>
                <button type="button" class="cm-layer-btn is-on" data-layer="starLabels" aria-pressed="true"><span class="cm-check" aria-hidden="true"></span><span>Star Labels</span></button>
                <button type="button" class="cm-layer-btn is-on" data-layer="planets" aria-pressed="true"><span class="cm-check" aria-hidden="true"></span><span>Planets</span></button>
                <button type="button" class="cm-layer-btn is-on" data-layer="dsos" aria-pressed="true"><span class="cm-check" aria-hidden="true"></span><span>Deep Sky</span></button>
                <button type="button" class="cm-layer-btn is-on" data-layer="milkyWay" aria-pressed="true"><span class="cm-check" aria-hidden="true"></span><span>Milky Way</span></button>
                <button type="button" class="cm-layer-btn is-on" data-layer="altAzGrid" aria-pressed="true"><span class="cm-check" aria-hidden="true"></span><span>Alt-Az Grid</span></button>
                <button type="button" class="cm-layer-btn" data-layer="eqGrid" aria-pressed="false"><span class="cm-check" aria-hidden="true"></span><span>RA/Dec Grid</span></button>
                <button type="button" class="cm-layer-btn is-on" data-layer="ecliptic" aria-pressed="true"><span class="cm-check" aria-hidden="true"></span><span>Ecliptic</span></button>
                <button type="button" class="cm-layer-btn" data-layer="bounds" aria-pressed="false"><span class="cm-check" aria-hidden="true"></span><span>Boundaries</span></button>
                <button type="button" class="cm-layer-btn is-on" data-layer="horizon" aria-pressed="true"><span class="cm-check" aria-hidden="true"></span><span>Horizon</span></button>
                <button type="button" class="cm-layer-btn" data-layer="daylight" aria-pressed="false"><span class="cm-check" aria-hidden="true"></span><span>Day Sky</span></button>
            </div>

            <div class="cm-camera-opts" id="cm-camera-opts" hidden>
                <div class="cm-photo-opacity-row">
                    <label class="cm-photo-opts-label" for="cm-camera-opacity">Camera Feed</label>
                    <input type="range" id="cm-camera-opacity" min="20" max="100" step="5" value="85">
                    <output id="cm-camera-opacity-val">85%</output>
                    <button type="button" class="cm-mini-btn" id="cm-camera-flip" title="Switch rear / front camera" aria-label="Switch camera">
                        <i class="fas fa-sync-alt" aria-hidden="true"></i>
                    </button>
                </div>
            </div>

            <div class="cm-art-opts" id="cm-art-opts" hidden>
                <div class="cm-photo-opacity-row">
                    <label class="cm-photo-opts-label" for="cm-art-opacity">Art Opacity</label>
                    <input type="range" id="cm-art-opacity" min="10" max="85" step="5" value="38">
                    <output id="cm-art-opacity-val">38%</output>
                </div>
            </div>

            <div class="cm-photo-opts" id="cm-photo-opts" hidden>
                <div class="cm-photo-opts-head">
                    <span class="cm-photo-opts-label">Sky Survey</span>
                    <span class="cm-photo-status" id="cm-photo-status"></span>
                </div>
                <div class="cm-photo-surveys" id="cm-photo-surveys" role="group" aria-label="Optical and satellite sky survey">
                    <button type="button" class="cm-survey-btn is-active" data-survey="mellinger">Optical</button>
                    <button type="button" class="cm-survey-btn" data-survey="dss2_color">DSS2 Color</button>
                    <button type="button" class="cm-survey-btn" data-survey="dss2_red">DSS2 Red</button>
                    <button type="button" class="cm-survey-btn" data-survey="2mass">2MASS</button>
                    <button type="button" class="cm-survey-btn" data-survey="wise">WISE</button>
                </div>
                <div class="cm-photo-opacity-row">
                    <label class="cm-photo-opts-label" for="cm-photo-opacity">Brightness</label>
                    <input type="range" id="cm-photo-opacity" min="20" max="100" step="5" value="80">
                    <output id="cm-photo-opacity-val">80%</output>
                </div>
            </div>
        </div>
    </section>

    <!-- Popover: Sky Magnitude Filter (compact bottom-anchored gauge) -->
    <section class="cm-popover cm-popover-bottom cm-popover-compact" id="cm-pop-mag" aria-label="Sky limiting magnitude" hidden>
        <div class="cm-pop-head">
            <h3><i class="fas fa-star-half-stroke me-1" aria-hidden="true"></i> Sky Magnitude</h3>
            <div class="cm-pop-head-actions">
                <span class="cm-mag-badge is-dark" id="cm-mag-sky-tag">B1-3 Dark</span>
                <output class="cm-mag-val" id="cm-mag-limit-val" for="cm-mag-limit">&le; 6.0</output>
                <button type="button" class="cm-mag-reset" id="cm-mag-reset" title="Reset magnitude limit to 6.0 (All)" aria-label="Reset magnitude limit" tabindex="-1" aria-hidden="true">
                    <i class="fas fa-rotate-left" aria-hidden="true"></i>
                </button>
                <button type="button" class="cm-mini-btn cm-pop-close" data-close-pop aria-label="Close"><i class="fas fa-times"></i></button>
            </div>
        </div>
        <div class="cm-pop-body">
            <div class="cm-mag-opts cm-mag-standalone" id="cm-mag-opts">
                <input type="range" id="cm-mag-limit" class="cm-mag-slider" min="0" max="6" step="0.1" value="6" aria-label="Limiting star magnitude">
                <div class="cm-mag-ticks" id="cm-mag-ticks" role="group" aria-label="Quick magnitude levels">
                    <button type="button" class="cm-mag-tick" data-mag="0.0" title="Magnitude <= 0.0 (Brightest beacons)">0</button>
                    <button type="button" class="cm-mag-tick" data-mag="1.0" title="Magnitude <= 1.0">1</button>
                    <button type="button" class="cm-mag-tick" data-mag="2.0" title="Magnitude <= 2.0">2</button>
                    <button type="button" class="cm-mag-tick" data-mag="3.0" title="Magnitude <= 3.0 (Inner City · Bortle 9)">3</button>
                    <button type="button" class="cm-mag-tick" data-mag="4.0" title="Magnitude <= 4.0 (City · Bortle 7-8)">4</button>
                    <button type="button" class="cm-mag-tick" data-mag="5.0" title="Magnitude <= 5.0 (Suburban · Bortle 5-6)">5</button>
                    <button type="button" class="cm-mag-tick is-active" data-mag="6.0" title="Magnitude <= 6.0 (Dark Sky · All stars)">6+</button>
                </div>
            </div>
        </div>
    </section>

    <!-- Popover: Constellation Styling -->
    <section class="cm-popover" id="cm-pop-style" aria-label="Constellation styling settings" hidden>
        <div class="cm-pop-head">
            <h3><i class="fas fa-sliders me-1" aria-hidden="true"></i> Constellation Style</h3>
            <div class="cm-pop-head-actions">
                <button type="button" class="cm-mini-btn" id="cm-style-reset" title="Reset styles to defaults">Reset</button>
                <button type="button" class="cm-mini-btn cm-pop-close" data-close-pop aria-label="Close"><i class="fas fa-times"></i></button>
            </div>
        </div>
        <div class="cm-pop-body">
            <div class="cm-style-row">
                <span class="cm-style-label">Line Colour</span>
                <div class="cm-color-group" id="cm-line-swatches">
                    <button type="button" class="cm-color-dot" data-color="#38bdf8" style="background:#38bdf8" title="Sky Blue"></button>
                    <button type="button" class="cm-color-dot" data-color="#e29f2d" style="background:#e29f2d" title="Brand Yellow"></button>
                    <button type="button" class="cm-color-dot" data-color="#10b981" style="background:#10b981" title="Emerald"></button>
                    <button type="button" class="cm-color-dot" data-color="#f8fafc" style="background:#f8fafc" title="White"></button>
                    <button type="button" class="cm-color-dot" data-color="#a78bfa" style="background:#a78bfa" title="Violet"></button>
                    <button type="button" class="cm-color-dot" data-color="#f472b6" style="background:#f472b6" title="Rose"></button>
                    <input type="color" id="cm-line-color" class="cm-color-picker" value="#38bdf8" aria-label="Custom line colour">
                </div>
            </div>

            <div class="cm-style-row">
                <label class="cm-style-label" for="cm-line-width">Line Width</label>
                <div class="cm-style-ctrl">
                    <input type="range" id="cm-line-width" min="0.5" max="4" step="0.1" value="1.2">
                    <output id="cm-line-width-val">1.2px</output>
                </div>
            </div>

            <div class="cm-style-row">
                <label class="cm-style-label" for="cm-line-opacity">Line Opacity</label>
                <div class="cm-style-ctrl">
                    <input type="range" id="cm-line-opacity" min="15" max="100" step="5" value="45">
                    <output id="cm-line-opacity-val">45%</output>
                </div>
            </div>

            <div class="cm-style-row">
                <span class="cm-style-label">Label Colour</span>
                <div class="cm-color-group" id="cm-label-swatches">
                    <button type="button" class="cm-color-dot" data-color="#e29f2d" style="background:#e29f2d" title="Brand Yellow"></button>
                    <button type="button" class="cm-color-dot" data-color="#f8fafc" style="background:#f8fafc" title="White"></button>
                    <button type="button" class="cm-color-dot" data-color="#38bdf8" style="background:#38bdf8" title="Sky Blue"></button>
                    <button type="button" class="cm-color-dot" data-color="#34d399" style="background:#34d399" title="Emerald"></button>
                    <button type="button" class="cm-color-dot" data-color="#c4b5fd" style="background:#c4b5fd" title="Lavender"></button>
                    <button type="button" class="cm-color-dot" data-color="#fb923c" style="background:#fb923c" title="Orange"></button>
                    <input type="color" id="cm-label-color" class="cm-color-picker" value="#e29f2d" aria-label="Custom label colour">
                </div>
            </div>

            <div class="cm-style-row">
                <label class="cm-style-label" for="cm-label-size">Label Size</label>
                <div class="cm-style-ctrl">
                    <input type="range" id="cm-label-size" min="9" max="18" step="1" value="11">
                    <output id="cm-label-size-val">11px</output>
                </div>
            </div>

            <div class="cm-style-row">
                <span class="cm-style-label">Label Format</span>
                <div class="cm-seg-group" id="cm-label-format" role="group" aria-label="Constellation label format">
                    <button type="button" class="cm-tab-btn is-active" data-format="name">Name</button>
                    <button type="button" class="cm-tab-btn" data-format="meaning">+ Meaning</button>
                    <button type="button" class="cm-tab-btn" data-format="code">Code</button>
                </div>
            </div>

            <div class="cm-style-row">
                <label class="cm-style-label" for="cm-star-scale">Star Size</label>
                <div class="cm-style-ctrl">
                    <input type="range" id="cm-star-scale" min="0.6" max="2.0" step="0.1" value="1.0">
                    <output id="cm-star-scale-val">1.0x</output>
                </div>
            </div>

            <div class="cm-style-row">
                <span class="cm-style-label">Const. Stars Only</span>
                <button type="button" class="cm-mini-btn" id="cm-only-const-stars" aria-pressed="false">Off (All Stars)</button>
            </div>
        </div>
    </section>

    <!-- Floating Sky Search Palette (Draggable by Header) -->
    <section id="cm-search-drawer" class="cm-search-modal" aria-hidden="true" aria-label="Search sky objects" hidden>
        <div class="cm-search-head">
            <i class="fas fa-search cm-search-ico" aria-hidden="true"></i>
            <input type="text" id="cm-search-input" class="cm-search-field" placeholder="Search Orion, Sirius, M42, Pluto, C/2025 A6, J1407 B..." autocomplete="off" spellcheck="false" aria-label="Search sky objects">
            <button type="button" class="cm-mini-btn cm-search-clear" id="cm-search-clear" aria-label="Clear search" hidden><i class="fas fa-times-circle" aria-hidden="true"></i></button>
            <span class="cm-search-count" id="cm-search-count"></span>
            <button type="button" class="cm-mini-btn" id="cm-search-close" aria-label="Close search"><i class="fas fa-times" aria-hidden="true"></i></button>
        </div>
        <div class="cm-search-tabs" id="cm-search-tabs" role="tablist" aria-label="Filter sky objects">
            <button type="button" class="cm-stab is-active" data-filter="all" role="tab" aria-selected="true">All</button>
            <button type="button" class="cm-stab" data-filter="visible" role="tab" aria-selected="false">Visible</button>
            <button type="button" class="cm-stab" data-filter="constellations" role="tab" aria-selected="false">Constellations</button>
            <button type="button" class="cm-stab" data-filter="stars" role="tab" aria-selected="false">Stars</button>
            <button type="button" class="cm-stab" data-filter="planets" role="tab" aria-selected="false">Planets</button>
            <button type="button" class="cm-stab" data-filter="comets" role="tab" aria-selected="false">Comets</button>
            <button type="button" class="cm-stab" data-filter="dsos" role="tab" aria-selected="false">Deep Sky</button>
        </div>
        <ul id="cm-search-results" class="cm-search-list" role="listbox"></ul>
    </section>

    <!-- Location Drawer (Left) -->
    <aside id="cm-location-drawer" class="cm-drawer cm-drawer-left" aria-hidden="true" aria-label="Observer location">
        <div class="cm-drawer-head">
            <h2><i class="fas fa-location-dot me-1"></i> Observer Location</h2>
            <button type="button" class="cm-mini-btn" id="cm-location-close" aria-label="Close location"><i class="fas fa-times"></i></button>
        </div>
        <div class="cm-drawer-body">
            <div class="cm-loc-current">
                <span class="cm-loc-current-k">Active</span>
                <strong id="cm-loc-label" class="cm-loc-label">Locating...</strong>
            </div>
            <button type="button" class="cm-btn cm-btn-primary" id="cm-gps-refresh">
                <i class="fas fa-crosshairs" aria-hidden="true"></i> Use My Live GPS Location
            </button>

            <form id="cm-city-form" class="cm-form-row">
                <input type="search" id="cm-city-input" class="cm-input" placeholder="Search city or town..." autocomplete="off">
                <button type="submit" class="cm-btn">Find</button>
            </form>
            <ul id="cm-city-results" class="cm-list"></ul>

            <form id="cm-coords-form" class="cm-form-row">
                <input type="number" id="cm-lat-input" class="cm-input" step="0.0001" min="-90" max="90" placeholder="Lat (-33.92)" aria-label="Latitude">
                <input type="number" id="cm-lon-input" class="cm-input" step="0.0001" min="-180" max="180" placeholder="Lon (18.42)" aria-label="Longitude">
                <button type="submit" class="cm-btn">Set</button>
            </form>

            <div>
                <div style="font-size: 11px; color: #94a3b8; margin-bottom: 5px; text-transform: uppercase; letter-spacing: 0.04em;">Quick Locations</div>
                <div class="cm-preset-grid" id="cm-presets">
                    <button type="button" class="cm-btn" data-lat="-26.2041" data-lon="28.0473" data-name="Johannesburg">Johannesburg</button>
                    <button type="button" class="cm-btn" data-lat="-33.9249" data-lon="18.4241" data-name="Cape Town">Cape Town</button>
                    <button type="button" class="cm-btn" data-lat="-29.8587" data-lon="31.0218" data-name="Durban">Durban</button>
                    <button type="button" class="cm-btn" data-lat="-33.8688" data-lon="151.2093" data-name="Sydney">Sydney</button>
                    <button type="button" class="cm-btn" data-lat="51.5072" data-lon="-0.1276" data-name="London">London</button>
                    <button type="button" class="cm-btn" data-lat="40.7128" data-lon="-74.0060" data-name="New York">New York</button>
                    <button type="button" class="cm-btn" data-lat="35.6762" data-lon="139.6503" data-name="Tokyo">Tokyo</button>
                    <button type="button" class="cm-btn" data-lat="0.0000" data-lon="0.0000" data-name="Equator (0°, 0°)">Equator</button>
                </div>
            </div>
        </div>
    </aside>

    <!-- Object Inspector Drawer (Right) -->
    <aside id="cm-inspector" class="cm-drawer cm-drawer-right" aria-hidden="true" aria-label="Selected sky object">
        <div class="cm-drawer-head">
            <h2 id="cm-insp-title">Object</h2>
            <button type="button" class="cm-mini-btn" id="cm-insp-close" aria-label="Close details"><i class="fas fa-times"></i></button>
        </div>
        <div class="cm-drawer-body">
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
                <span id="cm-insp-sub" style="font-size: 12px; color: #e29f2d; font-weight: 600;"></span>
                <span id="cm-insp-status" class="cm-item-alt is-up">Above Horizon</span>
            </div>

            <div class="cm-photo-block" id="cm-insp-photo-block">
                <p id="cm-insp-photo-status" class="cm-photo-status">Looking up image &amp; observation data...</p>
                <img id="cm-insp-img" class="cm-insp-img" alt="" title="Click to enlarge" hidden>
                <p id="cm-insp-credit" class="cm-photo-credit" hidden></p>
                <button type="button" class="cm-btn cm-btn-globe" id="cm-insp-globe" hidden>
                    <i class="fas fa-globe" aria-hidden="true"></i> Explore 3D Globe &amp; Landmarks
                </button>
            </div>

            <dl class="cm-fact-grid">
                <div><dt>Azimuth</dt><dd id="cm-insp-az">--</dd></div>
                <div><dt>Altitude</dt><dd id="cm-insp-alt">--</dd></div>
                <div><dt>Right Asc.</dt><dd id="cm-insp-ra">--</dd></div>
                <div><dt>Declination</dt><dd id="cm-insp-dec">--</dd></div>
            </dl>

            <dl id="cm-insp-obs" class="cm-fact-grid" hidden></dl>

            <p id="cm-insp-tip" class="cm-tip-text"></p>
            <p id="cm-insp-blurb" class="cm-tip-text cm-blurb-text" hidden></p>

            <div id="cm-insp-stars-wrap" hidden>
                <div style="font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; color: #94a3b8; margin-bottom: 5px;">Key Stars</div>
                <div class="cm-star-tags" id="cm-insp-stars"></div>
            </div>

            <div class="cm-actions-row">
                <button type="button" class="cm-btn cm-btn-camera" id="cm-insp-find-cam">
                    <i class="fas fa-camera" aria-hidden="true"></i> Find with Camera
                </button>
                <button type="button" class="cm-btn cm-btn-primary" id="cm-insp-guide">
                    <i class="fas fa-crosshairs" aria-hidden="true"></i> Guide
                </button>
                <button type="button" class="cm-btn" id="cm-insp-culminate">
                    <i class="fas fa-clock" aria-hidden="true"></i> Best Time
                </button>
            </div>

            <div id="cm-insp-links" class="cm-links-row" hidden></div>
        </div>
    </aside>

    <!-- Fullscreen Image Lightbox (Zoom, Pan, Rotate, Flip & Radio Galaxy Image Style Controls) -->
    <div id="cm-lightbox" class="cm-lightbox" hidden role="dialog" aria-modal="true" aria-label="Object image viewer">
        <svg class="cm-fx-svg" aria-hidden="true">
            <filter id="cm-lb-fx" x="-8%" y="-8%" width="116%" height="116%" color-interpolation-filters="sRGB">
                <feComponentTransfer result="gamma"><feFuncR type="gamma" amplitude="1" exponent="1" offset="0"/><feFuncG type="gamma" amplitude="1" exponent="1" offset="0"/><feFuncB type="gamma" amplitude="1" exponent="1" offset="0"/></feComponentTransfer>
                <feComponentTransfer in="gamma" result="clarity"><feFuncR type="table" tableValues="0 0.25 0.5 0.75 1"/><feFuncG type="table" tableValues="0 0.25 0.5 0.75 1"/><feFuncB type="table" tableValues="0 0.25 0.5 0.75 1"/></feComponentTransfer>
                <feConvolveMatrix in="clarity" order="3" kernelMatrix="0 0 0 0 1 0 0 0 0" preserveAlpha="true"/>
            </filter>
        </svg>

        <div class="cm-lb-top">
            <p id="cm-lightbox-caption" class="cm-lightbox-caption"></p>
            <button type="button" class="cm-lb-btn cm-lb-close" id="cm-lightbox-close" aria-label="Close image" title="Close (Esc)">
                <i class="fas fa-times" aria-hidden="true"></i>
            </button>
        </div>

        <div id="cm-lightbox-stage" class="cm-lb-stage">
            <img id="cm-lightbox-img" class="cm-lightbox-img" alt="" draggable="false">
        </div>

        <aside id="cm-lb-fx-panel" class="cm-lb-fx-panel" aria-label="Image style adjustments" hidden>
            <div class="cm-lb-fx-head">
                <span>Image Style</span>
                <button id="cm-lb-fx-save" class="cm-lb-fx-ico" type="button" title="Save preset" aria-label="Save preset"><i class="fas fa-floppy-disk" aria-hidden="true"></i></button>
                <button id="cm-lb-fx-del" class="cm-lb-fx-ico" type="button" title="Delete selected custom preset" aria-label="Delete preset" hidden><i class="fas fa-trash" aria-hidden="true"></i></button>
                <button id="cm-lb-fx-reset" type="button" title="Reset image style">Reset</button>
                <button id="cm-lb-fx-close" type="button" aria-label="Close image style"><i class="fas fa-times" aria-hidden="true"></i></button>
            </div>
            <div id="cm-lb-fx-save-row" class="cm-lb-fx-save" hidden>
                <input id="cm-lb-fx-name" type="text" maxlength="32" placeholder="Preset name" aria-label="Preset name">
                <button id="cm-lb-fx-save-ok" type="button" title="Save preset" aria-label="Save"><i class="fas fa-check" aria-hidden="true"></i></button>
            </div>
            <div id="cm-lb-fx-rows" class="cm-lb-fx-rows"></div>
        </aside>

        <div class="cm-lb-bar" role="toolbar" aria-label="Image viewer controls">
            <button type="button" class="cm-lb-btn" id="cm-lb-zoom-in" title="Zoom in (+)" aria-label="Zoom in"><i class="fas fa-search-plus" aria-hidden="true"></i></button>
            <button type="button" class="cm-lb-btn" id="cm-lb-zoom-out" title="Zoom out (-)" aria-label="Zoom out"><i class="fas fa-search-minus" aria-hidden="true"></i></button>
            <button type="button" class="cm-lb-btn" id="cm-lb-one-to-one" title="Actual size 1:1" aria-label="Actual size">1:1</button>
            <button type="button" class="cm-lb-btn" id="cm-lb-reset" title="Reset view (0)" aria-label="Reset view"><i class="fas fa-compress-arrows-alt" aria-hidden="true"></i></button>
            <span class="cm-lb-sep" aria-hidden="true"></span>
            <button type="button" class="cm-lb-btn" id="cm-lb-rot-left" title="Rotate left" aria-label="Rotate left"><i class="fas fa-undo" aria-hidden="true"></i></button>
            <button type="button" class="cm-lb-btn" id="cm-lb-rot-right" title="Rotate right (R)" aria-label="Rotate right"><i class="fas fa-redo" aria-hidden="true"></i></button>
            <button type="button" class="cm-lb-btn" id="cm-lb-flip-x" title="Flip horizontal" aria-label="Flip horizontal"><i class="fas fa-arrows-alt-h" aria-hidden="true"></i></button>
            <button type="button" class="cm-lb-btn" id="cm-lb-flip-y" title="Flip vertical" aria-label="Flip vertical"><i class="fas fa-arrows-alt-v" aria-hidden="true"></i></button>
            <span class="cm-lb-sep" aria-hidden="true"></span>
            <span class="cm-lb-zoom-val" id="cm-lb-zoom-val">100%</span>
            <select id="cm-lb-style-select" class="cm-lb-select" aria-label="Image style preset" title="Image style preset"></select>
            <button type="button" class="cm-lb-btn cm-lb-fx-btn" id="cm-lb-fx-toggle" aria-expanded="false" title="Adjust image style sliders">
                <i class="fas fa-sliders" aria-hidden="true"></i>
                <span>Style</span>
            </button>
            <button type="button" class="cm-lb-btn cm-lb-globe-btn" id="cm-lb-globe" title="Open interactive 3D globe with craters &amp; landmarks" hidden>
                <i class="fas fa-globe" aria-hidden="true"></i>
                <span>3D Globe</span>
            </button>
        </div>
    </div>

    <!-- Interactive 3D Planetary & Lunar Globe Explorer (launched alongside real photos) -->
    <div id="cm-globe-modal" class="cm-globe-modal" hidden role="dialog" aria-modal="true" aria-label="Interactive 3D planetary globe">
        <div class="cm-globe-top">
            <div class="cm-globe-title-wrap">
                <strong id="cm-globe-title" class="cm-globe-title">Moon 3D Globe</strong>
                <span id="cm-globe-sub" class="cm-globe-sub"></span>
            </div>
            <div class="cm-globe-top-actions">
                <select id="cm-globe-body-select" class="cm-globe-select" aria-label="Switch solar system body"></select>
                <button type="button" class="cm-lb-btn cm-globe-photo-btn" id="cm-globe-photo" title="Return to real photograph" hidden>
                    <i class="fas fa-image" aria-hidden="true"></i>
                    <span>Photo</span>
                </button>
                <button type="button" class="cm-lb-btn cm-lb-close" id="cm-globe-close" aria-label="Close 3D globe" title="Close (Esc)">
                    <i class="fas fa-times" aria-hidden="true"></i>
                </button>
            </div>
        </div>

        <div class="cm-globe-stage">
            <canvas id="cm-globe-gl" class="cm-globe-canvas"></canvas>
            <canvas id="cm-globe-hud" class="cm-globe-canvas cm-globe-hud"></canvas>

            <!-- Selected Feature Info Pill -->
            <div id="cm-globe-info" class="cm-globe-info" hidden>
                <div class="cm-globe-info-head">
                    <span id="cm-globe-info-cat" class="cm-globe-info-cat">Crater</span>
                    <button type="button" class="cm-mini-btn" id="cm-globe-info-close" aria-label="Close feature info">
                        <i class="fas fa-times" aria-hidden="true"></i>
                    </button>
                </div>
                <strong id="cm-globe-info-name" class="cm-globe-info-name"></strong>
                <div id="cm-globe-info-meta" class="cm-globe-info-meta"></div>
                <p id="cm-globe-info-desc" class="cm-globe-info-desc"></p>
            </div>

            <!-- Collapsible Landmark Quick-Jump Drawer -->
            <aside id="cm-globe-list-panel" class="cm-globe-list-panel" hidden aria-label="Surface landmarks">
                <div class="cm-globe-list-head">
                    <span><i class="fas fa-map-pin" aria-hidden="true"></i> Surface Landmarks</span>
                    <button type="button" class="cm-mini-btn" id="cm-globe-list-close" aria-label="Close landmarks">
                        <i class="fas fa-times" aria-hidden="true"></i>
                    </button>
                </div>
                <ul id="cm-globe-list-items" class="cm-globe-list-items"></ul>
            </aside>
        </div>

        <div class="cm-globe-bar" role="toolbar" aria-label="3D globe controls">
            <button type="button" class="cm-globe-ctl is-active" id="cm-globe-btn-bounds" aria-pressed="true" title="Toggle region &amp; crater boundaries">
                <i class="fas fa-draw-polygon" aria-hidden="true"></i><span>Boundaries</span>
            </button>
            <button type="button" class="cm-globe-ctl is-active" id="cm-globe-btn-labels" aria-pressed="true" title="Toggle crater &amp; landmark labels">
                <i class="fas fa-tags" aria-hidden="true"></i><span>Labels</span>
            </button>
            <button type="button" class="cm-globe-ctl" id="cm-globe-btn-grid" aria-pressed="false" title="Toggle latitude &amp; longitude grid">
                <i class="fas fa-table-cells" aria-hidden="true"></i><span>Grid</span>
            </button>
            <button type="button" class="cm-globe-ctl" id="cm-globe-btn-phase" aria-pressed="false" title="Switch between Full Lit and Live Sun Phase">
                <i class="fas fa-circle-half-stroke" aria-hidden="true"></i><span>Full Lit</span>
            </button>
            <button type="button" class="cm-globe-ctl" id="cm-globe-btn-spin" aria-pressed="false" title="Toggle gentle globe rotation">
                <i class="fas fa-rotate" aria-hidden="true"></i><span>Spin</span>
            </button>
            <button type="button" class="cm-globe-ctl" id="cm-globe-btn-list" aria-expanded="false" title="Browse &amp; jump to surface landmarks">
                <i class="fas fa-list-ul" aria-hidden="true"></i><span>Landmarks</span>
            </button>
            <span class="cm-lb-sep" aria-hidden="true"></span>
            <button type="button" class="cm-globe-ctl cm-globe-ico" id="cm-globe-zoom-out" title="Zoom out" aria-label="Zoom out"><i class="fas fa-minus" aria-hidden="true"></i></button>
            <button type="button" class="cm-globe-ctl cm-globe-ico" id="cm-globe-reset" title="Reset view" aria-label="Reset view"><i class="fas fa-compress-arrows-alt" aria-hidden="true"></i></button>
            <button type="button" class="cm-globe-ctl cm-globe-ico" id="cm-globe-zoom-in" title="Zoom in" aria-label="Zoom in"><i class="fas fa-plus" aria-hidden="true"></i></button>
        </div>
    </div>
    <noscript><p style="padding: 1rem; color: #e2e8f0;">Enable JavaScript to use the interactive Sky Chart featuring all 88 IAU constellations, planets, dwarf planets, comets, deep-sky objects, local horizon grid, and mobile gyroscope sky aiming. Return to <a href="index.php">Sol-Earth Dashboard</a> or <a href="cards-index.php">All Tools</a>.</p></noscript>
</main>

<script type="module" src="assets/js/components/constellation-map.mjs?v=<?= $cmJsVer ?>"></script>
</body>
</html>

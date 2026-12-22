<?php
header("Content-Security-Policy: connect-src 'self' data: blob:");
require_once __DIR__ . '/includes/functions.php';
require_once __DIR__ . '/includes/seo.php';
$rawAppName = (string)(getConfig('app_name') ?? 'Sol-Earth Dashboard');
$appName = htmlspecialchars($rawAppName, ENT_QUOTES, 'UTF-8');
$cssVer = filemtime(__DIR__ . '/assets/css/style.css');
$rgCssVer = filemtime(__DIR__ . '/assets/css/radio-galaxy.css');
$rgJsVer = filemtime(__DIR__ . '/assets/js/components/radio-galaxy.mjs');
?>
<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<?php renderSeoHead([
    'title' => 'Radio Galaxy Explorer: Roman WFI, Gaia DR4, NVSS & VLASS | ' . $rawAppName,
    'description' => 'Compare optical and radio sky surveys including Roman WFI, DSS2, 2MASS, WISE, NVSS, VLASS, and Gaia DR4 overlays on Fornax A and MGCLS radio galaxies.',
    'keywords' => 'radio galaxy explorer, Roman WFI, Gaia DR4, NVSS, VLASS, SUMSS, TGSS, MGCLS, Fornax A, optical radio sky comparison, astronomy citizen science',
    'path' => 'radio-galaxy-explorer.php',
    'image' => 'assets/images/seo/og-radio-galaxy.png',
    'image_alt' => 'Radio Galaxy Explorer on ' . $rawAppName,
    'schema_type' => 'WebApplication',
    'application_category' => 'ScienceApplication',
    'features' => [
        'Synchronized split-pane optical and radio celestial sky viewers',
        'Optical surveys: DSS2, 2MASS, WISE, PanSTARRS, and Roman WFI footprints',
        'Radio surveys: NVSS, VLASS, SUMSS, TGSS, and VLA FIRST',
        'Gaia DR4 star overlays, candidate host marking, notes, and JSON export',
        'Curated radio galaxy examples including Fornax A and the MGCLS catalogue',
    ],
    'breadcrumbs' => [
        ['name' => $rawAppName, 'path' => ''],
        ['name' => 'All Tools', 'path' => 'cards-index.php'],
        ['name' => 'Radio Galaxy Explorer', 'path' => 'radio-galaxy-explorer.php'],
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
<link rel="stylesheet" href="assets/css/radio-galaxy.css?v=<?= $rgCssVer ?>">
</head>
<body class="radio-page">
<header class="header">
    <div class="container-fluid">
        <div class="row align-items-center">
            <div class="col-md-4">
                <h1 class="mb-0 d-flex align-items-center gap-2">
                    <a href="index.php" style="color: inherit; text-decoration: none; display: flex; align-items: center; gap: 0.5rem;">
                        <img src="assets/images/Geophysics Dashboard Logo.png" alt="<?= $appName ?> Logo" height="24">
                        <?= $appName ?>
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
                    <a href="about.php?tool=radio-galaxy-explorer" class="btn btn-outline-secondary" title="About Radio Galaxy Explorer">
                        <i class="fas fa-circle-info"></i> About
                    </a>
                    <button class="btn btn-outline-secondary" id="btn-theme-toggle" type="button" title="Toggle Theme">
                        <i class="fas fa-moon" id="theme-icon"></i>
                    </button>
                </div>
            </div>
        </div>
    </div>
</header>

<main class="rg-stage" id="rg-stage">
    <svg class="rg-fx-svg" aria-hidden="true">
        <filter id="rg-fx-optical" x="-8%" y="-8%" width="116%" height="116%" color-interpolation-filters="sRGB">
            <feComponentTransfer result="gamma"><feFuncR type="gamma" amplitude="1" exponent="1" offset="0"/><feFuncG type="gamma" amplitude="1" exponent="1" offset="0"/><feFuncB type="gamma" amplitude="1" exponent="1" offset="0"/></feComponentTransfer>
            <feComponentTransfer in="gamma" result="clarity"><feFuncR type="table" tableValues="0 0.25 0.5 0.75 1"/><feFuncG type="table" tableValues="0 0.25 0.5 0.75 1"/><feFuncB type="table" tableValues="0 0.25 0.5 0.75 1"/></feComponentTransfer>
            <feConvolveMatrix in="clarity" order="3" kernelMatrix="0 0 0 0 1 0 0 0 0" preserveAlpha="true"/>
        </filter>
        <filter id="rg-fx-radio" x="-8%" y="-8%" width="116%" height="116%" color-interpolation-filters="sRGB">
            <feComponentTransfer result="gamma"><feFuncR type="gamma" amplitude="1" exponent="1" offset="0"/><feFuncG type="gamma" amplitude="1" exponent="1" offset="0"/><feFuncB type="gamma" amplitude="1" exponent="1" offset="0"/></feComponentTransfer>
            <feComponentTransfer in="gamma" result="clarity"><feFuncR type="table" tableValues="0 0.25 0.5 0.75 1"/><feFuncG type="table" tableValues="0 0.25 0.5 0.75 1"/><feFuncB type="table" tableValues="0 0.25 0.5 0.75 1"/></feComponentTransfer>
            <feConvolveMatrix in="clarity" order="3" kernelMatrix="0 0 0 0 1 0 0 0 0" preserveAlpha="true"/>
        </filter>
    </svg>
    <p id="rg-tip" class="rg-tip" hidden></p>
    <div class="rg-view-grid">
        <section class="rg-pane">
            <div id="rg-optical" class="rg-sky" aria-label="Optical celestial viewer"></div>
            <div class="rg-chip-row">
                <button class="rg-fx" type="button" data-side="optical" title="Effects" aria-label="Optical effects" aria-expanded="false"><i class="fas fa-sliders" aria-hidden="true"></i></button>
                <label class="rg-chip">
                    <span class="rg-chip-k">Optical</span>
                    <select id="rg-optical-survey" aria-label="Optical survey">
                        <option value="dss2">DSS2 Red</option>
                        <option value="dss2b">DSS2 Blue</option>
                        <option value="dss2ir">DSS2 IR</option>
                        <option value="2mass">2MASS J</option>
                        <option value="2massh">2MASS H</option>
                        <option value="2massk">2MASS K</option>
                        <option value="wise">WISE 3.4</option>
                        <option value="panstarrs">PanSTARRS g</option>
                        <option value="roman">Roman WFI</option>
                    </select>
                    <span id="rg-underlay" class="rg-chip-read" hidden>DSS2 Red</span>
                    <span id="rg-optical-status" class="rg-chip-state" hidden></span>
                </label>
            </div>
        </section>
        <div id="rg-split" class="rg-split" role="separator" aria-orientation="vertical" aria-valuemin="18" aria-valuemax="82" aria-valuenow="50" tabindex="0" title="Drag to resize">
            <button id="rg-split-reset" type="button" title="Reset" aria-label="Reset split"><i class="fas fa-undo" aria-hidden="true"></i></button>
        </div>
        <section class="rg-pane">
            <div id="rg-radio" class="rg-sky" aria-label="Radio celestial viewer"></div>
            <div class="rg-chip-row">
                <label class="rg-chip">
                    <span class="rg-chip-k">Radio</span>
                    <select id="rg-radio-survey" aria-label="Radio survey">
                        <option value="nvss">NVSS</option>
                        <option value="vlass">VLASS</option>
                        <option value="sumss">SUMSS</option>
                        <option value="tgss">TGSS</option>
                        <option value="first">VLA FIRST</option>
                    </select>
                    <span id="rg-radio-status" class="rg-chip-state" hidden></span>
                </label>
                <button class="rg-fx" type="button" data-side="radio" title="Effects" aria-label="Radio effects" aria-expanded="false"><i class="fas fa-sliders" aria-hidden="true"></i></button>
            </div>
        </section>
    </div>

    <div id="rg-fx" class="rg-fx-panel" hidden>
        <div class="rg-fx-head">
            <span id="rg-fx-title"></span>
            <button id="rg-fx-save" class="rg-ico" type="button" title="Save preset" aria-label="Save preset"><i class="fas fa-floppy-disk" aria-hidden="true"></i></button>
            <button id="rg-fx-presets" class="rg-ico" type="button" title="Presets" aria-label="Presets" aria-expanded="false"><i class="fas fa-bookmark" aria-hidden="true"></i></button>
            <button id="rg-fx-reset" type="button" title="Reset effects">Reset</button>
            <button id="rg-fx-close" type="button" aria-label="Close effects">Close</button>
        </div>
        <div id="rg-fx-save-row" class="rg-fx-save" hidden>
            <input id="rg-fx-name" type="text" maxlength="32" placeholder="Preset name" aria-label="Preset name">
            <button id="rg-fx-save-ok" type="button" title="Save" aria-label="Save"><i class="fas fa-check" aria-hidden="true"></i></button>
        </div>
        <div id="rg-fx-list" class="rg-fx-list" hidden></div>
        <div id="rg-fx-rows"></div>
    </div>
    <div class="rg-readout">
        <p id="rg-coordinates" class="rg-coordinates"></p>
        <p id="rg-status" class="rg-status" role="status" aria-live="polite">Loading the local sky viewer…</p>
    </div>

    <div class="rg-dock" id="rg-dock">
    <div class="rg-hud">
        <div class="rg-hud-side rg-hud-left">
            <button id="rg-fullscreen" class="rg-bare" type="button" aria-pressed="false" title="Fullscreen">
                <i class="fas fa-expand" aria-hidden="true"></i>
                <span class="rg-fs-label">Fullscreen</span>
            </button>
        </div>
        <button id="rg-grip" class="rg-bare rg-grip" type="button" aria-label="Drag toolbar" title="Drag"><i class="fas fa-grip-lines" aria-hidden="true"></i></button>
        <button id="rg-hud-fold" class="rg-bare" type="button" aria-pressed="false" aria-label="Collapse toolbar" title="Collapse"><i class="fas fa-chevron-down" aria-hidden="true"></i></button>
        <div class="rg-hud-side rg-hud-right">
        <button id="rg-prev" class="rg-bare" type="button" disabled aria-label="Previous source"><i class="fas fa-chevron-left" aria-hidden="true"></i></button>
        <button id="rg-name" class="rg-name" type="button" disabled aria-haspopup="dialog" aria-expanded="false" aria-controls="rg-picker">
            <i class="fas fa-search" aria-hidden="true"></i>
            <span id="rg-name-label">Search</span>
        </button>
        <button id="rg-next" class="rg-bare" type="button" disabled aria-label="Next source"><i class="fas fa-chevron-right" aria-hidden="true"></i></button>
        <span class="rg-sep" aria-hidden="true"></span>
        <label class="rg-field rg-blend">Width
            <span class="rg-inline">
                <input id="rg-fov" type="range" min="0.08" max="120" step="0.05" value="10" aria-label="Width in arcminutes" disabled>
                <output id="rg-fov-value">10′</output>
            </span>
        </label>
        <label class="rg-field rg-blend">Blend
            <span class="rg-inline">
                <input id="rg-opacity" type="range" min="0" max="100" value="0" aria-label="Radio on optical">
                <output id="rg-opacity-value">0%</output>
            </span>
        </label>
        <span class="rg-sep" aria-hidden="true"></span>
        <button id="rg-reset" class="rg-bare rg-labeled" type="button" disabled aria-pressed="true" aria-label="Purple cursor" title="Purple cursor"><i class="fas fa-crosshairs" aria-hidden="true"></i><span>Purple</span></button>
        <button id="rg-labels" class="rg-bare rg-labeled" type="button" disabled aria-pressed="true" title="Names, Gaia stars, and the Roman outline"><i class="fas fa-tag" aria-hidden="true"></i><span>Names</span></button>
        <button id="rg-grid" class="rg-bare rg-labeled" type="button" disabled aria-pressed="false" title="Grid"><i class="fas fa-border-all" aria-hidden="true"></i><span>Grid</span></button>
        <button id="rg-evidence" class="rg-solid" type="button" aria-expanded="false" aria-controls="rg-drawer"><i class="fas fa-folder-open" aria-hidden="true"></i><span>Evidence</span></button>
        </div>
    </div>
    </div>

    <div id="rg-picker" class="rg-picker" hidden>
        <div class="rg-picker-panel" role="dialog" aria-modal="true" aria-labelledby="rg-picker-title">
            <div class="rg-picker-head">
                <h2 id="rg-picker-title">Galaxies</h2>
                <span id="rg-picker-count"></span>
                <button id="rg-picker-close" class="rg-bare" type="button" aria-label="Close"><i class="fas fa-times" aria-hidden="true"></i></button>
            </div>
            <input id="rg-query" type="search" placeholder="Search" autocomplete="off" aria-label="Search galaxies" aria-controls="rg-suggest">
            <div id="rg-cover" class="rg-cover" role="group" aria-label="Coverage">
                <button type="button" data-cover="all" aria-pressed="true">All</button>
                <button type="button" data-cover="roman">Roman</button>
                <button type="button" data-cover="gaia">Gaia</button>
                <button type="button" data-cover="nvss">NVSS</button>
                <button type="button" data-cover="vlass">VLASS</button>
                <button type="button" data-cover="sumss">SUMSS</button>
                <button type="button" data-cover="first">FIRST</button>
                <button type="button" data-cover="tgss">TGSS</button>
                <button type="button" data-cover="2mass">2MASS</button>
                <button type="button" data-cover="wise">WISE</button>
                <button type="button" data-cover="panstarrs">PanSTARRS</button>
            </div>
            <div id="rg-examples" class="rg-examples" hidden>
                <span class="rg-examples-k">Examples</span>
                <div id="rg-example-list"></div>
            </div>
            <ul id="rg-suggest" class="rg-picker-grid" role="listbox"></ul>
        </div>
    </div>

    <aside id="rg-object" class="rg-object" aria-hidden="true" aria-label="Selected object">
        <div class="rg-drawer-head">
            <h2 id="rg-object-name"></h2>
            <button id="rg-object-close" type="button" aria-label="Close object">Close</button>
        </div>
        <p id="rg-object-photo" class="rg-note"></p>
        <img id="rg-object-img" alt="" title="Open" hidden>
        <p id="rg-object-credit" class="rg-note"></p>
        <p id="rg-object-blurb" class="rg-note"></p>
        <dl id="rg-object-facts"></dl>
        <div id="rg-object-links" class="rg-actions"></div>
    </aside>
    <div id="rg-lightbox" class="rg-lightbox" hidden>
        <button id="rg-lightbox-close" type="button">Close</button>
        <img id="rg-lightbox-img" alt="">
    </div>
    <aside id="rg-drawer" class="rg-drawer" aria-hidden="true" aria-label="Evidence and provenance">
        <div class="rg-drawer-head">
            <h2>Evidence</h2>
            <button id="rg-drawer-close" type="button" aria-label="Close evidence">Close</button>
        </div>
        <div id="rg-beam" class="rg-beam-row">
            <span class="rg-ring" aria-hidden="true"></span>
            <span id="rg-beam-text"></span>
        </div>
        <div class="rg-actions">
            <button id="rg-candidate" type="button" disabled title="Add mark at centre"><i class="fas fa-plus" aria-hidden="true"></i></button>
        </div>
        <ul id="rg-marks" class="rg-mark-list"></ul>
        <label for="rg-notes">Notes</label>
        <textarea id="rg-notes" rows="4" maxlength="10000" disabled></textarea>
        <p id="rg-save-status" class="rg-note" role="status"></p>
        <div class="rg-actions">
            <button id="rg-link" type="button" disabled title="Copy a link to this view"><i class="fas fa-link" aria-hidden="true"></i> Copy link</button>
            <button id="rg-export" type="button" disabled title="Download this view as JSON"><i class="fas fa-download" aria-hidden="true"></i> JSON</button>
        </div>
        <div id="rg-metadata"></div>
        <div id="rg-nearby"></div>
        <div id="rg-field"></div>
        <div id="rg-downloads" class="rg-actions"></div>
        <div class="rg-actions">
            <a id="rg-legacy" target="_blank" rel="noopener noreferrer">Legacy DR10</a>
            <a id="rg-simbad" target="_blank" rel="noopener noreferrer">SIMBAD</a>
        </div>
    </aside>
    <noscript><p class="rg-noscript">JavaScript and WebGL2 are required. Original FITS files are listed in <a href="data/radio-galaxy/manifest.json">the source manifest</a>.</p></noscript>
</main>

<script type="module" src="assets/js/components/radio-galaxy.mjs?v=<?= $rgJsVer ?>"></script>
</body>
</html>

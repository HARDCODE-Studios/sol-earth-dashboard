<?php
require_once __DIR__ . '/includes/functions.php';
require_once __DIR__ . '/includes/seo.php';
$rawAppName = (string)(getConfig('app_name') ?? 'Sol-Earth Dashboard');
$appName = htmlspecialchars($rawAppName, ENT_QUOTES, 'UTF-8');
$cssVer = filemtime(__DIR__ . '/assets/css/style.css');
$avCss = filemtime(__DIR__ . '/assets/css/aavso.css');
$nbJs = filemtime(__DIR__ . '/assets/js/components/aavso-notebook.js');
$avJs = filemtime(__DIR__ . '/assets/js/components/aavso-observer.js');
$skyJs = filemtime(__DIR__ . '/assets/js/components/aavso-sky.mjs');
?>
<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<?php renderSeoHead([
    'title' => 'AAVSO Variable Star Observer & Visual Photometry Notebook | ' . $rawAppName,
    'description' => 'Visual variable-star observing notebook with interactive DSS2 and 2MASS finder charts, AAVSO comparison stars, blind estimates, and photo overlays.',
    'keywords' => 'AAVSO observer, variable star observing, visual photometry, AAVSO finder charts, VSP comparison stars, magnitude estimate notebook, amateur astronomy',
    'path' => 'aavso-observer.php',
    'image' => 'assets/images/seo/og-aavso-observer.png',
    'image_alt' => 'AAVSO Variable Star Observer on ' . $rawAppName,
    'schema_type' => 'WebApplication',
    'application_category' => 'ScienceApplication',
    'features' => [
        'Interactive DSS2 and 2MASS finder charts with RA/Dec grid and FOV zoom',
        'AAVSO Variable Star Plotter (VSP) comparison star overlays',
        'Blind visual magnitude estimation notebook for unbiased photometry',
        'Side-by-side or blended phone/camera photo comparison against sky charts',
        'Campaign target list and nightly observing checklist',
    ],
    'breadcrumbs' => [
        ['name' => $rawAppName, 'path' => ''],
        ['name' => 'All Tools', 'path' => 'cards-index.php'],
        ['name' => 'AAVSO Observer', 'path' => 'aavso-observer.php'],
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
<link rel="stylesheet" href="assets/css/radio-galaxy.css?v=<?= filemtime(__DIR__ . '/assets/css/radio-galaxy.css') ?>">
<link rel="stylesheet" href="assets/css/aavso.css?v=<?= $avCss ?>">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/viewerjs@1.11.6/dist/viewer.min.css">
</head>
<body class="av-page">
<header class="header">
    <div class="container-fluid">
        <div class="row align-items-center">
            <div class="col-md-6">
                <h1 class="mb-0">
                    <a href="index.php" style="color: inherit; text-decoration: none;">
                        <img src="assets/images/Geophysics Dashboard Logo.png" alt="<?= $appName ?> Logo" height="24">
                        <?= $appName ?>
                    </a>
                </h1>
            </div>
            <div class="col-md-6 text-end av-tools navbar-buttons">
                <a href="index.php" class="btn btn-sm btn-outline-secondary"><i class="fas fa-home"></i> Dashboard</a>
                <a href="cards-index.php" class="btn btn-sm btn-outline-secondary"><i class="fas fa-th-large"></i> All Tools</a>
                <a href="about.php?tool=aavso-observer" class="btn btn-sm btn-outline-secondary" title="About AAVSO Observer"><i class="fas fa-circle-info"></i> About</a>
                <button class="btn btn-sm btn-outline-secondary" id="btn-whats-this" type="button" title="Glossary"><i class="fas fa-book"></i> Glossary</button>
                <button class="btn btn-sm btn-outline-secondary" id="btn-theme-toggle" type="button" title="Toggle theme"><i class="fas fa-moon" id="theme-icon"></i></button>
            </div>
        </div>
    </div>
</header>
<main class="av-stage" id="av-stage">
    <p id="av-tip" class="rg-tip" hidden></p>
    <div id="av-sky-wrap">
        <div id="av-sky" class="rg-sky" aria-label="Drag to pan. Scroll or buttons to zoom.">
            <p id="av-sky-readout" class="av-sky-readout"></p>
        </div>
        <img id="av-photo-layer" class="av-photo-layer" alt="" hidden>
        <div class="rg-chip-row">
            <label class="rg-chip" data-tip="Background survey. DSS2 Red is the usual chart look.">
                <span class="rg-chip-k">Survey</span>
                <select id="av-survey" aria-label="Survey">
                    <option value="DSS2 Red">DSS2 Red</option>
                    <option value="DSS2 Blue">DSS2 Blue</option>
                    <option value="DSS2 IR">DSS2 IR</option>
                    <option value="2MASS-J">2MASS J</option>
                </select>
            </label>
        </div>
        <div class="rg-dock" id="av-sky-tools">
            <div class="rg-hud">
                <button type="button" class="rg-bare" id="av-open-targets" data-tip="Targets. Campaign stars and lookup." aria-label="Targets"><i class="fas fa-list"></i></button>
                <button type="button" class="rg-bare" id="av-open-estimate" data-tip="Estimate. Magnitude, comps, and chart for this star." aria-label="Estimate"><i class="fas fa-pen"></i></button>
                <span class="rg-sep" aria-hidden="true"></span>
                <label class="rg-field rg-blend" data-tip="Field width in arcminutes. Smaller is more zoomed in.">Width
                    <span class="rg-inline">
                        <input id="av-fov" type="range" min="5" max="120" step="1" value="30" aria-label="Width in arcminutes">
                        <output id="av-fov-value">30′</output>
                    </span>
                </label>
                <label class="rg-field rg-blend" id="av-blend-wrap" data-tip="How strongly the phone photo covers the sky." hidden>Blend
                    <span class="rg-inline">
                        <input id="av-blend" type="range" min="0" max="100" value="45" aria-label="Photo blend">
                        <output id="av-blend-value">45%</output>
                    </span>
                </label>
                <span class="rg-sep" aria-hidden="true"></span>
                <button type="button" class="rg-bare" id="av-toggle-comps" aria-pressed="true" data-tip="Comparison stars from the AAVSO chart.">Comps</button>
                <button type="button" class="rg-bare" id="av-toggle-vars" aria-pressed="true" data-tip="Other named variable stars in this field.">Variables</button>
                <button type="button" class="rg-bare" id="av-toggle-labels" aria-pressed="true" data-tip="Show or hide the names on the map." aria-label="Labels"><i class="fas fa-tag"></i></button>
                <button type="button" class="rg-bare" id="av-grid" aria-pressed="true" data-tip="Right ascension and declination grid." aria-label="Grid"><i class="fas fa-border-all"></i></button>
                <button type="button" class="rg-bare" id="av-mark" aria-pressed="false" data-tip="Save a point on the sky, then click the star or empty spot." aria-label="Mark point"><i class="fas fa-map-marker-alt"></i></button>
                <select id="av-var-mode" hidden>
                    <option value="named" selected>Named stars</option>
                </select>
                <button type="button" class="rg-bare" id="av-fx-open" data-tip="Brightness, contrast, and colour of the sky image." aria-label="Image settings"><i class="fas fa-sliders"></i></button>
                <button type="button" class="rg-solid" id="av-add-photo" data-tip="Add a phone photo beside the chart, or lay it over the sky.">Add comparison photo</button>
                <input id="av-photo-map" type="file" accept="image/*" hidden>
                <input type="checkbox" id="av-show-comps" checked hidden>
                <input type="checkbox" id="av-show-vars" checked hidden>
                <input type="checkbox" id="av-show-labels" checked hidden>
            </div>
        </div>
        <div id="av-fx" class="rg-fx-panel" hidden>
            <div class="rg-fx-head">
                <span>Image</span>
                <button type="button" id="av-fx-reset">Reset</button>
                <button type="button" id="av-fx-close" aria-label="Close">Close</button>
            </div>
            <div id="av-fx-rows"></div>
        </div>
        <p id="av-sky-status" class="rg-status">Loading field…</p>
        <div id="av-poi" class="av-poi" hidden>
            <div id="av-poi-list"></div>
        </div>
        <p id="av-sky-tip" class="av-sky-tip" hidden></p>
    </div>
    <div id="av-photo-pane" hidden><img id="av-photo-side" alt="Your photo"></div>
    <aside id="av-drawer-targets" class="av-drawer av-drawer-left" hidden>
        <div class="av-pane-head">
            <h2>Targets</h2>
            <button type="button" class="rg-bare" id="av-close-targets" aria-label="Close"><i class="fas fa-times"></i></button>
        </div>
        <form id="av-search" class="av-search">
            <input id="av-name" maxlength="40" placeholder="Star name" required>
            <button type="submit" aria-label="Look up"><i class="fas fa-search"></i></button>
        </form>
        <div class="av-pane-head">
            <label class="av-check" title="70 mm reach filter"><input id="av-scope" type="checkbox"> 70 mm</label>
            <span class="av-note" id="av-place"></span>
        </div>
        <div id="av-scope-note" class="av-scope" hidden>
            <label class="av-check"><input id="av-hide-faint" type="checkbox"> Hide faint</label>
        </div>
        <div id="av-list" class="av-list"></div>
        <details class="av-details">
            <summary>First targets</summary>
            <div id="av-first"></div>
        </details>
    </aside>
    <aside id="av-drawer-log" class="av-drawer av-drawer-right" hidden>
        <div class="av-pane-head">
            <h2 id="av-title">Star</h2>
            <button type="button" class="rg-bare" id="av-close-estimate" aria-label="Close"><i class="fas fa-times"></i></button>
        </div>
        <div class="av-switch" role="tablist">
            <button type="button" id="av-tab-observe" class="is-on">Star</button>
            <button type="button" id="av-tab-log">Add observation</button>
            <button type="button" id="av-tab-review">Review</button>
            <button type="button" id="av-tab-guide">Guide</button>
        </div>

        <div id="av-panel-observe">
            <div class="av-meta" id="av-meta"></div>
            <p id="av-vsx" class="av-note" hidden></p>
            <div id="av-campaign-now" class="av-campaign-now" hidden></div>
            <div id="av-alt-wrap" class="av-alt" hidden>
                <svg id="av-alt" viewBox="0 0 120 68" aria-hidden="true">
                    <path d="M14 60 A46 46 0 0 1 106 60" fill="none" stroke="currentColor" stroke-width="1"></path>
                    <line id="av-alt-hand" x1="60" y1="60" x2="60" y2="60" stroke="currentColor" stroke-width="2"></line>
                </svg>
                <p id="av-alt-text" class="av-note"></p>
            </div>
            <div id="av-research-box" hidden>
                <button type="button" class="btn btn-sm btn-outline-secondary" id="av-research">Research history</button>
                <p id="av-research-warn" class="av-note" hidden>AAVSO says to submit your own estimate before looking at other observers. Their data can bias you.</p>
                <button type="button" class="btn btn-sm btn-outline-success" id="av-research-show" hidden>Show other observers</button>
            </div>
            <p id="av-curve-label" class="av-note" hidden></p>
            <canvas id="av-curve" class="av-curve" hidden></canvas>
            <div id="av-chart-box" class="av-chart-box" hidden>
                <div class="av-chart-head">
                    <p class="av-note" id="av-chart-meta"></p>
                    <button type="button" class="btn btn-sm btn-outline-success" id="av-suggest-comps">Suggest comps</button>
                </div>
                <div id="av-comp-list" class="av-comp-list"></div>
                <p id="av-bracket" class="av-note" hidden></p>
                <details class="av-details">
                    <summary>Official VSP chart image</summary>
                    <figure class="av-vsp-fig">
                        <img id="av-vsp-img" alt="AAVSO VSP chart" loading="lazy">
                    </figure>
                </details>
            </div>
            <details class="av-details" id="av-finders-wrap" hidden>
                <summary>Old DSS snapshots</summary>
            <div class="av-finders" id="av-finders">
                <figure>
                    <span class="av-frame">
                        <img id="av-wide" alt="Historical DSS finder, wide field">
                        <span class="av-mark" aria-hidden="true"></span>
                    </span>
                    <figcaption class="av-note">Historical DSS, wide field. Not tonight.</figcaption>
                </figure>
                <figure>
                    <span class="av-frame">
                        <img id="av-narrow" alt="Historical DSS finder, narrow field">
                        <span class="av-mark" aria-hidden="true"></span>
                    </span>
                    <figcaption class="av-note">Narrow</figcaption>
                </figure>
            </div>
            </details>
        </div>
        <div id="av-panel-log" hidden>
            <form id="av-log" class="av-form">
                <div class="av-span">
                    <div class="av-switch" id="av-status">
                        <button type="button" id="av-status-practice" class="is-on"><span class="glossary-term-highlight" data-glossary-key="practice_estimate">Practice</span></button>
                        <button type="button" id="av-status-real"><span class="glossary-term-highlight" data-glossary-key="real_estimate">Real</span></button>
                    </div>
                    <p class="av-note">Practice stays local. Real is a real estimate. Nothing is sent to AAVSO from here.</p>
                </div>
                <label>Observed
                    <input id="av-obs-local" type="datetime-local" step="1">
                </label>
                <label>Offset
                    <input id="av-offset" type="text" maxlength="6" spellcheck="false" inputmode="text" placeholder="+00:00">
                </label>
                <div class="av-span av-time-row">
                    <button type="button" class="btn btn-sm btn-outline-secondary" id="av-now">Use clock now</button>
                    <span id="av-utc" class="av-note">Time not set</span>
                </div>
                <label><span class="glossary-term-highlight" data-glossary-key="magnitude">Magnitude</span>
                    <input id="av-mag" type="text" inputmode="decimal" maxlength="8" autocomplete="off" spellcheck="false">
                </label>
                <label class="av-check av-check-end"><input id="av-faint" type="checkbox"> <span class="glossary-term-highlight" data-glossary-key="fainter_than">Fainter than</span></label>
                <label><span class="glossary-term-highlight" data-glossary-key="observer_code">Observer code</span>
                    <input id="av-obscode" type="text" maxlength="20" autocomplete="off" spellcheck="false">
                    <a href="https://apps.aavso.org/v2/" target="_blank" rel="noopener noreferrer">Find your code in the AAVSO account</a>
                </label>
                <label title="The label of the brighter comparison star on the AAVSO chart"><span class="glossary-term-highlight" data-glossary-key="comparison_star">Brighter comparison</span>
                    <input id="av-comp1" type="text" maxlength="20" placeholder="chart label, such as 105" spellcheck="false">
                </label>
                <label title="The label of the fainter comparison star. Leave blank if you used one star."><span class="glossary-term-highlight" data-glossary-key="comparison_star">Fainter comparison</span>
                    <input id="av-comp2" type="text" maxlength="20" placeholder="or leave blank" spellcheck="false">
                </label>
                <label title="Printed in the corner of the AAVSO chart. Filled from VSP when the chart loads."><span class="glossary-term-highlight" data-glossary-key="chart_id">Chart ID</span>
                    <input id="av-chart" type="text" maxlength="20" placeholder="loads with chart" spellcheck="false">
                </label>
                <label class="av-span">Chart link
                    <input id="av-chart-url" type="url" placeholder="https://">
                </label>
                <div class="av-span av-links">
                    <a id="av-vsp" class="btn btn-sm btn-outline-secondary" target="_blank" rel="noopener noreferrer" href="https://apps.aavso.org/vsp/">Chart for this star</a>
                    <a href="https://www.aavso.org/creating-aavso-charts" target="_blank" rel="noopener noreferrer">Where the chart ID is printed</a>
                    <a href="https://apps.aavso.org/vsd/stdfields" target="_blank" rel="noopener noreferrer">Standard fields</a>
                </div>
                <div class="av-span" id="av-codes"></div>
                <label class="av-span">Notes
                    <input id="av-comment" type="text" maxlength="3000" placeholder="Short note. Uncertainty stays in the notes and in code Z.">
                </label>
                <label>Equipment
                    <select id="av-preset">
                        <option value="">Not set</option>
                        <option value="70az">Celestron StarSense Explorer LT 70AZ (70 mm)</option>
                        <option value="binoculars">Binoculars</option>
                        <option value="naked">Naked eye</option>
                        <option value="small-refractor">Small refractor (80–102 mm)</option>
                        <option value="small-reflector">Small reflector (114–130 mm)</option>
                        <option value="medium-scope">Medium telescope (150 mm+)</option>
                        <option value="other">Other (custom note)</option>
                    </select>
                </label>
                <label id="av-other-wrap" hidden>Equipment note
                    <input id="av-scope-label" type="text" maxlength="80" placeholder="Your scope or setup">
                </label>
                <label>Eyepiece
                    <input id="av-eye" type="text" maxlength="40" list="av-eyes" placeholder="Search eyepiece">
                </label>
                <datalist id="av-eyes"></datalist>
                <label>Conditions
                    <input id="av-conditions" type="text" maxlength="120" placeholder="moon, cloud, seeing">
                </label>
                <label class="av-file">Photo note
                    <input id="av-photo" type="file" accept="image/*">
                </label>
                <div class="av-span av-actions">
                    <button class="btn btn-sm btn-outline-success" id="av-save" type="submit">Save estimate</button>
                    <button class="btn btn-sm btn-outline-secondary" id="av-cancel" type="button">Cancel</button>
                </div>
            </form>
            <img id="av-photo-preview" class="av-preview" alt="" hidden>
            <div id="av-saved"></div>
        </div>

        <div id="av-panel-review" hidden>
            <p class="av-note">Records stay in this browser until you export a backup. Clearing site data deletes them. Exported and submitted are separate. Nothing here is sent to AAVSO.</p>
            <div class="av-actions">
                <button type="button" class="btn btn-sm btn-outline-secondary" id="av-backup">Backup</button>
                <label class="av-check"><input id="av-backup-photos" type="checkbox"> Include photos</label>
                <label class="av-file">Import <input id="av-import" type="file" accept="application/json,.json"></label>
            </div>
            <div class="av-actions">
                <button type="button" class="btn btn-sm btn-outline-secondary" id="av-select-ready">Select ready</button>
                <button type="button" class="btn btn-sm btn-outline-success" id="av-preview">Preview AAVSO file</button>
                <button type="button" class="btn btn-sm btn-outline-success" id="av-download" disabled>Download</button>
            </div>
            <div id="av-export-summary"></div>
            <pre id="av-file" class="av-file-preview" hidden></pre>
            <div id="av-review-list"></div>
        </div>

        <div id="av-panel-guide" hidden>
            <ol class="av-guide" id="av-guide-steps"></ol>
            <details class="av-details">
                <summary>Exoplanet / camera photometry (separate path)</summary>
                <p class="av-note">Transit work uses calibrated images and software such as AstroImageJ, not the visual report file here.</p>
                <p class="av-links">
                    <a href="https://astrodennis.com/" target="_blank" rel="noopener noreferrer">Dennis Conti exoplanet guide</a>
                    <a href="https://www.aavso.org/exoplanet-section" target="_blank" rel="noopener noreferrer">AAVSO exoplanet section</a>
                </p>
            </details>
        </div>
    </aside>
    <noscript><p style="padding: 1rem; color: #e2e8f0;">Enable JavaScript to use the interactive AAVSO Variable Star Observer notebook with DSS2 and 2MASS finder charts, comparison star sequences, and visual magnitude estimation tools. Return to <a href="index.php">Sol-Earth Dashboard</a> or <a href="cards-index.php">All Tools</a>.</p></noscript>
</main>
<div id="av-dialog" class="av-dialog" hidden></div>
<aside id="av-tonight" class="av-tonight" data-open="0" aria-label="Tonight checklist">
    <button type="button" id="av-tonight-toggle" class="av-tonight-toggle">Tonight</button>
    <div id="av-tonight-body" class="av-tonight-body">
        <ul id="av-tonight-list" class="av-tonight-list"></ul>
        <button type="button" class="btn btn-sm btn-outline-secondary" id="av-tonight-reset">Clear</button>
    </div>
</aside>
<p id="av-toast" class="av-status" role="status" hidden></p>
<script src="https://code.jquery.com/jquery-3.7.0.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/js/bootstrap.bundle.min.js"></script>
<script src="assets/js/components/glossary.js?v=<?= filemtime(__DIR__ . '/assets/js/components/glossary.js') ?>"></script>
<script src="https://cdn.jsdelivr.net/npm/viewerjs@1.11.6/dist/viewer.min.js"></script>
<div id="av-viewer-gallery" hidden>
    <img id="av-view-a" alt="">
    <img id="av-view-b" alt="">
</div>
<script type="module" src="assets/js/components/aavso-sky.mjs?v=<?= $skyJs ?>"></script>
<script src="assets/js/components/aavso-notebook.js?v=<?= $nbJs ?>"></script>
<script src="assets/js/components/aavso-observer.js?v=<?= $avJs ?>"></script>
<div class="modal fade" id="glossaryModal" tabindex="-1" aria-hidden="true">
    <div class="modal-dialog modal-fullscreen">
        <div class="modal-content">
            <div class="modal-header">
                <h5 class="modal-title"><i class="fas fa-book"></i> Glossary</h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
            </div>
            <div class="modal-body p-0">
                <div class="row g-0 h-100">
                    <div class="glossary-sidebar">
                        <div class="p-2">
                            <input type="text" class="form-control form-control-sm" id="glossary-search" placeholder="Search terms">
                            <div id="glossary-sidebar-nav"></div>
                        </div>
                    </div>
                    <div class="glossary-content-wrapper">
                        <div id="glossary-content"></div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</div>
<script>
$(function () {
    if (window.loadGlossary) window.loadGlossary();
    $('#btn-whats-this').on('click', function () {
        if (!window.loadGlossaryModal) return;
        window.loadGlossaryModal();
        bootstrap.Modal.getOrCreateInstance(document.getElementById('glossaryModal')).show();
    });
    $('#glossary-search').on('input', function () {
        if (window.filterGlossary) window.filterGlossary($(this).val());
    });
});
</script>
</body>
</html>

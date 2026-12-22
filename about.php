<?php
require_once __DIR__ . '/includes/functions.php';
require_once __DIR__ . '/includes/seo.php';

$catalog = require __DIR__ . '/config/about_docs.php';
$groups = $catalog['groups'];
$docs = $catalog['docs'];

$requestedTool = isset($_GET['tool']) ? trim((string)$_GET['tool']) : '';
$isNotFound = false;

if ($requestedTool === '' || $requestedTool === 'overview') {
    $activeSlug = 'overview';
} elseif (isset($docs[$requestedTool])) {
    $activeSlug = $requestedTool;
} else {
    http_response_code(404);
    $isNotFound = true;
    $activeSlug = 'overview';
}

$doc = $docs[$activeSlug];
$groupInfo = $groups[$doc['group']] ?? ['label' => 'Platform', 'accent' => '#e29f2d'];
$docAccent = $groupInfo['accent'];

$rawAppName = (string)(getConfig('app_name') ?? 'Sol-Earth Dashboard');
$appName = htmlspecialchars($rawAppName, ENT_QUOTES, 'UTF-8');

$canonicalPath = $activeSlug === 'overview' ? 'about.php' : ('about.php?tool=' . $activeSlug);

// Ordered list for sidebar grouping and Prev/Next pagination
$groupedDocs = [];
$orderedSlugs = [];
foreach ($groups as $gKey => $gMeta) {
    $groupedDocs[$gKey] = [];
}
foreach ($docs as $slug => $entry) {
    $gKey = $entry['group'];
    $groupedDocs[$gKey][] = $entry;
    $orderedSlugs[] = $slug;
}

$currentIndex = array_search($activeSlug, $orderedSlugs, true);
$prevDoc = ($currentIndex !== false && $currentIndex > 0) ? $docs[$orderedSlugs[$currentIndex - 1]] : null;
$nextDoc = ($currentIndex !== false && $currentIndex < count($orderedSlugs) - 1) ? $docs[$orderedSlugs[$currentIndex + 1]] : null;

$breadcrumbs = [
    ['name' => $rawAppName, 'path' => ''],
    ['name' => 'About & Docs', 'path' => 'about.php'],
];
if ($activeSlug !== 'overview') {
    $breadcrumbs[] = ['name' => $doc['name'], 'path' => $canonicalPath];
}

$styleVer = @filemtime(__DIR__ . '/assets/css/style.css') ?: time();
$docsCssVer = @filemtime(__DIR__ . '/assets/css/about-docs.css') ?: time();
$donateVer = @filemtime(__DIR__ . '/assets/js/donate.js') ?: time();

// Count total reference items for summary badge
$refItemCount = 0;
foreach ($doc['reference_sections'] as $sec) {
    $refItemCount += count($sec['items']);
}
?>
<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <?php renderSeoHead([
        'title' => $doc['seo_title'],
        'description' => $doc['seo_description'],
        'keywords' => $doc['keywords'],
        'path' => $canonicalPath,
        'robots' => $isNotFound ? 'noindex, follow' : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
        'image' => $doc['og_image'],
        'image_alt' => $doc['name'] . ' guide on ' . $rawAppName,
        'schema_type' => $activeSlug === 'overview' ? 'WebPage' : 'WebApplication',
        'application_category' => in_array($activeSlug, ['constellation-map', 'world-map'], true) ? 'EducationalApplication' : 'ScienceApplication',
        'features' => $doc['features_schema'] ?? [],
        'breadcrumbs' => $breadcrumbs,
        'faqs' => $doc['faqs'] ?? [],
    ]); ?>

    <script>
        (function () {
            try { document.documentElement.setAttribute('data-theme', localStorage.getItem('theme') || 'dark'); } catch (e) {}
        })();
    </script>

    <link rel="stylesheet" href="assets/vendor/bootstrap/bootstrap.min.css?v=5.3.0">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <link rel="stylesheet" href="assets/css/style.css?v=<?= $styleVer ?>">
    <link rel="stylesheet" href="assets/css/about-docs.css?v=<?= $docsCssVer ?>">
</head>
<body style="--doc-accent: <?= htmlspecialchars($docAccent, ENT_QUOTES, 'UTF-8') ?>;">
    <header class="header">
        <div class="container-fluid">
            <div class="row align-items-center">
                <div class="col-6 col-md-5">
                    <div class="h1 mb-0 d-flex align-items-center gap-2" style="font-size: 1.25rem; font-weight: 600;">
                        <a href="index.php" style="color: inherit; text-decoration: none; display: flex; align-items: center; gap: 0.5rem;">
                            <img src="assets/images/Geophysics Dashboard Logo.png" alt="<?= $appName ?> Logo" height="24">
                            <span><?= $appName ?></span>
                        </a>
                        <span class="text-muted d-none d-sm-inline" style="font-size: 0.78em; font-weight: 400;">/ Docs</span>
                    </div>
                </div>
                <div class="col-6 col-md-7 text-end">
                    <div class="d-flex align-items-center justify-content-end gap-1 flex-nowrap navbar-buttons">
                        <a href="index.php" class="btn btn-sm btn-outline-secondary" title="Dashboard">
                            <i class="fas fa-home"></i> <span class="d-none d-sm-inline">Dashboard</span>
                        </a>
                        <a href="cards-index.php" class="btn btn-sm btn-outline-secondary" title="All Tools">
                            <i class="fas fa-th-large"></i> <span class="d-none d-sm-inline">All Tools</span>
                        </a>
                        <button class="btn btn-sm btn-outline-secondary" id="btn-theme-toggle" type="button" title="Toggle Theme" aria-label="Toggle Theme">
                            <i class="fas fa-moon" id="theme-icon"></i>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    </header>

    <div class="docs-mobile-bar">
        <button type="button" class="btn btn-sm btn-outline-secondary" id="docs-nav-open" aria-controls="docs-sidebar" aria-expanded="false">
            <i class="fas fa-bars" aria-hidden="true"></i> All Guides
        </button>
        <span class="docs-mobile-current"><?= htmlspecialchars($doc['short_label'], ENT_QUOTES, 'UTF-8') ?></span>
        <a href="<?= htmlspecialchars($doc['tool_url'], ENT_QUOTES, 'UTF-8') ?>" class="btn btn-sm btn-warning text-dark fw-semibold">
            Open <i class="fas fa-arrow-right" aria-hidden="true"></i>
        </a>
    </div>

    <div class="docs-backdrop" id="docs-backdrop"></div>

    <div class="docs-shell">
        <aside class="docs-sidebar" id="docs-sidebar" aria-label="Tool documentation navigation">
            <div class="docs-sidebar-head">
                <span>Tool Guides</span>
                <button type="button" class="btn btn-sm btn-outline-secondary" id="docs-nav-close" aria-label="Close menu">
                    <i class="fas fa-times" aria-hidden="true"></i>
                </button>
            </div>
            <nav>
                <?php foreach ($groups as $gKey => $gMeta): ?>
                    <?php if (empty($groupedDocs[$gKey])) continue; ?>
                    <div class="docs-nav-group">
                        <div class="docs-nav-label">
                            <span class="docs-group-dot" style="background: <?= htmlspecialchars($gMeta['accent'], ENT_QUOTES, 'UTF-8') ?>;"></span>
                            <?= htmlspecialchars($gMeta['label'], ENT_QUOTES, 'UTF-8') ?>
                        </div>
                        <ul class="docs-nav-list">
                            <?php foreach ($groupedDocs[$gKey] as $item):
                                $href = $item['slug'] === 'overview' ? 'about.php' : ('about.php?tool=' . urlencode($item['slug']));
                                $isCurrent = ($item['slug'] === $activeSlug);
                            ?>
                            <li>
                                <a href="<?= htmlspecialchars($href, ENT_QUOTES, 'UTF-8') ?>"
                                   class="docs-nav-link<?= $isCurrent ? ' is-active' : '' ?>"
                                   <?= $isCurrent ? 'aria-current="page"' : '' ?>
                                   style="--doc-accent: <?= htmlspecialchars($gMeta['accent'], ENT_QUOTES, 'UTF-8') ?>;">
                                    <i class="fas <?= htmlspecialchars($item['icon'], ENT_QUOTES, 'UTF-8') ?>" aria-hidden="true"></i>
                                    <span><?= htmlspecialchars($item['short_label'], ENT_QUOTES, 'UTF-8') ?></span>
                                </a>
                            </li>
                            <?php endforeach; ?>
                        </ul>
                    </div>
                <?php endforeach; ?>
            </nav>
        </aside>

        <main class="docs-content">
            <article class="docs-inner">
                <?php if ($isNotFound): ?>
                <div class="alert alert-warning py-2 px-3 mb-3" role="alert">
                    Tool guide not found. Showing the platform overview instead. Choose any tool from the sidebar.
                </div>
                <?php endif; ?>

                <nav class="docs-breadcrumb" aria-label="Breadcrumb">
                    <a href="index.php"><?= $appName ?></a>
                    <span>/</span>
                    <a href="about.php">Docs</a>
                    <?php if ($activeSlug !== 'overview'): ?>
                        <span>/</span>
                        <span><?= htmlspecialchars($doc['name'], ENT_QUOTES, 'UTF-8') ?></span>
                    <?php endif; ?>
                </nav>

                <div class="docs-group-tag">
                    <span class="docs-group-dot" style="background: <?= htmlspecialchars($docAccent, ENT_QUOTES, 'UTF-8') ?>;"></span>
                    <?= htmlspecialchars($groupInfo['label'], ENT_QUOTES, 'UTF-8') ?>
                </div>

                <h1 class="docs-title">
                    <i class="fas <?= htmlspecialchars($doc['icon'], ENT_QUOTES, 'UTF-8') ?>" aria-hidden="true"></i>
                    <span><?= htmlspecialchars($doc['name'], ENT_QUOTES, 'UTF-8') ?></span>
                </h1>

                <p class="docs-lead"><?= htmlspecialchars($doc['lead'], ENT_QUOTES, 'UTF-8') ?></p>

                <div class="docs-cta-bar">
                    <div class="docs-cta-copy">
                        <strong>Ready to try <?= htmlspecialchars($doc['name'], ENT_QUOTES, 'UTF-8') ?>?</strong>
                        Runs directly in your browser on desktop and mobile. Free, no account needed.
                    </div>
                    <a href="<?= htmlspecialchars($doc['tool_url'], ENT_QUOTES, 'UTF-8') ?>" class="docs-cta-btn">
                        <i class="fas <?= htmlspecialchars($doc['icon'], ENT_QUOTES, 'UTF-8') ?>" aria-hidden="true"></i>
                        <span><?= htmlspecialchars($doc['cta_label'], ENT_QUOTES, 'UTF-8') ?></span>
                        <i class="fas fa-arrow-right" aria-hidden="true"></i>
                    </a>
                </div>

                <section class="docs-section">
                    <h2>What You Can Do</h2>
                    <ul class="docs-highlights">
                        <?php foreach ($doc['highlights'] as $point): ?>
                            <li><?= htmlspecialchars($point, ENT_QUOTES, 'UTF-8') ?></li>
                        <?php endforeach; ?>
                    </ul>
                </section>

                <section class="docs-section">
                    <h2>Practical Examples</h2>
                    <div class="docs-examples">
                        <?php foreach ($doc['examples'] as $ex): ?>
                            <div class="docs-example">
                                <h3><?= htmlspecialchars($ex['title'], ENT_QUOTES, 'UTF-8') ?></h3>
                                <p><?= htmlspecialchars($ex['body'], ENT_QUOTES, 'UTF-8') ?></p>
                            </div>
                        <?php endforeach; ?>
                    </div>
                </section>

                <?php if ($activeSlug === 'overview'): ?>
                <section class="docs-section">
                    <h2>Explore Every Tool Guide</h2>
                    <div class="docs-tool-grid">
                        <?php foreach ($docs as $slug => $entry):
                            if ($slug === 'overview') continue;
                            $entryAccent = $groups[$entry['group']]['accent'] ?? '#e29f2d';
                        ?>
                        <a href="about.php?tool=<?= urlencode($slug) ?>" class="docs-tool-link" style="--item-accent: <?= htmlspecialchars($entryAccent, ENT_QUOTES, 'UTF-8') ?>;">
                            <span class="docs-tool-link-head">
                                <i class="fas <?= htmlspecialchars($entry['icon'], ENT_QUOTES, 'UTF-8') ?>" aria-hidden="true"></i>
                                <span><?= htmlspecialchars($entry['name'], ENT_QUOTES, 'UTF-8') ?></span>
                            </span>
                            <span class="docs-tool-link-desc"><?= htmlspecialchars($entry['lead'], ENT_QUOTES, 'UTF-8') ?></span>
                        </a>
                        <?php endforeach; ?>
                    </div>
                </section>
                <?php endif; ?>

                <section class="docs-section">
                    <h2>Technical Reference &amp; FAQ</h2>
                    <details class="docs-ref-details">
                        <summary class="docs-ref-summary">
                            <span>
                                <i class="fas fa-list-check me-2" aria-hidden="true" style="color: var(--doc-accent);"></i>
                                Full Feature, Layer &amp; Control Reference
                                <span class="docs-ref-summary-meta">(<?= $refItemCount ?> specs<?= !empty($doc['faqs']) ? ' · ' . count($doc['faqs']) . ' FAQs' : '' ?>)</span>
                            </span>
                            <i class="fas fa-chevron-down docs-ref-chev" aria-hidden="true"></i>
                        </summary>
                        <div class="docs-ref-body">
                            <?php foreach ($doc['reference_sections'] as $sec): ?>
                                <div class="docs-ref-block">
                                    <h3><?= htmlspecialchars($sec['heading'], ENT_QUOTES, 'UTF-8') ?></h3>
                                    <dl class="docs-ref-list">
                                        <?php foreach ($sec['items'] as $row): ?>
                                            <div class="docs-ref-row">
                                                <dt><?= htmlspecialchars($row['term'], ENT_QUOTES, 'UTF-8') ?></dt>
                                                <dd><?= htmlspecialchars($row['desc'], ENT_QUOTES, 'UTF-8') ?></dd>
                                            </div>
                                        <?php endforeach; ?>
                                    </dl>
                                </div>
                            <?php endforeach; ?>

                            <?php if (!empty($doc['faqs'])): ?>
                                <div class="docs-ref-block">
                                    <h3>Frequently Asked Questions</h3>
                                    <?php foreach ($doc['faqs'] as $faq): ?>
                                        <div class="docs-faq-item">
                                            <h4 class="docs-faq-q"><?= htmlspecialchars($faq['q'], ENT_QUOTES, 'UTF-8') ?></h4>
                                            <p class="docs-faq-a"><?= htmlspecialchars($faq['a'], ENT_QUOTES, 'UTF-8') ?></p>
                                        </div>
                                    <?php endforeach; ?>
                                </div>
                            <?php endif; ?>
                        </div>
                    </details>
                </section>

                <nav class="docs-pager" aria-label="Adjacent tool guides">
                    <?php if ($prevDoc):
                        $prevHref = $prevDoc['slug'] === 'overview' ? 'about.php' : ('about.php?tool=' . urlencode($prevDoc['slug']));
                    ?>
                        <a href="<?= htmlspecialchars($prevHref, ENT_QUOTES, 'UTF-8') ?>" class="docs-pager-link">
                            <span class="docs-pager-dir"><i class="fas fa-arrow-left" aria-hidden="true"></i> Previous</span>
                            <span class="docs-pager-name"><?= htmlspecialchars($prevDoc['short_label'], ENT_QUOTES, 'UTF-8') ?></span>
                        </a>
                    <?php endif; ?>
                    <?php if ($nextDoc):
                        $nextHref = 'about.php?tool=' . urlencode($nextDoc['slug']);
                    ?>
                        <a href="<?= htmlspecialchars($nextHref, ENT_QUOTES, 'UTF-8') ?>" class="docs-pager-link is-next">
                            <span class="docs-pager-dir">Next <i class="fas fa-arrow-right" aria-hidden="true"></i></span>
                            <span class="docs-pager-name"><?= htmlspecialchars($nextDoc['short_label'], ENT_QUOTES, 'UTF-8') ?></span>
                        </a>
                    <?php endif; ?>
                </nav>
            </article>
        </main>
    </div>

    <?php $footerContext = 'about'; include __DIR__ . '/includes/footer.php'; ?>

    <script>
        (function () {
            var html = document.documentElement;
            var btn = document.getElementById('btn-theme-toggle');
            var icon = document.getElementById('theme-icon');
            function syncIcon() {
                var t = html.getAttribute('data-theme') || 'dark';
                if (icon) icon.className = t === 'light' ? 'fas fa-sun' : 'fas fa-moon';
            }
            syncIcon();
            if (btn) {
                btn.addEventListener('click', function () {
                    var next = (html.getAttribute('data-theme') || 'dark') === 'light' ? 'dark' : 'light';
                    html.setAttribute('data-theme', next);
                    try { localStorage.setItem('theme', next); } catch (e) {}
                    syncIcon();
                });
            }

            var sidebar = document.getElementById('docs-sidebar');
            var backdrop = document.getElementById('docs-backdrop');
            var openBtn = document.getElementById('docs-nav-open');
            var closeBtn = document.getElementById('docs-nav-close');
            function setDrawer(open) {
                if (!sidebar || !backdrop) return;
                sidebar.classList.toggle('is-open', open);
                backdrop.classList.toggle('is-open', open);
                if (openBtn) openBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
            }
            if (openBtn) openBtn.addEventListener('click', function () { setDrawer(true); });
            if (closeBtn) closeBtn.addEventListener('click', function () { setDrawer(false); });
            if (backdrop) backdrop.addEventListener('click', function () { setDrawer(false); });
            document.addEventListener('keydown', function (e) {
                if (e.key === 'Escape') setDrawer(false);
            });
        })();
    </script>
    <script src="assets/js/donate.js?v=<?= $donateVer ?>"></script>
</body>
</html>

<?php
require_once __DIR__ . '/includes/functions.php';
require_once __DIR__ . '/includes/seo.php';

function statusLatest(PDO $db, string $sql): ?array
{
    try {
        $row = $db->query($sql)->fetch(PDO::FETCH_ASSOC);
        if (!$row || empty($row['latest'])) {
            return null;
        }
        return [
            'latest' => (string)$row['latest'],
            'age_minutes' => isset($row['age_minutes']) ? (int)$row['age_minutes'] : null,
        ];
    } catch (Exception $e) {
        return null;
    }
}

function statusAgeLabel(?int $minutes): string
{
    if ($minutes === null) {
        return 'No stored update';
    }
    if ($minutes < 1) {
        return 'Just now';
    }
    if ($minutes < 60) {
        return $minutes . ' min ago';
    }
    $hours = intdiv($minutes, 60);
    if ($hours < 48) {
        return $hours . ' hour' . ($hours === 1 ? '' : 's') . ' ago';
    }
    $days = intdiv($hours, 24);
    return $days . ' day' . ($days === 1 ? '' : 's') . ' ago';
}

function statusLevel(?int $minutes, int $currentMinutes, int $delayedMinutes): array
{
    if ($minutes === null) {
        return ['key' => 'missing', 'label' => 'No data', 'class' => 'secondary'];
    }
    if ($minutes <= $currentMinutes) {
        return ['key' => 'current', 'label' => 'Current', 'class' => 'success'];
    }
    if ($minutes <= $delayedMinutes) {
        return ['key' => 'delayed', 'label' => 'Delayed', 'class' => 'warning'];
    }
    return ['key' => 'stale', 'label' => 'Stale', 'class' => 'danger'];
}

$dbError = null;
$feeds = [];
$groups = [
    'Earth' => [],
    'Sun and space weather' => [],
    'Sky' => [],
];

$catalog = [
    [
        'group' => 'Earth',
        'name' => 'Earthquakes',
        'source' => 'USGS',
        'href' => 'card-view.php?card=earthquakes',
        'sql' => 'SELECT MAX(created_at) AS latest, TIMESTAMPDIFF(MINUTE, MAX(created_at), NOW()) AS age_minutes FROM earthquakes',
        'current' => 240,
        'delayed' => 720,
    ],
    [
        'group' => 'Sun and space weather',
        'name' => 'Space weather',
        'source' => 'NOAA SWPC',
        'href' => 'index.php',
        'sql' => 'SELECT MAX(created_at) AS latest, TIMESTAMPDIFF(MINUTE, MAX(created_at), NOW()) AS age_minutes FROM space_weather_conditions',
        'current' => 240,
        'delayed' => 720,
    ],
    [
        'group' => 'Sun and space weather',
        'name' => 'Solar events',
        'source' => 'NASA DONKI / NOAA',
        'href' => 'card-view.php?card=solar-events',
        'sql' => 'SELECT MAX(created_at) AS latest, TIMESTAMPDIFF(MINUTE, MAX(created_at), NOW()) AS age_minutes FROM solar_events',
        'current' => 240,
        'delayed' => 720,
    ],
    [
        'group' => 'Sun and space weather',
        'name' => 'SOHO and HMI images',
        'source' => 'SOHO / Stanford HMI',
        'href' => 'card-view.php?card=soho-hmi',
        'sql' => "SELECT MAX(timestamp) AS latest, TIMESTAMPDIFF(MINUTE, MAX(timestamp), UTC_TIMESTAMP()) AS age_minutes FROM solar_images WHERE source IN ('soho_latest', 'hmi_latest', 'soho', 'hmi', 'sdo')",
        'current' => 240,
        'delayed' => 720,
    ],
    [
        'group' => 'Sun and space weather',
        'name' => 'SWPC imagery',
        'source' => 'NOAA SWPC',
        'href' => 'card-view.php?card=swpc-products',
        'sql' => 'SELECT MAX(updated_at) AS latest, TIMESTAMPDIFF(MINUTE, MAX(updated_at), NOW()) AS age_minutes FROM swpc_images',
        'current' => 240,
        'delayed' => 720,
    ],
    [
        'group' => 'Sun and space weather',
        'name' => 'Synoptic map',
        'source' => 'NOAA SWPC',
        'href' => 'card-view.php?card=sun-daily',
        'sql' => "SELECT MAX(timestamp) AS latest, TIMESTAMPDIFF(MINUTE, MAX(timestamp), UTC_TIMESTAMP()) AS age_minutes FROM solar_images WHERE source = 'noaa_synoptic' OR image_type LIKE '%synoptic%'",
        'current' => 2160,
        'delayed' => 4320,
    ],
    [
        'group' => 'Sky',
        'name' => 'Comets',
        'source' => 'COBS / JPL',
        'href' => 'card-view.php?card=visible-comets',
        'sql' => 'SELECT MAX(updated_at) AS latest, TIMESTAMPDIFF(MINUTE, MAX(updated_at), NOW()) AS age_minutes FROM comets',
        'current' => 2160,
        'delayed' => 4320,
    ],
    [
        'group' => 'Sky',
        'name' => "Astronomer's Telegram",
        'source' => 'ATel',
        'href' => 'card-view.php?card=astronomers-telegram',
        'sql' => 'SELECT MAX(COALESCE(updated_at, created_at, published_at)) AS latest, TIMESTAMPDIFF(MINUTE, MAX(COALESCE(updated_at, created_at, published_at)), NOW()) AS age_minutes FROM astronomers_telegram',
        'current' => 2160,
        'delayed' => 4320,
    ],
];

try {
    $db = getDB();
    foreach ($catalog as $item) {
        $stamp = statusLatest($db, $item['sql']);
        $age = $stamp['age_minutes'] ?? null;
        $level = statusLevel($age, $item['current'], $item['delayed']);
        $feed = [
            'name' => $item['name'],
            'source' => $item['source'],
            'href' => $item['href'],
            'latest' => $stamp['latest'] ?? null,
            'age_label' => statusAgeLabel($age),
            'level' => $level,
        ];
        $groups[$item['group']][] = $feed;
        $feeds[] = $feed;
    }
} catch (Exception $e) {
    $dbError = 'Feed status is unavailable right now.';
    logMessage('Status page database error: ' . $e->getMessage(), 'ERROR');
}

$currentCount = 0;
foreach ($feeds as $feed) {
    if ($feed['level']['key'] === 'current') {
        $currentCount++;
    }
}
$feedCount = count($feeds);
$appName = (string)(getConfig('app_name') ?? 'Sol-Earth Dashboard');
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <?php renderSeoHead([
        'title' => 'Data Status | ' . $appName,
        'description' => 'Current freshness of Sol-Earth Dashboard feeds from USGS, NOAA SWPC, SOHO, Stanford HMI, NASA DONKI, and related public sources.',
        'path' => 'status.php',
        'robots' => 'index, follow',
        'image' => 'assets/images/seo/og-default.png',
    ]); ?>

    <script>
        (function() {
            const savedTheme = localStorage.getItem('theme') || 'dark';
            document.documentElement.setAttribute('data-theme', savedTheme);
        })();
    </script>

    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <link rel="stylesheet" href="assets/css/style.css?v=<?php echo filemtime(__DIR__ . '/assets/css/style.css'); ?>">

    <style>
        .feed-status-summary {
            color: var(--text-muted);
            margin-bottom: 1rem;
        }
        .feed-status-card {
            border-left: 3px solid var(--primary-color);
        }
        .feed-status-card.is-current { border-left-color: #3d9a5f; }
        .feed-status-card.is-delayed { border-left-color: #e29f2d; }
        .feed-status-card.is-stale { border-left-color: #c75050; }
        .feed-status-card.is-missing { border-left-color: #6c757d; }
        .feed-status-meta {
            font-size: 0.9rem;
            color: var(--text-muted);
        }
        .feed-status-source {
            font-size: 0.8rem;
            color: var(--text-muted);
        }
    </style>
</head>
<body>
    <header class="header">
        <div class="container-fluid">
            <div class="row align-items-center">
                <div class="col-md-6">
                    <h1 class="mb-0 d-flex align-items-center gap-2">
                        <a href="index.php" class="text-decoration-none text-reset">
                            <img src="assets/images/Geophysics Dashboard Logo.png" alt="<?php echo htmlspecialchars($appName); ?> Logo" height="24" style="display: inline-block;">
                            <?php echo htmlspecialchars($appName); ?>
                        </a>
                        <span class="text-muted" style="font-size: 0.6em;">/ Status</span>
                    </h1>
                </div>
                <div class="col-md-6 text-end">
                    <a href="index.php" class="btn btn-outline-secondary">
                        <i class="fas fa-arrow-left"></i> Back to Dashboard
                    </a>
                </div>
            </div>
        </div>
    </header>

    <main class="container-fluid mt-4">
        <?php if ($dbError): ?>
        <div class="alert alert-danger" role="alert">
            <?php echo htmlspecialchars($dbError); ?>
        </div>
        <?php else: ?>
        <div class="row mb-3">
            <div class="col-12">
                <h2 class="mb-1">Data Status</h2>
                <p class="feed-status-summary mb-0">
                    <?php echo (int)$currentCount; ?> of <?php echo (int)$feedCount; ?> feeds current.
                    Times show the latest stored update.
                </p>
            </div>
        </div>

        <?php foreach ($groups as $groupName => $groupFeeds): ?>
            <?php if (!$groupFeeds) continue; ?>
            <div class="row mb-4">
                <div class="col-12">
                    <h4 class="mb-3"><?php echo htmlspecialchars($groupName); ?></h4>
                    <div class="row g-3">
                        <?php foreach ($groupFeeds as $feed): ?>
                        <div class="col-md-6 col-lg-4">
                            <div class="card feed-status-card h-100 is-<?php echo htmlspecialchars($feed['level']['key']); ?>">
                                <div class="card-body">
                                    <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
                                        <h5 class="card-title mb-0">
                                            <a href="<?php echo htmlspecialchars($feed['href']); ?>" class="text-decoration-none text-reset">
                                                <?php echo htmlspecialchars($feed['name']); ?>
                                            </a>
                                        </h5>
                                        <span class="badge bg-<?php echo htmlspecialchars($feed['level']['class']); ?><?php echo $feed['level']['class'] === 'warning' ? ' text-dark' : ''; ?>">
                                            <?php echo htmlspecialchars($feed['level']['label']); ?>
                                        </span>
                                    </div>
                                    <div class="feed-status-source mb-2"><?php echo htmlspecialchars($feed['source']); ?></div>
                                    <div class="feed-status-meta">
                                        <?php if ($feed['latest']): ?>
                                            <?php echo htmlspecialchars($feed['latest']); ?>
                                            <span> · <?php echo htmlspecialchars($feed['age_label']); ?></span>
                                        <?php else: ?>
                                            No stored update
                                        <?php endif; ?>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <?php endforeach; ?>
                    </div>
                </div>
            </div>
        <?php endforeach; ?>
        <?php endif; ?>
    </main>

    <?php $footerContext = 'status'; include __DIR__ . '/includes/footer.php'; ?>

    <script src="https://code.jquery.com/jquery-3.7.0.min.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/js/bootstrap.bundle.min.js"></script>
    <script src="assets/js/donate.js?v=<?php echo filemtime(__DIR__ . '/assets/js/donate.js'); ?>"></script>
</body>
</html>

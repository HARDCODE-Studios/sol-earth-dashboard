<?php
/**
 * API Endpoint: Get Glossary
 * Returns glossary terms and definitions
 */

header('Content-Type: application/json');
require_once __DIR__ . '/../config/glossary.php';

$glossary = require __DIR__ . '/../config/glossary.php';

// Sort alphabetically by term
uasort($glossary, function($a, $b) {
    return strcasecmp($a['term'], $b['term']);
});

echo json_encode([
    'success' => true,
    'data' => $glossary
]);


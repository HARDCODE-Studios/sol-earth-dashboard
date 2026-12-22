<?php
declare(strict_types=1);

function solEarthHostedRefreshUnavailable(): never
{
    http_response_code(503);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    $message = 'Manual web refresh is unavailable. Data updates are managed by the hosting schedule.';
    echo json_encode(['success' => false, 'message' => $message, 'error' => $message]);
    exit;
}

<?php
/**
 * Build a signed PayFast payment and send the browser there.
 * The donor chooses the amount. PayFast collects the card or EFT.
 */

require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/payfast.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(405);
    exit('Use the Donate button.');
}

$config = payfastConfig();
$merchantId = (string)($config['merchant_id'] ?? '');
$merchantKey = (string)($config['merchant_key'] ?? '');
$passphrase = (string)($config['passphrase'] ?? '');

$origin = payfastOrigin();
$returnPath = payfastSafeReturnPath($_POST['return_path'] ?? '/');

if ($merchantId === '' || $merchantKey === '' || $passphrase === '') {
    payfastFail('PayFast is not configured.');
}

$raw = trim((string)($_POST['amount'] ?? ''));
if (!preg_match('/^\d+(\.\d{1,2})?$/', $raw)) {
    payfastFail('Enter an amount from R5 to R50,000.');
}

$amount = round((float)$raw, 2);
if ($amount < 5 || $amount > 50000) {
    payfastFail('Enter an amount from R5 to R50,000.');
}

$amountStr = number_format($amount, 2, '.', '');
$returnUrl = payfastWithFlag($origin, $returnPath, 'return');
$cancelUrl = payfastWithFlag($origin, $returnPath, 'cancel');

$data = [
    'merchant_id' => $merchantId,
    'merchant_key' => $merchantKey,
    'return_url' => $returnUrl,
    'cancel_url' => $cancelUrl,
];

if (strpos($origin, 'hardcode-studios.com') !== false) {
    $data['notify_url'] = $origin . '/api/payfast_notify.php';
}

$data['m_payment_id'] = 'sed' . date('YmdHis') . random_int(1000, 9999);
$data['amount'] = $amountStr;
$data['item_name'] = 'Sol-Earth Dashboard donation';
$data['signature'] = payfastSignature($data, $passphrase);

$host = payfastProcessHost($config);
$action = 'https://' . $host . '/eng/process';

header('Content-Type: application/json; charset=utf-8');
echo json_encode([
    'ok' => true,
    'action' => $action,
    'fields' => $data,
], JSON_UNESCAPED_SLASHES);

function payfastFail(string $message): void {
    http_response_code(400);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'ok' => false,
        'message' => $message,
    ]);
    exit;
}

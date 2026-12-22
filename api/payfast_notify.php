<?php
/**
 * PayFast Instant Transaction Notification.
 * Confirms the payment with PayFast. Nothing on the site is unlocked by a donation.
 */

require_once __DIR__ . '/../includes/functions.php';
require_once __DIR__ . '/../includes/payfast.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(405);
    exit;
}

$config = payfastConfig();
$passphrase = (string)($config['passphrase'] ?? '');
$merchantId = (string)($config['merchant_id'] ?? '');
$pfData = $_POST;

foreach ($pfData as $key => $val) {
    $pfData[$key] = is_string($val) ? stripslashes($val) : $val;
}

$pfParamString = '';
foreach ($pfData as $key => $val) {
    if ($key === 'signature') {
        break;
    }
    $pfParamString .= $key . '=' . urlencode((string)$val) . '&';
}
$pfParamString = substr($pfParamString, 0, -1);

$signed = $pfParamString;
if ($passphrase !== '') {
    $signed .= '&passphrase=' . urlencode(trim($passphrase));
}
$signatureOk = isset($pfData['signature']) && hash_equals(md5($signed), (string)$pfData['signature']);
$merchantOk = isset($pfData['merchant_id']) && hash_equals($merchantId, (string)$pfData['merchant_id']);
$amount = isset($pfData['amount_gross']) ? (float)$pfData['amount_gross'] : 0;
$amountOk = $amount >= 5;

if (!$signatureOk || !$merchantOk || !$amountOk) {
    logMessage('PayFast ITN rejected', 'ERROR');
    http_response_code(400);
    exit;
}

$host = payfastProcessHost($config);
$confirmed = payfastConfirm($pfParamString, $host);
if (!$confirmed) {
    logMessage('PayFast ITN could not be confirmed with PayFast', 'ERROR');
    http_response_code(500);
    exit;
}

$status = (string)($pfData['payment_status'] ?? '');
$paymentId = (string)($pfData['pf_payment_id'] ?? '');
logMessage('PayFast ITN ' . $status . ' pf_payment_id=' . $paymentId . ' amount=' . number_format($amount, 2, '.', ''), 'INFO');

http_response_code(200);
exit;

function payfastConfirm(string $pfParamString, string $pfHost): bool {
    if (!function_exists('curl_init')) {
        return false;
    }
    $ch = curl_init('https://' . $pfHost . '/eng/query/validate');
    curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($ch, CURLOPT_HEADER, false);
    curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, 2);
    curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);
    curl_setopt($ch, CURLOPT_POST, true);
    curl_setopt($ch, CURLOPT_POSTFIELDS, $pfParamString);
    curl_setopt($ch, CURLOPT_TIMEOUT, 15);
    curl_setopt($ch, CURLOPT_USERAGENT, 'Sol-Earth-Dashboard');
    $response = curl_exec($ch);
    curl_close($ch);
    return $response === 'VALID';
}

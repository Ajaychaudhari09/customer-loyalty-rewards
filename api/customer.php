<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';

$pdo = getDb();
$cust = currentCustomer($pdo);
if (!$cust) {
    jsonError('Please sign in to view your loyalty balance.', 401);
}

$ledger = $pdo->prepare('SELECT delta, reason, note, created_at FROM point_ledger WHERE customer_id = ? ORDER BY created_at DESC LIMIT 20');
$ledger->execute([$cust['id']]);

jsonResponse([
    'display_name' => $cust['display_name'],
    'contact' => $cust['contact_key'],
    'points_balance' => (int)$cust['points_balance'],
    'lifetime_points' => (int)$cust['lifetime_points'],
    'tier' => computeTier((int)$cust['lifetime_points']),
    'ledger' => $ledger->fetchAll(),
]);

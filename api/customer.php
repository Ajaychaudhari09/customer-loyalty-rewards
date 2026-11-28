<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';

$contact = strtolower(preg_replace('/\s+/', '', (string)($_GET['contact'] ?? '')) ?? '');
if (strlen($contact) < 4) {
    jsonError('Valid contact is required.');
}

$pdo = getDb();
$stmt = $pdo->prepare('SELECT id, display_name, points_balance, lifetime_points FROM customers WHERE contact_key = ? LIMIT 1');
$stmt->execute([$contact]);
$cust = $stmt->fetch();
if (!$cust) {
    jsonError('No loyalty account found for that contact.', 404);
}

$ledger = $pdo->prepare('SELECT delta, reason, note, created_at FROM point_ledger WHERE customer_id = ? ORDER BY created_at DESC LIMIT 20');
$ledger->execute([$cust['id']]);

jsonResponse([
    'display_name' => $cust['display_name'],
    'points_balance' => (int)$cust['points_balance'],
    'lifetime_points' => (int)$cust['lifetime_points'],
    'tier' => computeTier((int)$cust['lifetime_points']),
    'ledger' => $ledger->fetchAll(),
]);

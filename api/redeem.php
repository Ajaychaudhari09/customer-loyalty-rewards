<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonError('Method not allowed.', 405);
}

$data = json_decode(file_get_contents('php://input') ?: '{}', true) ?: [];
$contact = strtolower(preg_replace('/\s+/', '', (string)($data['contact'] ?? '')) ?? '');
$rewardId = (string)($data['reward_id'] ?? '');

$pdo = getDb();
$now = utcNow();

try {
    $pdo->beginTransaction();
    $custStmt = $pdo->prepare('SELECT id FROM customers WHERE contact_key = ? LIMIT 1 FOR UPDATE');
    $custStmt->execute([$contact]);
    $cust = $custStmt->fetch();
    if (!$cust) {
        $pdo->rollBack();
        jsonError('Customer account not found. Claim a box code first.', 404);
    }

    $rwStmt = $pdo->prepare('SELECT id, title, points_cost, is_active FROM rewards WHERE id = ? LIMIT 1');
    $rwStmt->execute([$rewardId]);
    $rw = $rwStmt->fetch();
    if (!$rw || !$rw['is_active']) {
        $pdo->rollBack();
        jsonError('Reward is not available.', 404);
    }

    $cost = (int)$rw['points_cost'];
    $upd = $pdo->prepare('UPDATE customers SET points_balance = points_balance - ?, last_seen_at = ? WHERE id = ? AND points_balance >= ?');
    $upd->execute([$cost, $now, $cust['id'], $cost]);
    if ($upd->rowCount() !== 1) {
        $pdo->rollBack();
        jsonError('Insufficient points balance for this reward.', 409);
    }

    $redId = uuid4();
    $pdo->prepare('INSERT INTO redemptions (id, customer_id, reward_id, points_spent, status, created_at, updated_at) VALUES (?, ?, ?, ?, "pending", ?, ?)')
        ->execute([$redId, $cust['id'], $rw['id'], $cost, $now, $now]);
    $pdo->prepare('INSERT INTO point_ledger (id, customer_id, delta, reason, reference_id, note, created_at) VALUES (?, ?, ?, "redeem", ?, ?, ?)')
        ->execute([uuid4(), $cust['id'], -$cost, $redId, 'Redeemed: ' . $rw['title'], $now]);

    $bal = (int)$pdo->query("SELECT points_balance FROM customers WHERE id = " . $pdo->quote($cust['id']))->fetchColumn();
    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    jsonError('Redemption failed.', 500);
}

jsonResponse([
    'status' => 'pending',
    'redemption_id' => $redId,
    'reward_title' => $rw['title'],
    'points_spent' => $cost,
    'points_balance' => $bal,
], 201);

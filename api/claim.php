<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonError('Method not allowed.', 405);
}

$pdo = getDb();
$cust = currentCustomer($pdo);
if (!$cust) {
    jsonError('Please sign in or sign up before claiming a box code.', 401);
}

$data = json_decode(file_get_contents('php://input') ?: '{}', true) ?: [];
$rawCode = (string)($data['code'] ?? '');

try {
    [$canonical] = normalizeClaimCode($rawCode);
} catch (InvalidArgumentException $e) {
    jsonError($e->getMessage());
}

$digest = hashBoxCode($canonical);
$ipHash = hashIp($_SERVER['REMOTE_ADDR'] ?? 'unknown');
$now = utcNow();

try {
    $pdo->beginTransaction();
    $stmt = $pdo->prepare(
        'SELECT c.id, c.status, b.product_name, b.points_value, b.expires_at
         FROM claim_codes c
         JOIN code_batches b ON b.id = c.batch_id
         WHERE c.code_hash = ? FOR UPDATE'
    );
    $stmt->execute([$digest]);
    $codeRow = $stmt->fetch();

    if (!$codeRow) {
        $pdo->rollBack();
        $pdo->prepare('INSERT INTO fraud_alerts (id, ip_hash, contact_key, reason, attempt_count, created_at) VALUES (?, ?, ?, ?, 1, ?)')
            ->execute([uuid4(), $ipHash, $cust['contact_key'], 'Unknown box code attempt', $now]);
        jsonError('Invalid box claim code.', 404);
    }
    if ($codeRow['status'] === 'revoked') {
        $pdo->rollBack();
        jsonError('This box code has been revoked by the factory.', 409);
    }
    if ($codeRow['status'] !== 'unused') {
        $pdo->rollBack();
        $pdo->prepare('INSERT INTO fraud_alerts (id, ip_hash, contact_key, reason, attempt_count, created_at) VALUES (?, ?, ?, ?, 1, ?)')
            ->execute([uuid4(), $ipHash, $cust['contact_key'], 'Duplicate box code reuse attempt', $now]);
        jsonError('This box code has already been redeemed.', 409);
    }

    $upd = $pdo->prepare('UPDATE claim_codes SET status = "redeemed", redeemed_by = ?, redeemed_at = ? WHERE id = ? AND status = "unused"');
    $upd->execute([$cust['id'], $now, $codeRow['id']]);
    if ($upd->rowCount() !== 1) {
        $pdo->rollBack();
        jsonError('This box code has already been redeemed.', 409);
    }

    $pts = (int)$codeRow['points_value'];
    $pdo->prepare('UPDATE customers SET points_balance = points_balance + ?, lifetime_points = lifetime_points + ?, last_seen_at = ? WHERE id = ?')
        ->execute([$pts, $pts, $now, $cust['id']]);

    $pdo->prepare('INSERT INTO point_ledger (id, customer_id, delta, reason, reference_id, note, created_at) VALUES (?, ?, ?, "claim", ?, ?, ?)')
        ->execute([uuid4(), $cust['id'], $pts, $codeRow['id'], 'Box claim: ' . $codeRow['product_name'], $now]);

    $balStmt = $pdo->prepare('SELECT points_balance, lifetime_points FROM customers WHERE id = ?');
    $balStmt->execute([$cust['id']]);
    $updated = $balStmt->fetch();
    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    jsonError('Claim failed due to server error.', 500);
}

jsonResponse([
    'status' => 'claimed',
    'product_name' => $codeRow['product_name'],
    'points_earned' => $pts,
    'points_balance' => (int)$updated['points_balance'],
    'lifetime_points' => (int)$updated['lifetime_points'],
    'tier' => computeTier((int)$updated['lifetime_points']),
]);

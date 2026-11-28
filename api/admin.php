<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';

requireAdmin();
$pdo = getDb();
$action = (string)($_GET['action'] ?? 'overview');

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $data = json_decode(file_get_contents('php://input') ?: '{}', true) ?: [];
    $now = utcNow();

    if ($action === 'batch') {
        $sku = trim((string)($data['product_sku'] ?? 'WIDGET-100'));
        $prod = trim((string)($data['product_name'] ?? 'Premium Factory Box'));
        $pts = max(10, min(5000, (int)($data['points_value'] ?? 100)));
        $qty = max(1, min(500, (int)($data['quantity'] ?? 10)));
        $batchId = uuid4();
        $codes = [];

        $pdo->beginTransaction();
        $pdo->prepare('INSERT INTO code_batches (id, product_sku, product_name, points_value, quantity, created_at) VALUES (?, ?, ?, ?, ?, ?)')
            ->execute([$batchId, $sku, $prod, $pts, $qty, $now]);
        $ins = $pdo->prepare('INSERT INTO claim_codes (id, batch_id, code_hash, code_hint, status) VALUES (?, ?, ?, ?, "unused")');
        while (count($codes) < $qty) {
            $c = generateBoxCode();
            $codes[] = $c;
            $ins->execute([uuid4(), $batchId, hashBoxCode($c), substr($c, -4)]);
        }
        $pdo->commit();
        jsonResponse(['batch_id' => $batchId, 'product_sku' => $sku, 'product_name' => $prod, 'points_value' => $pts, 'quantity' => $qty, 'codes' => $codes], 201);
    }

    if ($action === 'revoke') {
        $batchId = (string)($data['batch_id'] ?? '');
        $stmt = $pdo->prepare('UPDATE claim_codes SET status = "revoked" WHERE batch_id = ? AND status = "unused"');
        $stmt->execute([$batchId]);
        jsonResponse(['status' => 'revoked', 'revoked_count' => $stmt->rowCount()]);
    }

    if ($action === 'reward') {
        $id = uuid4();
        $pdo->prepare('INSERT INTO rewards (id, title, description, points_cost, is_active, created_at) VALUES (?, ?, ?, ?, 1, ?)')
            ->execute([$id, trim((string)$data['title']), trim((string)$data['description']), (int)$data['points_cost'], $now]);
        jsonResponse(['id' => $id], 201);
    }

    if ($action === 'redemption') {
        $redId = (string)($data['redemption_id'] ?? '');
        $status = (string)($data['status'] ?? '');
        if (!in_array($status, ['fulfilled', 'rejected'], true)) {
            jsonError('Invalid status.');
        }
        $pdo->beginTransaction();
        $rowStmt = $pdo->prepare('SELECT id, customer_id, points_spent, status FROM redemptions WHERE id = ? FOR UPDATE');
        $rowStmt->execute([$redId]);
        $row = $rowStmt->fetch();
        if (!$row || $row['status'] !== 'pending') {
            $pdo->rollBack();
            jsonError('Redemption not pending.', 409);
        }
        $pdo->prepare('UPDATE redemptions SET status = ?, updated_at = ? WHERE id = ?')->execute([$status, $now, $redId]);
        if ($status === 'rejected') {
            $pts = (int)$row['points_spent'];
            $pdo->prepare('UPDATE customers SET points_balance = points_balance + ? WHERE id = ?')->execute([$pts, $row['customer_id']]);
            $pdo->prepare('INSERT INTO point_ledger (id, customer_id, delta, reason, reference_id, note, created_at) VALUES (?, ?, ?, "admin_adjust", ?, "Refunded rejected redemption", ?)')
                ->execute([uuid4(), $row['customer_id'], $pts, $redId, $now]);
        }
        $pdo->commit();
        jsonResponse(['status' => $status]);
    }
}

$totalCodes = (int)$pdo->query('SELECT COUNT(*) FROM claim_codes')->fetchColumn();
$redeemedCodes = (int)$pdo->query('SELECT COUNT(*) FROM claim_codes WHERE status = "redeemed"')->fetchColumn();
$metrics = [
    'total_batches' => (int)$pdo->query('SELECT COUNT(*) FROM code_batches')->fetchColumn(),
    'total_codes' => $totalCodes,
    'redeemed_codes' => $redeemedCodes,
    'redemption_rate_pct' => $totalCodes > 0 ? round(($redeemedCodes / $totalCodes) * 100, 1) : 0.0,
    'total_customers' => (int)$pdo->query('SELECT COUNT(*) FROM customers')->fetchColumn(),
    'pending_redemptions' => (int)$pdo->query('SELECT COUNT(*) FROM redemptions WHERE status = "pending"')->fetchColumn(),
    'fraud_alert_count' => (int)$pdo->query('SELECT COUNT(*) FROM fraud_alerts')->fetchColumn(),
];

$batches = $pdo->query(
    'SELECT b.*, SUM(CASE WHEN c.status = "redeemed" THEN 1 ELSE 0 END) AS redeemed_count,
            SUM(CASE WHEN c.status = "revoked" THEN 1 ELSE 0 END) AS revoked_count
     FROM code_batches b LEFT JOIN claim_codes c ON c.batch_id = b.id
     GROUP BY b.id ORDER BY b.created_at DESC LIMIT 25'
)->fetchAll();

$redemptions = $pdo->query(
    'SELECT r.id, c.display_name, c.contact_key, rw.title AS reward_title, r.points_spent, r.status, r.created_at
     FROM redemptions r JOIN customers c ON c.id = r.customer_id JOIN rewards rw ON rw.id = r.reward_id
     ORDER BY r.created_at DESC LIMIT 30'
)->fetchAll();

$alerts = $pdo->query('SELECT * FROM fraud_alerts ORDER BY created_at DESC LIMIT 25')->fetchAll();

jsonResponse(['metrics' => $metrics, 'batches' => $batches, 'redemptions' => $redemptions, 'fraud_alerts' => $alerts]);

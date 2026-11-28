<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonError('Method not allowed.', 405);
}

$data = json_decode(file_get_contents('php://input') ?: '{}', true) ?: [];
$contact = strtolower(preg_replace('/\s+/', '', (string)($data['contact'] ?? '')) ?? '');
$sku = trim((string)($data['product_sku'] ?? 'WIDGET-100'));
$stars = (int)($data['stars'] ?? 0);
$review = trim((string)($data['review'] ?? ''));

if (strlen($contact) < 4 || $stars < 1 || $stars > 5) {
    jsonError('Valid contact and 1–5 star rating required.');
}

$pdo = getDb();
$stmt = $pdo->prepare('SELECT id FROM customers WHERE contact_key = ? LIMIT 1');
$stmt->execute([$contact]);
$cust = $stmt->fetch();
if (!$cust) {
    jsonError('Claim a box code or sign up first to rate a product.', 404);
}

$pdo->prepare(
    'INSERT INTO product_ratings (id, customer_id, product_sku, stars, review_text, created_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE stars = VALUES(stars), review_text = VALUES(review_text), created_at = VALUES(created_at)'
)->execute([uuid4(), $cust['id'], $sku, $stars, mb_substr($review, 0, 200), utcNow()]);

$avg = $pdo->prepare('SELECT ROUND(AVG(stars), 1) AS avg_stars, COUNT(*) AS total FROM product_ratings WHERE product_sku = ?');
$avg->execute([$sku]);
$stats = $avg->fetch();

jsonResponse(['product_sku' => $sku, 'avg_stars' => (float)$stats['avg_stars'], 'rating_count' => (int)$stats['total']]);

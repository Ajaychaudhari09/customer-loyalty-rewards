<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';

session_start(['cookie_httponly' => true, 'cookie_samesite' => 'Lax']);

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonError('Method not allowed.', 405);
}

$data = json_decode(file_get_contents('php://input') ?: '{}', true) ?: [];
$action = (string)($data['action'] ?? '');
$contact = strtolower(preg_replace('/\s+/', '', (string)($data['contact'] ?? '')) ?? '');
$password = (string)($data['password'] ?? '');
$name = trim((string)($data['name'] ?? ''));

if (strlen($contact) < 4 || strlen($contact) > 120) {
    jsonError('Please enter a valid email or phone number.');
}
if (strlen($password) < 6) {
    jsonError('Password must be at least 6 characters.');
}

$pdo = getDb();
$now = utcNow();

if ($action === 'signup') {
    if (mb_strlen($name) < 1 || mb_strlen($name) > 60) {
        jsonError('Name must be between 1 and 60 characters.');
    }
    $exists = $pdo->prepare('SELECT id, password_hash FROM customers WHERE contact_key = ? LIMIT 1');
    $exists->execute([$contact]);
    $row = $exists->fetch();
    if ($row && !empty($row['password_hash'])) {
        jsonError('Account already exists. Please sign in.', 409);
    }

    $hash = password_hash($password, PASSWORD_DEFAULT);
    if ($row) {
        $cid = $row['id'];
        $pdo->prepare('UPDATE customers SET display_name = ?, password_hash = ?, last_seen_at = ? WHERE id = ?')
            ->execute([$name, $hash, $now, $cid]);
    } else {
        $cid = uuid4();
        $pdo->prepare('INSERT INTO customers (id, contact_key, display_name, password_hash, points_balance, lifetime_points, created_at, last_seen_at) VALUES (?, ?, ?, ?, 0, 0, ?, ?)')
            ->execute([$cid, $contact, $name, $hash, $now, $now]);
    }
    $_SESSION['boxmint_customer_id'] = $cid;
    jsonResponse(['status' => 'signed_up', 'name' => $name, 'contact' => $contact], 201);
}

if ($action === 'login') {
    $stmt = $pdo->prepare('SELECT id, display_name, password_hash FROM customers WHERE contact_key = ? LIMIT 1');
    $stmt->execute([$contact]);
    $user = $stmt->fetch();
    if (!$user || empty($user['password_hash']) || !password_verify($password, $user['password_hash'])) {
        jsonError('Invalid contact or password.', 401);
    }
    $_SESSION['boxmint_customer_id'] = $user['id'];
    jsonResponse(['status' => 'logged_in', 'name' => $user['display_name'], 'contact' => $contact]);
}

jsonError('Unknown auth action.');

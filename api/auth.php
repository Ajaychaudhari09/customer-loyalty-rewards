<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';

initSession();
$pdo = getDb();

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $cust = currentCustomer($pdo);
    if (!$cust) {
        jsonResponse(['customer' => null]);
    }
    $ledger = $pdo->prepare('SELECT delta, reason, note, created_at FROM point_ledger WHERE customer_id = ? ORDER BY created_at DESC LIMIT 20');
    $ledger->execute([$cust['id']]);
    $reds = $pdo->prepare(
        'SELECT r.id, rw.title AS reward_title, r.points_spent, r.status, r.created_at
         FROM redemptions r JOIN rewards rw ON rw.id = r.reward_id
         WHERE r.customer_id = ? ORDER BY r.created_at DESC LIMIT 10'
    );
    $reds->execute([$cust['id']]);

    jsonResponse([
        'customer' => [
            'id' => $cust['id'],
            'display_name' => $cust['display_name'],
            'contact' => $cust['contact_key'],
            'points_balance' => (int)$cust['points_balance'],
            'lifetime_points' => (int)$cust['lifetime_points'],
            'tier' => computeTier((int)$cust['lifetime_points']),
            'ledger' => $ledger->fetchAll(),
            'redemptions' => $reds->fetchAll(),
        ],
    ]);
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonError('Method not allowed.', 405);
}

$data = json_decode(file_get_contents('php://input') ?: '{}', true) ?: [];
$action = (string)($data['action'] ?? '');

if ($action === 'logout') {
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $p = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000, $p['path'], $p['domain'], $p['secure'], $p['httponly']);
    }
    session_destroy();
    jsonResponse(['status' => 'logged_out']);
}

$now = utcNow();

if ($action === 'signup') {
    $name = trim((string)($data['name'] ?? ''));
    $contactRaw = strtolower(preg_replace('/\s+/', '', (string)($data['contact'] ?? '')) ?? '');
    $password = (string)($data['password'] ?? '');

    if (mb_strlen($name) < 2 || mb_strlen($name) > 60) {
        jsonError('Name must be between 2 and 60 characters.');
    }
    if (strlen($password) < 6) {
        jsonError('Password must be at least 6 characters.');
    }
    $contact = $contactRaw !== '' ? $contactRaw : ('member:' . strtolower(preg_replace('/[^a-z0-9]+/i', '-', $name) ?? $name));

    $dupName = $pdo->prepare('SELECT id FROM customers WHERE LOWER(display_name) = LOWER(?) LIMIT 1');
    $dupName->execute([$name]);
    if ($dupName->fetch()) {
        jsonError('That customer name is already registered. Please sign in with your name and password.', 409);
    }

    $dupContact = $pdo->prepare('SELECT id FROM customers WHERE contact_key = ? LIMIT 1');
    $dupContact->execute([$contact]);
    if ($dupContact->fetch()) {
        jsonError('An account with this email/phone already exists. Please sign in.', 409);
    }

    $cid = uuid4();
    $hash = password_hash($password, PASSWORD_DEFAULT);
    $pdo->prepare(
        'INSERT INTO customers (id, contact_key, display_name, password_hash, points_balance, lifetime_points, created_at, last_seen_at)
         VALUES (?, ?, ?, ?, 0, 0, ?, ?)'
    )->execute([$cid, $contact, $name, $hash, $now, $now]);

    session_regenerate_id(true);
    $_SESSION['boxmint_customer_id'] = $cid;

    jsonResponse([
        'status' => 'signed_up',
        'customer' => [
            'id' => $cid,
            'display_name' => $name,
            'contact' => $contact,
            'points_balance' => 0,
            'lifetime_points' => 0,
            'tier' => 'Bronze',
            'ledger' => [],
            'redemptions' => [],
        ],
    ], 201);
}

if ($action === 'login') {
    $identifier = trim((string)($data['identifier'] ?? $data['name'] ?? $data['contact'] ?? ''));
    $password = (string)($data['password'] ?? '');

    if ($identifier === '' || strlen($password) < 6) {
        jsonError('Enter your name (or email/phone) and password.');
    }

    $normContact = strtolower(preg_replace('/\s+/', '', $identifier) ?? '');
    $stmt = $pdo->prepare(
        'SELECT id, display_name, contact_key, password_hash, points_balance, lifetime_points
         FROM customers
         WHERE LOWER(display_name) = LOWER(?) OR contact_key = ?
         LIMIT 1'
    );
    $stmt->execute([$identifier, $normContact]);
    $user = $stmt->fetch();

    if (!$user || empty($user['password_hash']) || !password_verify($password, $user['password_hash'])) {
        jsonError('Invalid name/contact or password.', 401);
    }

    $pdo->prepare('UPDATE customers SET last_seen_at = ? WHERE id = ?')->execute([$now, $user['id']]);
    session_regenerate_id(true);
    $_SESSION['boxmint_customer_id'] = $user['id'];

    $ledger = $pdo->prepare('SELECT delta, reason, note, created_at FROM point_ledger WHERE customer_id = ? ORDER BY created_at DESC LIMIT 20');
    $ledger->execute([$user['id']]);

    jsonResponse([
        'status' => 'logged_in',
        'customer' => [
            'id' => $user['id'],
            'display_name' => $user['display_name'],
            'contact' => $user['contact_key'],
            'points_balance' => (int)$user['points_balance'],
            'lifetime_points' => (int)$user['lifetime_points'],
            'tier' => computeTier((int)$user['lifetime_points']),
            'ledger' => $ledger->fetchAll(),
        ],
    ]);
}

jsonError('Unknown auth action.');

<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';

header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: SAMEORIGIN');
header('Referrer-Policy: strict-origin-when-cross-origin');
header('Cache-Control: no-store');

const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

function initSession(): void {
    if (session_status() === PHP_SESSION_NONE) {
        session_start([
            'cookie_httponly' => true,
            'cookie_samesite' => 'Lax',
            'cookie_secure' => (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off'),
        ]);
    }
}

function currentCustomer(PDO $pdo): ?array {
    initSession();
    $cid = $_SESSION['boxmint_customer_id'] ?? '';
    if ($cid === '') {
        return null;
    }
    $stmt = $pdo->prepare('SELECT id, contact_key, display_name, points_balance, lifetime_points, created_at, last_seen_at FROM customers WHERE id = ? LIMIT 1');
    $stmt->execute([$cid]);
    $row = $stmt->fetch();
    return $row ?: null;
}

function jsonResponse(array $data, int $status = 200): never {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_SLASHES);
    exit;
}

function jsonError(string $message, int $status = 400): never {
    jsonResponse(['detail' => $message], $status);
}

function uuid4(): string {
    $data = random_bytes(16);
    $data[6] = chr((ord($data[6]) & 0x0f) | 0x40);
    $data[8] = chr((ord($data[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($data), 4));
}

function utcNow(): string {
    return (new DateTimeImmutable('now', new DateTimeZone('UTC')))->format('Y-m-d H:i:s.u');
}

function pepper(): string {
    return getenv('CODE_HMAC_PEPPER') ?: 'dev-local-loyalty-pepper-change-in-prod';
}

function hashBoxCode(string $canonical): string {
    return hash_hmac('sha256', $canonical, pepper());
}

function hashIp(string $ip): string {
    return substr(hash_hmac('sha256', $ip ?: 'unknown', pepper()), 0, 16);
}

function normalizeClaimCode(string $raw): array {
    $compact = preg_replace('/[^A-Z0-9]+/', '', strtoupper($raw)) ?? '';
    if (str_starts_with($compact, 'BOX') && strlen($compact) === 11) {
        $body = substr($compact, 3);
    } elseif (strlen($compact) === 8) {
        $body = $compact;
    } else {
        throw new InvalidArgumentException('Claim code must be in BOX-XXXX-XXXX format.');
    }
    return ['BOX-' . substr($body, 0, 4) . '-' . substr($body, 4), substr($body, 4)];
}

function generateBoxCode(): string {
    $len = strlen(CODE_ALPHABET);
    $p1 = '';
    $p2 = '';
    for ($i = 0; $i < 4; $i++) {
        $p1 .= CODE_ALPHABET[random_int(0, $len - 1)];
        $p2 .= CODE_ALPHABET[random_int(0, $len - 1)];
    }
    return "BOX-{$p1}-{$p2}";
}

function computeTier(int $lifetime): string {
    if ($lifetime >= 1500) return 'Gold';
    if ($lifetime >= 500) return 'Silver';
    return 'Bronze';
}

function requireAdmin(): void {
    $expected = getenv('ADMIN_ACCESS_TOKEN') ?: 'factory-owner-dev-token';
    $provided = $_SERVER['HTTP_X_ADMIN_TOKEN'] ?? '';
    if ($provided === '' || !hash_equals($expected, trim($provided))) {
        jsonError('Invalid or missing factory owner admin token.', 401);
    }
}

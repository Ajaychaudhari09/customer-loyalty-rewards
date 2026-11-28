<?php
declare(strict_types=1);
require_once __DIR__ . '/bootstrap.php';

$pdo = getDb();
$rows = $pdo->query('SELECT id, title, description, points_cost FROM rewards WHERE is_active = 1 ORDER BY points_cost ASC')->fetchAll();
jsonResponse(['rewards' => $rows]);

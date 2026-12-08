<?php
/**
 * Sesión del panel de administración.
 *
 *   GET    → { authenticated, csrf? }        ¿hay sesión? (y su token CSRF)
 *   POST   → { ok, csrf }                    iniciar sesión  {username, password}
 *   DELETE → { ok }                          cerrar sesión
 *
 * - La contraseña se compara con password_verify() contra el hash de config.php
 *   (nunca se guarda en texto plano).
 * - Límite de intentos fallidos por IP (tabla login_attempts) → 429.
 * - Al ingresar se regenera el id de sesión (evita fijación de sesión) y se
 *   crea un token CSRF aleatorio que el panel envía en cada cambio.
 */
declare(strict_types=1);
require __DIR__ . '/_bootstrap.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET') {
    $auth = is_admin();
    json_out(['authenticated' => $auth] + ($auth ? ['csrf' => $_SESSION['csrf']] : []));
}

if ($method === 'POST') {
    check_origin();
    $c = config();
    $ip = client_ip();
    $window = max(1, (int) ($c['login_window_minutes'] ?? 15));
    $maxAttempts = max(1, (int) ($c['login_max_attempts'] ?? 5));

    // Limpieza de registros viejos y conteo de intentos recientes de esta IP.
    db()->prepare('DELETE FROM login_attempts WHERE attempted_at < (NOW() - INTERVAL ? MINUTE)')->execute([$window * 4]);
    $q = db()->prepare('SELECT COUNT(*) FROM login_attempts WHERE ip = ? AND attempted_at > (NOW() - INTERVAL ? MINUTE)');
    $q->execute([$ip, $window]);
    if ((int) $q->fetchColumn() >= $maxAttempts) json_error(429, 'locked');

    $in = read_json();
    $user = is_string($in['username'] ?? null) ? $in['username'] : '';
    $pass = is_string($in['password'] ?? null) ? $in['password'] : '';

    // Ambas comprobaciones siempre se ejecutan (tiempo de respuesta similar).
    $userOk = hash_equals((string) $c['admin_user'], $user);
    $passOk = password_verify($pass, (string) $c['admin_password_hash']);

    if (!$userOk || !$passOk || strlen($pass) > 200) {
        db()->prepare('INSERT INTO login_attempts (ip) VALUES (?)')->execute([$ip]);
        usleep(random_int(250000, 600000)); // frena ataques de fuerza bruta
        json_error(401, 'invalid_credentials');
    }

    db()->prepare('DELETE FROM login_attempts WHERE ip = ?')->execute([$ip]);
    start_session();
    session_regenerate_id(true);
    $_SESSION = ['admin' => true, 'csrf' => bin2hex(random_bytes(32)), 'last' => time()];
    json_out(['ok' => true, 'csrf' => $_SESSION['csrf']]);
}

if ($method === 'DELETE') {
    check_origin();
    start_session();
    $_SESSION = [];
    $p = session_get_cookie_params();
    setcookie(session_name(), '', [
        'expires' => time() - 3600,
        'path' => $p['path'],
        'secure' => $p['secure'],
        'httponly' => true,
        'samesite' => 'Strict',
    ]);
    session_destroy();
    json_out(['ok' => true]);
}

header('Allow: GET, POST, DELETE');
json_error(405, 'method_not_allowed');

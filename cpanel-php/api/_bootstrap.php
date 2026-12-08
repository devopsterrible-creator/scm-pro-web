<?php
/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  NÚCLEO COMÚN DE LA API  ·  configuración, base de datos, sesión y validación
 * ─────────────────────────────────────────────────────────────────────────────
 * Lo incluyen auth.php, projects.php y upload.php. No se puede abrir directo
 * (404 y bloqueado en .htaccess).
 *
 * Seguridad aplicada aquí:
 *  - PDO con consultas preparadas reales (sin emulación) → sin inyección SQL.
 *  - Sesión con cookie HttpOnly + SameSite=Strict (+ Secure con HTTPS),
 *    modo estricto e inactividad máxima.
 *  - Escrituras: sesión de admin + token CSRF (cabecera X-CSRF-Token) +
 *    verificación del Origin.
 *  - Textos: se quitan caracteres de control y se recortan; las URLs de
 *    imagen solo pueden apuntar a la carpeta de subidas (o /images/ del sitio).
 *  - Las respuestas son JSON con `nosniff` y sin caché.
 */
declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) {
    http_response_code(404);
    exit;
}

/* ───────────────────────────── Respuestas JSON ─────────────────────────── */

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');
header('Referrer-Policy: same-origin');
header('X-Frame-Options: DENY');

function json_out($data, int $status = 200): void
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function json_error(int $status, string $error): void
{
    json_out(['error' => $error], $status);
}

/* ───────────────────────────── Configuración ───────────────────────────── */

/**
 * Busca config.php (en este orden):
 *  1. Variable de entorno SCM_CONFIG (ruta absoluta), si el hosting la permite.
 *  2. /home/USUARIO/scm-private/config.php  (FUERA de public_html: recomendado).
 *  3. public_html/api/config.php            (protegido por .htaccess).
 */
function config(): array
{
    static $cfg = null;
    if ($cfg !== null) return $cfg;
    $candidates = array_filter([
        getenv('SCM_CONFIG') ?: null,
        dirname(__DIR__, 2) . '/scm-private/config.php',
        __DIR__ . '/config.php',
    ]);
    foreach ($candidates as $path) {
        if (is_file($path)) {
            $cfg = require $path;
            return $cfg;
        }
    }
    json_error(500, 'config_missing');
}

/** Rubros válidos (deben coincidir con src/data/rubros.ts). */
const RUBROS = ['electricidad', 'climatizacion', 'refrigeracion', 'agua', 'seguridad', 'infraestructura', 'diseno'];

/* ───────────────────────────── Base de datos ───────────────────────────── */

function db(): PDO
{
    static $pdo = null;
    if ($pdo) return $pdo;
    $c = config();
    try {
        $pdo = new PDO(
            "mysql:host={$c['db_host']};dbname={$c['db_name']};charset=utf8mb4",
            $c['db_user'],
            $c['db_pass'],
            [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_EMULATE_PREPARES => false, // consultas preparadas reales
            ]
        );
    } catch (PDOException $e) {
        error_log('[scm-api] DB: ' . $e->getMessage()); // nunca se muestra al visitante
        json_error(500, 'db_unavailable');
    }
    return $pdo;
}

/* ──────────────────────────────── Sesión ───────────────────────────────── */

function is_https(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (int) ($_SERVER['SERVER_PORT'] ?? 0) === 443;
}

function start_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) return;
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    session_name('scm_admin');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'secure' => is_https(),
        'httponly' => true,   // JavaScript no puede leer la cookie
        'samesite' => 'Strict',
    ]);
    session_start();

    // Cierre por inactividad.
    $idle = (int) (config()['session_idle_minutes'] ?? 120) * 60;
    if (!empty($_SESSION['admin']) && time() - (int) ($_SESSION['last'] ?? 0) > $idle) {
        $_SESSION = [];
        session_regenerate_id(true);
    }
    if (!empty($_SESSION['admin'])) $_SESSION['last'] = time();
}

function is_admin(): bool
{
    start_session();
    return !empty($_SESSION['admin']);
}

/** Rechaza peticiones que vienen de otro dominio (si el navegador envía Origin). */
function check_origin(): void
{
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin === '') return;
    $self = (is_https() ? 'https://' : 'http://') . ($_SERVER['HTTP_HOST'] ?? '');
    $allowed = rtrim((string) (config()['allowed_origin'] ?? ''), '/');
    if ($origin !== $allowed && $origin !== $self) json_error(403, 'origin');
}

/** Exige sesión de admin + token CSRF válido. Usar en toda escritura. */
function require_admin_write(): void
{
    check_origin();
    if (!is_admin()) json_error(401, 'unauthorized');
    $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!is_string($token) || empty($_SESSION['csrf']) || !hash_equals($_SESSION['csrf'], $token)) {
        json_error(403, 'csrf');
    }
}

/** IP del cliente. Solo REMOTE_ADDR (las cabeceras X-Forwarded-For se pueden falsificar). */
function client_ip(): string
{
    return substr((string) ($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0'), 0, 45);
}

/* ───────────────────────────── Entrada y validación ────────────────────── */

/** Lee el cuerpo JSON (máx. 64 KB). */
function read_json(): array
{
    $raw = file_get_contents('php://input', false, null, 0, 65536 + 1);
    if ($raw === false || strlen($raw) > 65536) json_error(413, 'too_large');
    $data = json_decode($raw ?: '{}', true, 8);
    if (!is_array($data)) json_error(400, 'invalid_json');
    return $data;
}

/** Texto limpio: sin caracteres de control ni marcas bidi, recortado. */
function clean_text($value, int $max): string
{
    if (!is_string($value) && !is_numeric($value)) return '';
    $s = (string) $value;
    if (!mb_check_encoding($s, 'UTF-8')) return '';
    $s = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\x{202A}-\x{202E}\x{2066}-\x{2069}]/u', '', $s) ?? '';
    return mb_substr(trim($s), 0, $max);
}

function valid_id($id): bool
{
    return is_string($id) && preg_match('/^[a-z0-9][a-z0-9-]{1,39}$/i', $id) === 1;
}

/** ¿La URL es una foto válida? Solo la carpeta de subidas o /images/ del sitio. */
function valid_image_url($url): bool
{
    if (!is_string($url) || strlen($url) > 200 || str_contains($url, '..')) return false;
    $prefix = preg_quote((string) config()['upload_url'], '#');
    return preg_match('#^' . $prefix . '[a-f0-9]{32}\.(?:jpg|png|webp)$#', $url) === 1
        || preg_match('#^/images/[\w\-/]+\.(?:jpe?g|png|webp)$#i', $url) === 1;
}

/**
 * Valida y normaliza un proyecto recibido del panel.
 * Devuelve [datos, null] o [null, 'campo_con_error'].
 */
function validate_project(array $in): array
{
    $title = clean_text($in['title'] ?? '', 120);
    if (mb_strlen($title) < 3) return [null, 'title'];
    $rubro = $in['rubro'] ?? '';
    if (!in_array($rubro, RUBROS, true)) return [null, 'rubro'];
    $description = clean_text($in['description'] ?? '', 600);
    if (mb_strlen($description) < 20) return [null, 'description'];

    $kpis = [];
    foreach (array_slice(is_array($in['kpis'] ?? null) ? $in['kpis'] : [], 0, 4) as $k) {
        if (!is_array($k)) continue;
        $value = clean_text($k['value'] ?? '', 16);
        $label = clean_text($k['label'] ?? '', 40);
        if ($value !== '' && $label !== '') $kpis[] = ['value' => $value, 'label' => $label];
    }
    if (count($kpis) < 1) return [null, 'kpis'];

    $images = [];
    $max = (int) (config()['max_images'] ?? 5);
    foreach (is_array($in['images'] ?? null) ? $in['images'] : [] as $url) {
        if (!valid_image_url($url)) return [null, 'images'];
        $images[] = $url;
    }
    $images = array_values(array_unique($images));
    if (count($images) < 1 || count($images) > $max) return [null, 'images'];

    return [[
        'title' => $title,
        'rubro' => $rubro,
        'location' => clean_text($in['location'] ?? '', 80),
        'year' => clean_text($in['year'] ?? '', 9),
        'client' => clean_text($in['client'] ?? '', 80),
        'description' => $description,
        'kpis' => json_encode($kpis, JSON_UNESCAPED_UNICODE),
        'images' => json_encode($images, JSON_UNESCAPED_SLASHES),
        'published' => !empty($in['published']) ? 1 : 0,
    ], null];
}

/** Fila de MySQL → JSON para el sitio. */
function project_json(array $row): array
{
    return [
        'id' => $row['id'],
        'title' => $row['title'],
        'rubro' => $row['rubro'],
        'location' => $row['location'],
        'year' => $row['year'],
        'client' => $row['client'],
        'description' => $row['description'],
        'kpis' => json_decode((string) $row['kpis'], true) ?: [],
        'images' => json_decode((string) $row['images'], true) ?: [],
        'published' => (bool) $row['published'],
        'sortOrder' => (int) $row['sort_order'],
    ];
}

/**
 * Borra del disco una foto subida (solo si es de la carpeta de subidas).
 * Protegido contra path traversal: nombre validado + realpath dentro de upload_dir.
 */
function delete_upload(string $url): void
{
    $prefix = (string) config()['upload_url'];
    if (!str_starts_with($url, $prefix)) return;
    $name = substr($url, strlen($prefix));
    if (preg_match('/^[a-f0-9]{32}\.(?:jpg|png|webp)$/', $name) !== 1) return;
    $dir = realpath((string) config()['upload_dir']);
    $file = $dir ? realpath($dir . DIRECTORY_SEPARATOR . $name) : false;
    if ($dir && $file && str_starts_with($file, $dir . DIRECTORY_SEPARATOR) && is_file($file)) {
        @unlink($file);
    }
}

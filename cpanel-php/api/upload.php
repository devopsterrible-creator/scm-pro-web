<?php
/**
 * Subida de UNA foto de proyecto.
 *
 *   POST upload.php  (multipart/form-data, campo "file")  → 201 { url }
 *   Requiere sesión de admin + token CSRF.
 *
 * Validaciones, en orden:
 *  1. Un solo archivo, sin errores de subida y recibido por HTTP (is_uploaded_file).
 *  2. Tamaño máximo (config.php → max_upload_bytes).
 *  3. Tipo REAL del contenido con finfo (no se confía en el tipo que envía el navegador):
 *     image/jpeg, image/png o image/webp.
 *  4. Extensión del nombre original permitida (jpg, jpeg, png, webp) y coherente con el tipo.
 *  5. Que sea una imagen decodificable (getimagesize) con dimensiones razonables.
 *  6. Si el servidor tiene GD, la imagen se recodifica: elimina metadatos y
 *     cualquier contenido extra escondido en el archivo.
 *  7. Nombre final aleatorio (32 caracteres hex): el nombre original se descarta,
 *     así no hay path traversal ni sobrescrituras.
 */
declare(strict_types=1);
require __DIR__ . '/_bootstrap.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    json_error(405, 'method_not_allowed');
}
require_admin_write();

$c = config();
$f = $_FILES['file'] ?? null;
if (!is_array($f) || is_array($f['name'] ?? null)) json_error(400, 'file');
if (($f['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) json_error(400, 'upload_error');
if (!is_uploaded_file($f['tmp_name'])) json_error(400, 'file');

$maxBytes = (int) ($c['max_upload_bytes'] ?? 5 * 1024 * 1024);
if ((int) $f['size'] <= 0 || (int) $f['size'] > $maxBytes) json_error(413, 'too_large');

// Tipo real según el contenido del archivo.
$types = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];
$mime = (new finfo(FILEINFO_MIME_TYPE))->file($f['tmp_name']) ?: '';
if (!isset($types[$mime])) json_error(415, 'type');

// Extensión del nombre original: permitida y coherente con el tipo real.
$ext = strtolower(pathinfo((string) $f['name'], PATHINFO_EXTENSION));
$extToMime = ['jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp'];
if (!isset($extToMime[$ext]) || $extToMime[$ext] !== $mime) json_error(415, 'extension');

$info = @getimagesize($f['tmp_name']);
if ($info === false || $info[0] < 1 || $info[1] < 1 || $info[0] > 12000 || $info[1] > 12000) json_error(415, 'not_image');

// Carpeta de destino (se crea si no existe).
$dir = rtrim((string) $c['upload_dir'], '/\\');
if (!is_dir($dir) && !mkdir($dir, 0755, true)) json_error(500, 'upload_dir');
$name = bin2hex(random_bytes(16)) . '.' . $types[$mime];
$dest = $dir . DIRECTORY_SEPARATOR . $name;

// Recodificación con GD (si está disponible); si no, se mueve tal cual.
$saved = false;
if (extension_loaded('gd')) {
    $img = match ($mime) {
        'image/jpeg' => @imagecreatefromjpeg($f['tmp_name']),
        'image/png' => @imagecreatefrompng($f['tmp_name']),
        'image/webp' => function_exists('imagecreatefromwebp') ? @imagecreatefromwebp($f['tmp_name']) : false,
    };
    if ($img) {
        if ($mime === 'image/png') {
            imagealphablending($img, false);
            imagesavealpha($img, true);
        }
        $saved = match ($mime) {
            'image/jpeg' => imagejpeg($img, $dest, 85),
            'image/png' => imagepng($img, $dest, 6),
            'image/webp' => function_exists('imagewebp') && imagewebp($img, $dest, 85),
        };
        imagedestroy($img);
    }
}
if (!$saved && !move_uploaded_file($f['tmp_name'], $dest)) json_error(500, 'store');
@chmod($dest, 0644);

json_out(['url' => rtrim((string) $c['upload_url'], '/') . '/' . $name], 201);

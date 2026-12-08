<?php
/**
 * Proyectos del carrusel.
 *
 *   GET    projects.php                  → { projects: [...] } solo publicados (público)
 *   GET    projects.php?all=1            → incluye borradores (requiere sesión de admin)
 *   POST   projects.php                  → crear      { project }        (admin + CSRF)
 *   PUT    projects.php?id=ID            → editar     { project }        (admin + CSRF)
 *   PUT    projects.php?action=reorder   → reordenar  { ids: [...] }     (admin + CSRF)
 *   DELETE projects.php?id=ID            → eliminar                       (admin + CSRF)
 *
 * Todas las consultas usan sentencias preparadas (PDO). Al editar o eliminar,
 * las fotos que dejan de usarse se borran de la carpeta de subidas.
 */
declare(strict_types=1);
require __DIR__ . '/_bootstrap.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$id = $_GET['id'] ?? null;

function find_project(string $id): ?array
{
    $q = db()->prepare('SELECT * FROM projects WHERE id = ?');
    $q->execute([$id]);
    return $q->fetch() ?: null;
}

/* ─────────────────────────────── Lectura ───────────────────────────────── */

if ($method === 'GET') {
    $all = isset($_GET['all']) && is_admin();
    $sql = 'SELECT * FROM projects ' . ($all ? '' : 'WHERE published = 1 ') . 'ORDER BY sort_order ASC, created_at ASC';
    $rows = db()->query($sql)->fetchAll();
    json_out(['projects' => array_map('project_json', $rows)]);
}

/* ─────────────────────────────── Escritura ─────────────────────────────── */

require_admin_write();

// Crear
if ($method === 'POST') {
    [$data, $err] = validate_project(read_json());
    if ($err) json_error(422, $err);
    $newId = 'p-' . bin2hex(random_bytes(6));
    $next = (int) db()->query('SELECT COALESCE(MAX(sort_order), -1) + 1 FROM projects')->fetchColumn();
    $q = db()->prepare(
        'INSERT INTO projects (id, title, rubro, location, year, client, description, kpis, images, published, sort_order)
         VALUES (:id, :title, :rubro, :location, :year, :client, :description, :kpis, :images, :published, :sort_order)'
    );
    $q->execute($data + ['id' => $newId, 'sort_order' => $next]);
    json_out(['project' => project_json(find_project($newId))], 201);
}

// Reordenar
if ($method === 'PUT' && ($_GET['action'] ?? '') === 'reorder') {
    $ids = read_json()['ids'] ?? null;
    if (!is_array($ids) || count($ids) > 500) json_error(422, 'ids');
    foreach ($ids as $pid) {
        if (!valid_id($pid)) json_error(422, 'ids');
    }
    $pdo = db();
    $pdo->beginTransaction();
    $q = $pdo->prepare('UPDATE projects SET sort_order = ? WHERE id = ?');
    foreach (array_values($ids) as $i => $pid) $q->execute([$i, $pid]);
    $pdo->commit();
    json_out(['ok' => true]);
}

if (!valid_id($id)) json_error(400, 'id');
$current = find_project($id);
if (!$current) json_error(404, 'not_found');
$oldImages = json_decode((string) $current['images'], true) ?: [];

// Editar
if ($method === 'PUT') {
    [$data, $err] = validate_project(read_json());
    if ($err) json_error(422, $err);
    $q = db()->prepare(
        'UPDATE projects SET title = :title, rubro = :rubro, location = :location, year = :year, client = :client,
         description = :description, kpis = :kpis, images = :images, published = :published WHERE id = :id'
    );
    $q->execute($data + ['id' => $id]);
    // Fotos quitadas en esta edición → se borran del disco.
    foreach (array_diff($oldImages, json_decode($data['images'], true)) as $url) delete_upload((string) $url);
    json_out(['project' => project_json(find_project($id))]);
}

// Eliminar
if ($method === 'DELETE') {
    db()->prepare('DELETE FROM projects WHERE id = ?')->execute([$id]);
    foreach ($oldImages as $url) delete_upload((string) $url);
    json_out(['ok' => true]);
}

header('Allow: GET, POST, PUT, DELETE');
json_error(405, 'method_not_allowed');

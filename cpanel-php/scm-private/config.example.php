<?php
/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  CONFIGURACIÓN PRIVADA DE LA API (credenciales)  ·  SCM PRO
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * 1. Copia este archivo como `config.php` en una carpeta FUERA de public_html:
 *        /home/TU_USUARIO_CPANEL/scm-private/config.php
 *    (así nunca se puede descargar desde el navegador). La API lo busca ahí
 *    automáticamente. Si tu hosting no lo permite, ponlo en public_html/api/
 *    como `config.php`: el .htaccess de esa carpeta bloquea su descarga.
 * 2. Completa los datos de MySQL (cPanel → Bases de datos MySQL).
 * 3. Genera el hash de la contraseña del panel (NO escribas la contraseña aquí):
 *        php -r 'echo password_hash("TU_CONTRASEÑA_LARGA", PASSWORD_DEFAULT), PHP_EOL;'
 *    (cPanel → Terminal, o cualquier PHP local) y pégalo en admin_password_hash.
 */
return [
    // ── Base de datos ──────────────────────────────────────────────────────
    'db_host' => 'localhost',
    'db_name' => 'usuario_scm',          // cPanel antepone tu usuario: usuario_nombre
    'db_user' => 'usuario_scmadmin',
    'db_pass' => 'CAMBIAR',

    // ── Acceso al panel ────────────────────────────────────────────────────
    'admin_user'          => 'admin',
    'admin_password_hash' => '$2y$10$REEMPLAZAR_POR_EL_HASH_GENERADO',

    // ── Seguridad ──────────────────────────────────────────────────────────
    // Origen exacto del sitio: se rechazan escrituras desde otros dominios.
    'allowed_origin'       => 'https://scm-pro.cl',
    'login_max_attempts'   => 5,           // intentos fallidos permitidos…
    'login_window_minutes' => 15,          // …en esta ventana de tiempo (por IP)
    'session_idle_minutes' => 120,         // cierre de sesión por inactividad

    // ── Subidas de imágenes ────────────────────────────────────────────────
    // Carpeta física (absoluta) y su URL pública. Deben corresponder.
    'upload_dir'       => '/home/TU_USUARIO_CPANEL/public_html/uploads/projects',
    'upload_url'       => '/uploads/projects/',
    'max_upload_bytes' => 5 * 1024 * 1024, // 5 MB por foto (ya reducida en el navegador)
    'max_images'       => 5,
];

# Intocables del servidor · SCM PRO

Estas rutas de producción **no se reemplazan, mueven, renombran ni borran** al
publicar el sitio. Además, **nunca** forman parte del paquete de deploy.
`deploy/build-package.mjs` aborta si alguna aparece dentro del build.

Servidor: cuenta cPanel `scmpro`, dominio principal `scm-pro.cl`, document root
`/home/scmpro/public_html`.

## Dentro de `public_html` (el script los vigila)

| Ruta | Por qué no se toca |
|---|---|
| `public_html/.well-known/` | Validación de AutoSSL / Let's Encrypt. Si se pierde, el certificado puede no renovarse. |
| `public_html/api/` | API PHP (login, proyectos, subida de fotos). No cambia en los deploys de frontend. Se publica aparte desde `cpanel-php/api/` y solo cuando cambia el PHP. |
| `public_html/uploads/` | Fotos de proyectos subidas desde el panel (`uploads/projects/<32 hex>.jpg/png/webp`) más su `.htaccess` antiscripts. **Solo existen en el servidor** y la base de datos guarda sus URLs (`/uploads/projects/…`): si se pierden, las tarjetas quedan sin foto. |
| `public_html/.htaccess` | Contiene bloques que genera cPanel (php ini directives y handler de PHP). **Nunca se sube el del build**: se edita a mano con `deploy/htaccess.production` (RUNBOOK, paso 6), previo respaldo. |
| `public_html/.user.ini` | Configuración de PHP para PHP-FPM (límites de subida, memoria). La aplica PHP, no el sitio estático. Revisarla es tarea aparte (RUNBOOK, anexo B). |

## Fuera de `public_html`

| Ruta | Por qué no se toca |
|---|---|
| `/home/scmpro/scm-private/config.php` | Credenciales de MySQL, hash de la contraseña del panel y rutas de subida. No está en el repo (solo `config.example.php`). Únicos cambios permitidos: rotar `db_pass` (RUNBOOK, anexo D). |
| Base de datos MySQL (tablas `projects` y `login_attempts`) | Contenido real del sitio. Los deploys de frontend no la tocan. **`cpanel-php/schema.sql` NUNCA se ejecuta contra producción**: su `INSERT IGNORE` vuelve a crear los 6 proyectos de ejemplo que se hayan borrado. |
| `/home/scmpro/scm-releases/` | Respaldos de cada deploy (código anterior, uploads, `.htaccess`, `.user.ini`). Es la base del rollback. Cuándo se puede depurar: RUNBOOK, paso 10. |

## Archivos locales que nunca se suben

- `out.zip` (raíz del repo): es de un deploy viejo (8-dic) y sus rutas empiezan con `out/`. Al extraerlo crearía `public_html/out/…`. Solo se suben los zips de `deploy/dist/` generados en el momento.
- `out/.htaccess`: lo copia el build desde `public/.htaccess`, pero no trae los bloques de cPanel.
- Cualquier `.sql`, `.env*`, `config.php`, `*.pem` / `*.key`.

## Regla para el código del sitio

No crear en `public/` ni en `src/app/` nada que se llame `api`, `uploads`,
`.well-known`, `.htaccess` (aparte del de `public/`) ni `.user.ini`. Al extraer
el paquete en `public_html` se mezclaría con lo real. El script lo detecta y aborta.

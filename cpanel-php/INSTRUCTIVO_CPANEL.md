# Instructivo — API de proyectos en cPanel (PHP + MySQL)

Esta carpeta contiene el "backend" del panel de administración oculto del sitio:
login, proyectos del carrusel y subida de fotos. Requiere **PHP 8.0+** (con
`pdo_mysql` y `fileinfo`; `gd` recomendado) y **MySQL 5.7+ / MariaDB 10.2+**.

```
cpanel-php/
├─ schema.sql                    → tablas + los 6 proyectos iniciales
├─ scm-private/config.example.php→ credenciales (copiar como config.php FUERA de public_html)
├─ api/                          → subir a public_html/api/
│  ├─ .htaccess                  → bloquea _bootstrap.php, config.php, listados
│  ├─ _bootstrap.php             → núcleo: BD, sesión, CSRF, validación
│  ├─ auth.php                   → login / sesión / logout
│  ├─ projects.php               → listar (público) y crear/editar/ordenar/borrar (admin)
│  └─ upload.php                 → subida de fotos (finfo, extensión, tamaño, nombre aleatorio)
└─ uploads/projects/.htaccess    → subir a public_html/uploads/projects/ (impide ejecutar scripts)
```

## Pasos

1. **Base de datos.** cPanel → *Bases de datos MySQL*: crea la base (p. ej.
   `usuario_scm`) y un usuario con todos los privilegios sobre ella. Luego
   *phpMyAdmin* → selecciona la base → *Importar* → `schema.sql`.
2. **Configuración privada.** Crea la carpeta `/home/TU_USUARIO/scm-private/`
   (al lado de `public_html`, **no dentro**) y sube ahí `config.example.php`
   renombrado como `config.php`. Completa:
   - `db_name`, `db_user`, `db_pass` (los del paso 1).
   - `admin_user` y `admin_password_hash`. El hash se genera con
     cPanel → *Terminal*:
     `php -r 'echo password_hash("UNA-CONTRASEÑA-LARGA", PASSWORD_DEFAULT), PHP_EOL;'`
     Nunca escribas la contraseña en texto plano en el archivo.
   - `allowed_origin`: `https://scm-pro.cl` (tu dominio exacto, con https).
   - `upload_dir`: `/home/TU_USUARIO/public_html/uploads/projects`.
   > Si tu plan no permite carpetas fuera de `public_html`, deja `config.php`
   > dentro de `public_html/api/`: su `.htaccess` impide descargarlo.
3. **Archivos.** Sube `api/` a `public_html/api/` y `uploads/projects/.htaccess`
   a `public_html/uploads/projects/` (la carpeta debe poder escribirla PHP:
   permisos 755).
4. **HTTPS.** Activa SSL (cPanel → *SSL/TLS Status* → AutoSSL). La cookie de
   sesión se marca `Secure` automáticamente con HTTPS.
5. **Probar.** Abre `https://scm-pro.cl/api/projects.php`: debe responder JSON
   con los proyectos. En el sitio, pulsa **Ctrl + L** (fuera de un campo de
   texto), ingresa y edita un proyecto.

## Ruta de la API en el sitio

El sitio llama a `/api/…` en su mismo dominio. Si usas otra carpeta, define al
compilar `NEXT_PUBLIC_SCM_API_BASE=/otra-carpeta` (archivo `.env.production`)
o edita `src/config/admin.ts` → `apiBase`. Debe ser el **mismo dominio**: la
política de seguridad del sitio (CSP `connect-src 'self'`) bloquea otros.

## Seguridad incluida

- **SQL:** solo consultas preparadas PDO (`ATTR_EMULATE_PREPARES = false`).
- **Login:** `password_verify` contra hash; máx. 5 intentos fallidos por IP cada
  15 min (configurable); id de sesión regenerado al ingresar; cookie `HttpOnly`,
  `SameSite=Strict`, `Secure`; cierre por inactividad (120 min).
- **Escrituras:** sesión + token CSRF (cabecera `X-CSRF-Token`) + verificación
  de `Origin`.
- **Datos:** textos sin caracteres de control y con largo máximo; rubro de una
  lista cerrada; URLs de foto solo de `/uploads/projects/` (nombre hex de 32
  caracteres) o `/images/`; máx. 5 fotos y 1–4 KPIs.
- **Subidas:** tipo real con `finfo`, extensión permitida y coherente, tamaño
  máximo, `getimagesize`, recodificación con GD (elimina contenido oculto),
  nombre aleatorio, y `.htaccess` que impide ejecutar cualquier script en la
  carpeta. Al quitar fotos de un proyecto o borrarlo, sus archivos se eliminan
  (solo dentro de `upload_dir`; protegido contra path traversal).

## Notas

- Fotos subidas pero no guardadas (p. ej. si cierras el formulario a mitad de
  un guardado fallido) quedan en `uploads/projects/` sin uso; puedes borrarlas
  a mano si llegaran a acumularse.
- Si tu hosting bloquea los métodos `PUT`/`DELETE` (algunas reglas de
  ModSecurity), pide al soporte habilitarlos para `/api/`.
- **Publicación del sitio Next.js en cPanel:** los endpoints PHP conviven con
  el sitio en el mismo dominio. Si el sitio se publica como app Node.js
  (cPanel → *Setup Node.js App*), verifica que `/api/*.php` lo siga sirviendo
  Apache/PHP. Si se publica como sitio estático (`output: "export"` en
  `next.config.ts`), las cabeceras de seguridad de `next.config.ts` deben
  pasarse a un `.htaccess` en `public_html`. Esa elección de despliegue no se
  cambió en este paso.

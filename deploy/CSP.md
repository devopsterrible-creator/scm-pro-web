# CSP y cabeceras de seguridad · procedimiento aparte (DESPUÉS del deploy)

**Para quién:** quien administra el sitio en cPanel y Cloudflare.
**Cuándo:** solo cuando el deploy del frontend lleve al menos unos días estable. Es **un cambio a la vez**: no lo mezcles con permisos, `.user.ini` ni la rotación de la contraseña de MySQL.

El deploy de hoy (`deploy/htaccess.production`) **no agrega cabeceras de seguridad**. Este procedimiento las agrega en dos fases:

| Fase | Archivo | Qué hace |
|---|---|---|
| 1 · Observar (3–7 días) | `deploy/htaccess.production-csp-report-only` | La CSP va como `Content-Security-Policy-Report-Only`: el navegador **avisa en la consola** lo que bloquearía, **sin bloquear nada**. También se agregan `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy` y `Cross-Origin-Opener-Policy`. Son de bajo riesgo para este sitio. |
| 2 · Aplicar | `deploy/htaccess.production-csp` | La CSP se aplica de verdad (`Content-Security-Policy`) y suma `upgrade-insecure-requests`, que en modo Report-Only se ignora. |

Los tres archivos los genera `deploy/make-htaccess.mjs` a partir del `.htaccess` real del servidor. Los bloques de cPanel van textuales en los tres. Si el `.htaccess` del servidor cambió (por ejemplo, si alguien usó el Editor MultiPHP INI), **vuelve a generarlos antes** (paso 0).

## La política (igual en las dos fases)

```
default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline';
img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none';
base-uri 'self'; form-action 'self'; frame-ancestors 'self'
```

Por qué cada excepción:
- `script-src 'unsafe-inline'`: Next.js mete scripts en línea para hidratar la página exportada.
- `img-src data: blob:`: el sitio genera imágenes en el navegador:
  - **Vistas previas del panel de subida:** `ProjectForm` usa `URL.createObjectURL(file)`, o sea `blob:`. La reducción de la foto antes de subirla usa `canvas.toBlob` y `FileReader`, que dan `blob:` y `data:`.
  - El efecto de vidrio líquido arma un SVG y lo carga como imagen.
  - La textura de las portadas es un SVG en `data:`.
- `connect-src 'self'`: el panel solo habla con `/api/` del mismo dominio.

## Paso 0 · Preparar
1. Descarga el `.htaccess` actual de `public_html` (File Manager → seleccionar → **Descargar**) y guárdalo como respaldo con fecha.
2. Genera los archivos con ese mismo archivo:
   ```
   node deploy/make-htaccess.mjs <ruta al .htaccess descargado>
   ```
   Si aborta, el servidor tiene líneas nuevas: no sigas hasta revisarlas.
3. Revisa en Cloudflare (dash.cloudflare.com → scm-pro.cl). Estas funciones inyectan scripts de terceros que una CSP estricta bloquea:
   - **Web Analytics** (Analytics & Logs → Web Analytics; o "Automatic setup" en el sitio) carga `https://static.cloudflareinsights.com/beacon.min.js` y envía datos a `https://cloudflareinsights.com`. Con esta CSP **queda bloqueado**: el sitio funciona igual, pero Web Analytics deja de contar visitas. Tienes dos opciones:
     - desactivarlo;
     - agregar `https://static.cloudflareinsights.com` a `script-src` y `https://cloudflareinsights.com` a `connect-src`, en `deploy/make-htaccess.mjs` (constante `CSP`) y en `public/.htaccess`, y regenerar.
   - **Rocket Loader** (Speed → Optimization) debe estar **apagado**. Ya se apaga en el deploy; confírmalo.
   - **Email Address Obfuscation** y los desafíos de bot (`/cdn-cgi/…`) se sirven desde el mismo dominio y no deberían chocar. Igual, mira la consola.

## Fase 1 · Report-Only
1. Cloudflare → **Development Mode → On**.
2. File Manager → `public_html/.htaccess` → **Editar** → **Ctrl+A** → pega **todo** `deploy/htaccess.production-csp-report-only` → **Guardar cambios**.
3. Prueba inmediata:
   - el sitio carga (si da **Error 500**, pega el respaldo del paso 0 y guarda);
   - `/api/projects.php` responde;
   - una ruta inexistente muestra el 404.
4. Cloudflare → **Purge Everything**.
5. Durante **3 a 7 días**, con F12 → **Console** abierta, recorre:
   - la portada en escritorio y en el celular (con el inspector remoto, o desde un escritorio con la vista móvil);
   - el cambio de tema claro/oscuro;
   - el carrusel de proyectos y sus fotos;
   - **el panel**: Ctrl + L → login → editar un proyecto → **agregar una foto y mirar la vista previa** → guardar en borrador → eliminar el proyecto de prueba.

   Busca mensajes `[Report Only] Refused to …`. Cada uno dice qué directiva y qué URL.
6. Para cada aviso:
   - **Es nuestro** (por ejemplo un `blob:` o `data:` en un lugar que no esperábamos): se agrega a la directiva que corresponde, en `make-htaccess.mjs` **y** en `public/.htaccess`, y se regenera.
   - **Es de Cloudflare u otro tercero:** decide si lo desactivas o lo permites (ver paso 0).
   - Repite la fase 1 con el archivo regenerado hasta que la consola quede limpia.

## Fase 2 · Aplicar
1. Cloudflare → **Development Mode → On**.
2. **Editar** `.htaccess` → **Ctrl+A** → pega **todo** `deploy/htaccess.production-csp` → **Guardar cambios**.
3. Prueba inmediata, igual que en la fase 1. Además, en DevTools → Network → documento de la portada, deben verse `content-security-policy`, `x-frame-options`, `x-content-type-options`, `referrer-policy`, `permissions-policy` y `cross-origin-opener-policy`.
4. **Prueba completa del panel:** login, subir una foto (**la vista previa debe verse**), guardar, verla en el sitio, eliminar el proyecto de prueba.
5. Cloudflare → **Purge Everything** → **Development Mode → Off**.

**Rollback:** **Editar** `.htaccess` → **Ctrl+A** → pega el respaldo del paso 0, o `deploy/htaccess.production` → **Guardar** → **Purge Everything**. Tarda menos de un minuto.

**Para mantenerlo:** cualquier recurso nuevo de otro dominio (fuentes, mapas, videos, analítica) requiere ajustar la CSP antes de publicarlo. Si no, se ve bloqueado en producción.

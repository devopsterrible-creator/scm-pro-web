# RUNBOOK · Deploy del frontend de SCM PRO a cPanel (sin SSH)

**Para quién:** quien publica el sitio con acceso a cPanel (File Manager y phpMyAdmin) y a Cloudflare.
**Qué publica:** solo la capa de código del sitio estático (Next.js `output: "export"`).
**Qué NO toca:** la base de datos, `uploads/`, `api/`, `.well-known/`, `.user.ini`, ni `scm-private/config.php` (ver `deploy/PRESERVE.md`).
**Duración estimada:** 30–40 min, más la verificación.

> ### ⚠ TRES REGLAS QUE NO SE ROMPEN
> 1. **`cpanel-php/schema.sql` NUNCA SE EJECUTA CONTRA PRODUCCIÓN.** No tiene `DROP` ni `TRUNCATE`, pero su `INSERT IGNORE` vuelve a crear los 6 proyectos de ejemplo que se hayan borrado y aparecerían publicados en el sitio.
> 2. **EL `out.zip` DE LA RAÍZ DEL REPO NO SE SUBE NUNCA.** Está vencido (8-dic) y sus rutas empiezan con `out/`. El paquete **siempre se regenera** con `npm run deploy:package` justo antes de cada deploy, y se suben solo los zips de `deploy/dist/` con la fecha de hoy.
> 3. **Nada se elimina.** Todo se copia, se comprime o se mueve a `/home/scmpro/scm-releases/`. Si algo sale mal, se vuelve atrás desde ahí (paso 10).

**Datos del servidor**

| | |
|---|---|
| Usuario cPanel | `scmpro` |
| Dominio | `scm-pro.cl` (dominio principal, con proxy de Cloudflare) |
| Document root | `/home/scmpro/public_html` |
| Credenciales API | `/home/scmpro/scm-private/config.php` |
| Fotos subidas | `/home/scmpro/public_html/uploads/projects/`, que se sirven como `/uploads/projects/` |
| Montaje del build nuevo | `/home/scmpro/scm-deploy/AAAA-MM-DD/` |
| Archivo del build anterior | `/home/scmpro/scm-releases/AAAA-MM-DD/` |

En todo el documento, reemplaza **`AAAA-MM-DD`** por la fecha del deploy (por ejemplo `2026-12-10`). Si haces dos deploys el mismo día, usa `2026-12-10b`.

---

## Cómo funciona este deploy (léelo una vez)

La función **Extraer** del File Manager **agrega y sobrescribe archivos, pero no borra los que sobran**. Este deploy aprovecha eso:

1. **Recursos primero (`scm-assets-….zip`: `_next/` e `images/`).** Los archivos de `_next/` llevan un hash en el nombre, así que los nuevos se suman a los viejos sin chocar. El sitio en línea sigue igual: el HTML viejo apunta a los chunks viejos, que siguen ahí. Así las pestañas que la gente tenga abiertas no se rompen.
2. **Páginas después (`scm-pages-….zip`: `index.html`, `404.html`, los `.txt` de Next, `robots.txt`, `sitemap.xml`, imágenes OG y `_not-found/`).** Al extraerlas, cada archivo se reemplaza en el acto. El cambio de versión ocurre en ese momento, sin pasar por un estado a medias.
3. **`.htaccess` por separado y al final.** Es un cambio distinto (quita el bloque de WordPress y suma las reglas de caché, el 404 y los bloqueos de descarga), así que se aplica y se verifica aparte. Si algo falla, se sabe qué fue. **Hoy no se agregan cabeceras de seguridad ni CSP:** eso va después, con su propio procedimiento (`deploy/CSP.md`). Un cambio a la vez.

Antes de todo eso se respalda lo que hay en producción, incluido un **zip del código anterior que sirve para el rollback**.

---

## Paso 0 · En tu computador (antes de entrar a cPanel)

1. En la raíz del repo, corre:
   ```
   npm run deploy:package
   ```
   Hace un build limpio, genera los zips y aborta si el build trae algún intocable. **Córrelo el mismo día del deploy, después del último cambio de código.** Sube solo los dos zips con la fecha y hora de esa corrida. Si en `deploy/dist/` hay zips de otros días, no los uses: son de builds anteriores.
2. Revisa el reporte que imprime:
   - Deben salir **dos zips** con la misma fecha: `scm-assets-AAAAMMDD-HHMM.zip` y `scm-pages-AAAAMMDD-HHMM.zip`. Están en `deploy/dist/`, junto al manifiesto `scm-manifest-….txt`.
   - "Excluido por .deployignore" debe mostrar solo `.htaccess`.
   - "Intocables verificados" debe aparecer sin errores.
   - Anota el **Build id** y los comandos de **Huella del HTML nuevo** que imprime. Los vas a usar en los pasos 4 y 7.
3. Ten a mano y abiertos:
   - el archivo `deploy/htaccess.production`;
   - este runbook;
   - la cuenta de Cloudflare;
   - cPanel.
4. En cPanel → **Administrador de archivos** → botón **Configuración** (arriba a la derecha) → marca **Mostrar archivos ocultos (dotfiles)** → **Guardar**. Sin esto no ves `.htaccess`, `.user.ini` ni `.well-known`.

---

## Paso 1 · Cloudflare: preparar (antes de tocar el servidor)

En dash.cloudflare.com → sitio **scm-pro.cl**:

1. **Caching → Configuration → Development Mode → On.** Durante 3 horas Cloudflare no sirve nada desde su caché y verás exactamente lo que entrega el servidor.
2. **Caching → Configuration → Always Online → Off** (temporal; se reactiva en el paso 9).
   - **¿Por qué?** Always Online muestra una copia guardada del sitio **solo cuando el servidor no responde o devuelve ciertos errores 5xx** (por ejemplo, un error 500 por un `.htaccess` mal pegado). Durante el deploy, eso **escondería el error mostrando la versión vieja**, y creerías que todo está bien. Fuera de esos errores, Always Online no sirve contenido viejo.
3. **Speed → Optimization** (en algunos paneles, *Speed → Settings* → pestaña *Content Optimization*) → **Rocket Loader**. Si está **On**, ponlo en **Off** y déjalo así, también después del deploy.
   - **¿Por qué?** Rocket Loader reescribe las etiquetas `<script>` y cambia el orden en que se carga el JavaScript. En una aplicación React/Next como esta, eso rompe la hidratación: menús, tema claro/oscuro, carrusel y panel pueden quedar sin responder, o fallar solo a veces.
4. Anota la **hora de inicio**. La vas a usar para revisar el log de errores (paso 8).

---

## Paso 2 · Respaldo (producción todavía no cambia)

### 2.1 Crear las carpetas de trabajo (fuera de `public_html`)

1. File Manager → ícono **Inicio** (casa), para ir a `/home/scmpro`.
2. **+ Carpeta** → nombre `scm-deploy` → **Crear nueva carpeta**. Si ya existe, sigue.
3. **+ Carpeta** → `scm-releases` → crear.
4. Entra a `scm-deploy` → **+ Carpeta** → `AAAA-MM-DD`.
5. Vuelve a `/home/scmpro`, entra a `scm-releases` → **+ Carpeta** → `AAAA-MM-DD`.

Como ninguna de estas carpetas está dentro de `public_html`, no son accesibles por web.

### 2.2 Base de datos (phpMyAdmin)

1. cPanel → **phpMyAdmin** → en la columna izquierda, haz clic en la base del sitio (`scmpro_…`; es la de `db_name` en `config.php`).
2. Pestaña **Exportar** → Método: **Rápido** → Formato: **SQL** → **Exportar** (o **Continuar**). Se descarga un `.sql`.
3. Ábrelo con un editor de texto y confirma que tiene `CREATE TABLE` de `projects` y `login_attempts`, y líneas `INSERT INTO projects` con **tus proyectos reales**.
4. Guárdalo **fuera de la carpeta del repo**, por ejemplo en `Documentos/SCM-respaldos/AAAA-MM-DD/`. Contiene datos de producción.

### 2.3 Fotos subidas (`uploads/`)

1. Entra a `/home/scmpro/public_html` y selecciona **solo** la carpeta `uploads` (un clic, sin entrar).
2. **Comprimir** → elige **Archivo Zip** → en la ruta escribe:
   `/home/scmpro/scm-releases/AAAA-MM-DD/uploads-AAAA-MM-DD.zip`
   → **Comprimir archivo(s)**. Comprimir solo **lee** `uploads/`, no lo cambia.
3. Ve a `/home/scmpro/scm-releases/AAAA-MM-DD/` → selecciona `uploads-AAAA-MM-DD.zip` → **Descargar**.
4. En tu computador, abre el zip y confirma que están las imágenes de `uploads/projects/` (incluidas las de ayer) y su `.htaccess`. Guárdalo junto al `.sql`.

### 2.4 `.htaccess` y `.user.ini`

1. En `public_html`, selecciona `.htaccess` y `.user.ini` (Ctrl+clic) → **Copiar** → ruta `/home/scmpro/scm-releases/AAAA-MM-DD` → **Copiar archivo(s)**.
2. En `scm-releases/AAAA-MM-DD/`, selecciona cada uno → **Descargar**. Guárdalos con los respaldos.
3. **Confirma que el `.htaccess` del servidor sigue siendo el mismo con el que se generó `deploy/htaccess.production`.** En tu computador, en la raíz del repo:
   ```
   node deploy/make-htaccess.mjs <ruta al .htaccess que acabas de descargar> --check
   ```
   - **`✔ IGUAL`** en los tres: el servidor no cambió y `deploy/htaccess.production` es el correcto.
   - **`✖ DISTINTO`**: el servidor cambió (por ejemplo, alguien usó el Editor MultiPHP INI). Corre el mismo comando **sin** `--check` para regenerar los tres archivos con los bloques nuevos, textuales, y revisa la diferencia antes de usarlos.
   - Si el script **aborta**, el `.htaccess` del servidor tiene líneas fuera de los bloques conocidos. **No sigas con el paso 6** hasta revisarlas. Los pasos 3–5 sí se pueden hacer.
4. Guarda el `.htaccess` descargado a mano: **es el respaldo del rollback** (pasos 6 y 10).
5. Abre `.user.ini` y revísalo con el **anexo B**. En este deploy no se modifica.

### 2.5 Código del sitio actual (para el rollback)

1. En `public_html`, selecciona **exactamente** estos 14 elementos (Ctrl+clic):
   `_next`  `_not-found`  `images`  `404.html`  `__next.__PAGE__.txt`  `__next._tree.txt`  `_not-found.html`  `_not-found.txt`  `index.html`  `index.txt`  `opengraph-image`  `robots.txt`  `sitemap.xml`  `twitter-image`
   **No** selecciones `.well-known`, `api`, `uploads`, `.htaccess` ni `.user.ini`.
2. **Comprimir** → **Archivo Zip** → ruta:
   `/home/scmpro/scm-releases/AAAA-MM-DD/codigo-anterior.zip` → **Comprimir archivo(s)**.
3. Selecciónalo → **Descargar** (copia local).

### 2.6 Probar que el zip del código anterior sirve para volver atrás

1. En `scm-releases/AAAA-MM-DD/`, selecciona `codigo-anterior.zip` → **Extraer** → ruta
   `/home/scmpro/scm-releases/AAAA-MM-DD/codigo-anterior` → **Extraer archivo(s)**.
2. Entra a esa carpeta. **`index.html` y `_next/` deben estar directamente ahí**, no dentro de `public_html/…`.
   - Si aparecen dentro de una subcarpeta `public_html/`, el rollback del paso 10 debe extraer en `/home/scmpro/`, no en `/home/scmpro/public_html/`. Anótalo.
3. Esta carpeta queda como **archivo del build anterior**.

**✔ Punto de control.** En `scm-releases/AAAA-MM-DD/` hay: `uploads-….zip`, `.htaccess`, `.user.ini`, `codigo-anterior.zip` y `codigo-anterior/`. En tu computador están descargados el `.sql`, el zip de uploads, `.htaccess`, `.user.ini` y `codigo-anterior.zip`. **Sin esto, no sigas.**

---

## Paso 3 · Subir el paquete a la carpeta de montaje

1. Ve a `/home/scmpro/scm-deploy/AAAA-MM-DD/` → **Cargar** → arrastra **los dos zips de hoy** desde `deploy/dist/`. Espera la barra verde de cada uno.
2. Vuelve al File Manager (botón **Volver a /home/scmpro/scm-deploy/AAAA-MM-DD**) y **Volver a cargar**. Los pesos deben coincidir con los del reporte del paso 0. **Nunca subas `out.zip`.**
3. (Revisión, recomendada) Selecciona `scm-pages-….zip` → **Extraer** → ruta `/home/scmpro/scm-deploy/AAAA-MM-DD/revision` → entra y confirma que hay `index.html`, `404.html`, etc. directamente, y **no** hay `api`, `uploads`, `.htaccess` ni `.user.ini`.

---

## Paso 4 · Recursos nuevos (el sitio no cambia todavía)

1. En `scm-deploy/AAAA-MM-DD/`, selecciona `scm-assets-….zip` → **Extraer** → ruta:
   `/home/scmpro/public_html` → **Extraer archivo(s)**.
2. Verifica en `public_html/_next/static/`: ahora hay **dos** carpetas de build id, la vieja y la nueva (la del paso 0). En `chunks/` conviven los archivos viejos y los nuevos. Es lo esperado.
3. Abre https://scm-pro.cl en una ventana de incógnito. **Debe verse igual que antes.** Si algo se rompió, ve al paso 10.

---

## Paso 5 · Cambio de páginas (aquí se publica la versión nueva)

1. En `scm-deploy/AAAA-MM-DD/`, selecciona `scm-pages-….zip` → **Extraer** → ruta:
   `/home/scmpro/public_html` → **Extraer archivo(s)**.
2. En `public_html`, pulsa **Volver a cargar** y mira la columna **Última modificación** de `index.html`, `index.txt` y `404.html`: deben tener la fecha y hora del paquete de hoy.
   - **Si siguen con la fecha vieja** (tu versión de cPanel no sobrescribió), haz esto en vez de extraer:
     1. Renombra cada uno de los 13 archivos y la carpeta `_not-found` con **Cambiar nombre** → `nombre_old` (por ejemplo `index.html_old`).
     2. En `scm-deploy/AAAA-MM-DD/revision/`, selecciona todo → **Mover** → `/home/scmpro/public_html`.
     3. Mueve los `*_old` a `scm-releases/AAAA-MM-DD/`.
3. Incógnito → https://scm-pro.cl (Development Mode está activo, así que ves lo del servidor). Debe verse la **versión nueva**: hero sin zona vacía en escritorio y sin que asome Proyectos al cargar.

---

## Paso 6 · `.htaccess` de producción (cambio aparte)

**Qué cambia:**
- Se **elimina** el bloque `# BEGIN WordPress … # END WordPress`. Mandaba toda ruta inexistente a un `index.php` que no existe, e impedía que se viera el `404.html`.
- Se **conservan textualmente** los bloques `cPanel-generated php ini directives` y `cPanel-generated handler` (aunque venga vacío).
- Se **agrega** encima la configuración del sitio: `ErrorDocument 404 /404.html`, las URLs sin extensión, la caché del build (HTML y `.txt` en `no-cache`, `/_next/static/` inmutable) y el bloqueo de descarga de `error_log` y `.user.ini` por web.
- **No** se agregan cabeceras de seguridad ni CSP (ver `deploy/CSP.md`, para otro día).
- Se va también la línea de WordPress `E=HTTP_AUTHORIZATION`, que pasaba la cabecera `Authorization` a PHP. La API no la usa: autentica con cookie de sesión y la cabecera `X-CSRF-Token`.

**El archivo final, completo, es `deploy/htaccess.production`.** Se pega entero, sin armar nada en el servidor. Lo generó `deploy/make-htaccess.mjs` desde tu `.htaccess` y el paso 2.4 confirmó que sigue vigente. Los bloques de cPanel están copiados byte a byte: el script lo comprueba y aborta si no. Los comentarios del sitio van sin tildes a propósito: así el editor de cPanel no puede alterar ningún carácter.

1. En tu computador, abre `deploy/htaccess.production` con un editor de texto (VS Code o Bloc de notas) → **Ctrl+A** → **Ctrl+C**.
2. File Manager → `public_html` → selecciona `.htaccess` → **Editar** → si pregunta la codificación, deja **utf-8** → **Editar**.
3. En el editor de cPanel: **Ctrl+A** → **Ctrl+V** (reemplaza todo el contenido) → **Guardar cambios**.
4. Revisa en el editor que la primera línea sea `# ====…` y la última `# php -- END cPanel-generated handler, do not edit`, y que no aparezca `WordPress` salvo en el comentario del encabezado.

### Verificación inmediata (antes de seguir)
- https://scm-pro.cl carga → ✔. Si ves **Error 500**, vuelve a abrir **Editar**, pega el contenido del `.htaccess` respaldado (paso 2.4) y guarda. Con eso estás de vuelta en 30 segundos. Luego revisa qué se pegó mal.
- https://scm-pro.cl/api/projects.php responde JSON → ✔.
- https://scm-pro.cl/esta-ruta-no-existe muestra la página 404 del sitio → ✔.

---

## Paso 7 · Cloudflare: purgar y comprobar

1. **Caching → Configuration → Purge Cache → Purge Everything** → confirmar.
2. Comprueba qué llega por Cloudflare. En tu computador (Windows trae `curl`), ejecuta:
   ```
   curl -sI https://scm-pro.cl/
   curl -s https://scm-pro.cl/ | findstr <chunk de la huella del paso 0>
   ```
   - En la primera respuesta:
     - `cf-cache-status: DYNAMIC` es lo esperado: Cloudflare no cachea HTML en el plan free, así que el HTML llega siempre del servidor. Con Development Mode activo también puede salir `BYPASS`.
     - Si dice **`HIT`** para la portada, hay una regla "Cache Everything" (Rules → Page Rules / Cache Rules) cacheando HTML. Vuelve a purgar y revisa esa regla.
     - Debe estar `cache-control: no-cache`. **No** debe aparecer `content-security-policy`: hoy no se agrega (ver `deploy/CSP.md`).
   - Cada comando de la **huella** (paso 0) debe **imprimir una línea**. Eso confirma que llegó el HTML nuevo: Next 16 no escribe el build id dentro del HTML, pero sí los nombres de los chunks, que cambian cuando cambia el código.
3. Para un chunk (cópialo de DevTools → Network, filtro `_next/static`): `curl -sI https://scm-pro.cl/_next/static/chunks/<archivo>.js`
   - Debe tener `cache-control: public, max-age=31536000, immutable`.
   - `cf-cache-status` puede ser `MISS`, `BYPASS` o `DYNAMIC` mientras Development Mode está activo, y luego `HIT`.

---

## Paso 8 · Verificación post-deploy (checklist)

Usa una ventana de incógnito y, en el celular, datos móviles (sin wifi de la oficina).

- [ ] **Portada con los cambios nuevos.**
  - En escritorio: al cargar no asoma nada de Proyectos; al bajar, el paso del Hero a Proyectos es continuo, sin pantallas vacías, y se ve la inversión del isotipo.
  - Prueba el tema claro y el oscuro (selector del menú).
- [ ] **Móvil real (celular):** el texto del Hero se lee bien sobre el isotipo desenfocado, aparece al bajar y no queda tapado por la barra inferior de botones.
- [ ] **Proyectos desde la API:**
  - https://scm-pro.cl/api/projects.php devuelve JSON con **tus** proyectos.
  - El carrusel muestra esos mismos (DevTools → Network: `projects.php` con estado 200).
- [ ] **Fotos subidas:** las tarjetas muestran sus fotos, **incluidas las subidas ayer**. Abre una foto en una pestaña nueva: la URL es `/uploads/projects/<32 caracteres>.webp|jpg|png` y carga.
- [ ] **404:** https://scm-pro.cl/esta-ruta-no-existe muestra la página 404 del sitio. En DevTools → Network, el documento tiene estado **404** (no 200 ni 500).
- [ ] **Intocables intactos** (revísalo **antes** de la prueba del panel, porque esa prueba agrega un archivo a `uploads/projects/`): `.well-known/`, `api/`, `uploads/` y `.user.ini` tienen la misma fecha de modificación que antes del deploy.
- [ ] **Panel de administración y subida de imagen.** Ten a mano una foto cualquiera (JPG o PNG, menos de 8 MB).
  1. En la portada, **Ctrl + L** → inicia sesión.
  2. **Nuevo proyecto** → completa los campos mínimos (título con "PRUEBA DEPLOY", rubro, descripción de 20+ caracteres, un KPI) → deja **"Publicado" desactivado**.
  3. Agrega la foto. **Debe verse la vista previa** de la imagen en el formulario **antes de guardar**. Es una vista previa local (`blob:`): si se ve en blanco o rota, anótalo y no sigas.
  4. **Guardar**. Debe guardarse sin error, aparecer en la lista del panel con su foto y **no** aparecer en el carrusel público (está en borrador).
  5. **La foto quedó en el servidor:** File Manager → `public_html/uploads/projects/` → **Volver a cargar** → ordena por **Última modificación**. El archivo más nuevo es un nombre de 32 caracteres hex (`.webp` o `.jpg`) con la hora de recién.
  6. **La foto se ve en el sitio:** abre `https://scm-pro.cl/uploads/projects/<ese nombre>` en el navegador. Debe mostrarse la imagen.
     - Opcional: para verla en el carrusel, activa "Publicado" un momento, recarga la portada (Development Mode sigue activo), comprueba la tarjeta y vuelve a desactivarlo. Durante ese minuto la tarjeta de prueba es pública.
  7. **Elimina el proyecto de prueba** desde el panel. Eso borra también su foto del servidor (la API lo hace al eliminar). En `uploads/projects/` ese archivo ya no debe estar. No toques ningún otro proyecto.
- [ ] **SSL:** el candado del navegador indica certificado válido. `public_html/.well-known/` sigue con su fecha original (dic-2025).
- [ ] **Consola del navegador** (F12 → Console) sin errores rojos nuevos. Hoy no hay CSP, así que no deberían aparecer mensajes `Content Security Policy`.
- [ ] **Rocket Loader** sigue en **Off** (Cloudflare → Speed → Optimization).
- [ ] **Log de errores de cPanel:** cPanel → **Métricas → Errores**. No debe haber líneas nuevas desde la hora del paso 1. Revisa también en File Manager si existen `public_html/error_log` o `public_html/api/error_log` con líneas de hoy. Ahora el `.htaccess` bloquea descargarlos por web: `https://scm-pro.cl/api/error_log` debe dar **403** (o 404 si ese archivo no existe), nunca mostrar el contenido.

Si algo de esto falla y no se corrige en pocos minutos, ve al **paso 10 (rollback)**.

---

## Paso 9 · Cierre

1. Cloudflare → **Development Mode → Off** (o deja que expire solo a las 3 h) → **Purge Everything** una vez más.
2. Cloudflare → **Always Online → On**, si lo usabas.
3. En `/home/scmpro/scm-deploy/AAAA-MM-DD/`, selecciona los dos zips (y `revision/`, si la creaste) → **Mover** → `/home/scmpro/scm-releases/AAAA-MM-DD/paquete-nuevo`. Así `scm-deploy/` queda vacío para el próximo deploy y la release queda completa.
4. Anota en `scm-releases/AAAA-MM-DD/` (o en tu bitácora): fecha, build id, resultado del checklist.

---

## Paso 10 · Rollback (menos de 2 minutos)

**Cuándo:** la versión nueva tiene un problema visible que no se arregla en pocos minutos. La base de datos y las fotos **no se restauran**: este deploy no las toca.

1. **Páginas:** en `scm-releases/AAAA-MM-DD/`, selecciona `codigo-anterior.zip` → **Extraer** → ruta `/home/scmpro/public_html` (o `/home/scmpro` si en el paso 2.6 viste la subcarpeta `public_html/`) → **Extraer archivo(s)**. Sobrescribe `index.html` y el resto con la versión anterior. Los chunks viejos ya estaban en `_next/` y los nuevos que sobran no molestan.
2. **`.htaccess`** (solo si el paso 6 ya se hizo): **Editar** `public_html/.htaccess` → Ctrl+A → pega el contenido del `.htaccess` respaldado en el paso 2.4 → **Guardar cambios**.
3. **Cloudflare:** **Purge Everything**.
4. Comprueba en incógnito que volvió la versión anterior. Revisa también `/api/projects.php` y las fotos.

Si el problema es solo del `.htaccess` (500, cabeceras), basta con el punto 2 y el purgado.

**Cuándo borrar la release anterior:** recién cuando se cumplan **las dos** condiciones:
- pasaron **7 días** sin incidentes;
- ya hiciste **el siguiente deploy** con éxito.

Conserva siempre al menos las **dos últimas** carpetas de `scm-releases/`. Las copias descargadas en tu computador (`.sql`, uploads) guárdalas aparte. Borrar es una decisión manual tuya, no parte de este runbook.

---

## Paso 11 · Archivos obsoletos (Extraer no borra nada)

- **Raíz de `public_html`:** el build nuevo tiene **los mismos nombres** que el anterior (el script los lista en "Raíz del sitio"), así que **no queda ningún archivo suelto obsoleto**. En cada deploy compara esa lista con `public_html`. Todo lo que no esté en la lista **ni** en `PRESERVE.md` es candidato a mover a `scm-releases/`.
- **`_next/`:** el build id viejo (`_next/<id viejo>/`, `_next/static/<id viejo>/`) y los chunks viejos de `_next/static/chunks/` y `media/` **se dejan en este deploy**, a propósito, para no romper pestañas abiertas.
  - **En el próximo deploy** (con al menos 1 semana de distancia), muévelos a la release de ese día.
  - **Cómo reconocerlos:** en `chunks/`, ordena por **Última modificación**. Los que tengan fecha **anterior** al último deploy no están en el build vigente (los vigentes se reescriben con la fecha del paquete). Compara con el manifiesto si tienes dudas.
- **Nunca** limpies `.well-known/`, `api/`, `uploads/`, `.htaccess`, `.user.ini`.
- **En tu computador:** el `out.zip` viejo de la raíz del repo puede moverse fuera del repo o renombrarse a `out.zip.VIEJO-2026-12-08`. Git ya lo ignora.

---

## Anexo A · Tareas posteriores (cada una por separado, un cambio a la vez)

### A1. Permisos (después del deploy, en otra sesión)
Hoy las carpetas tienen **0777** y los archivos **0666**: cualquier proceso del servidor puede escribirlos. Lo correcto es **carpetas 0755, archivos 0644**. PHP corre con tu usuario (`scmpro`), así que con 0755 sigue pudiendo escribir en `uploads/projects/`.

- **Limitación del File Manager:** en las versiones de cPanel que conozco, **Permisos no tiene la opción de aplicar a subcarpetas**: cambia solo los elementos seleccionados. Si tu versión la muestra, úsala. Si no:
  1. Entra a cada carpeta → **Seleccionar todo** → **Permisos** → marca los valores → **Cambiar permisos**. Repítelo carpeta por carpeta (`_next`, `_next/static`, `chunks`, `media`, `images`, `_not-found`, …) y luego en los archivos sueltos.
  2. Alternativa: pide al **soporte del hosting** que lo apliquen con consola (`find … -type d -exec chmod 755`, `-type f … 644`) sobre `public_html`, excepto `uploads/` en una primera pasada.
- **Orden:**
  1. Primero la capa de código; verifica el sitio.
  2. Después `api/`; prueba el login.
  3. Al final `uploads/` y `uploads/projects/` (carpetas 0755, fotos 0644), e **inmediatamente** prueba **subir una imagen** desde el panel (proyecto en borrador, como en el checklist). Si falla con error de escritura, vuelve `uploads/projects/` a 0777 y consulta al hosting.

### A2. `.user.ini`
Revisión según el **anexo B**. Cualquier cambio va en otra sesión, esperando **5 minutos** antes de probar (PHP lo relee cada 5 min).

### A3. Cabeceras de seguridad y CSP
Procedimiento completo en **`deploy/CSP.md`**: primero `Content-Security-Policy-Report-Only` durante unos días, mirando la consola (con atención a Cloudflare Web Analytics y a las vistas previas `blob:`/`data:` del panel de subida), y recién después la CSP aplicada. Los archivos `deploy/htaccess.production-csp-report-only` y `deploy/htaccess.production-csp` están listos. Se regeneran con `make-htaccess.mjs` si el `.htaccess` del servidor cambia.

### A4. Mejora estructural (futuro)
El riesgo principal de antes era **extraer un zip sobre todo `public_html`**. Si ese zip hubiera traído una carpeta `uploads/`, habría pisado las fotos reales. Este runbook lo evita: solo se extraen zips verificados y sin intocables. A futuro:
- **Sacar las fotos de la zona del sitio:** guardarlas en `/home/scmpro/scm-uploads/` (fuera de `public_html`) y servirlas con un pequeño `uploads.php` en `api/` que valide el nombre `<32 hex>.ext`, o con un subdominio `media.scm-pro.cl` con raíz propia. Requiere cambiar `upload_dir` / `upload_url` y migrar las URLs guardadas en la BD. Es un proyecto aparte, con su propio respaldo.
- Automatizar el deploy (FTP con lista de exclusión) si el plan lo permite algún día.

---

## Anexo B · Cómo revisar `.user.ini`

1. File Manager → `public_html` → selecciona `.user.ini` → **Ver** (no Editar).
2. Busca:
   - **`; cPanel-generated php ini directives, do not edit`** con `upload_max_filesize`, `post_max_size`, `memory_limit`, `max_execution_time`, `session.save_path`. Es la configuración de PHP para FPM que genera el **Editor MultiPHP INI**. **Sirve: se conserva tal cual.** Es la que permite subir fotos y la que usa la sesión del panel.
   - **`auto_prepend_file = …wordfence-waf.php`** (o cualquier ruta con `wp-` / `wordfence`). Es **residuo de WordPress** (firewall de Wordfence). Fíjate si ese archivo existe en `public_html`: si no existe y la API funciona, PHP no lo está cargando o lo ignora. **No lo toques en este deploy.** Anótalo para limpiarlo en una sesión aparte (con respaldo, y probando la API 5 minutos después).
   - Cualquier otra línea: anótala y la revisamos.
3. Si todo es del tipo "cPanel-generated", el archivo **está vigente**, no es residuo.

---

## Anexo C · Por qué no se sube el `.htaccess` del build
El build copia `public/.htaccess` a `out/.htaccess`, pero ese archivo no tiene los bloques que cPanel mantiene en el servidor (php ini directives, handler). Si se subiera tal cual, se perderían esos ajustes: límites de subida de 512 MB, memoria y ruta de sesiones de PHP. Por eso `deploy/.deployignore` lo excluye y el paso 6 lo maneja a mano. El `.htaccess` de producción lo genera `deploy/make-htaccess.mjs` a partir del `.htaccess` real del servidor. `public/.htaccess` corresponde a la configuración final con CSP (`htaccess.production-csp`): si cambias uno, cambia también el otro y regenera.

---

## Anexo D · Rotar la contraseña de MySQL (ÚLTIMO, después del deploy y en otro momento)

Hazlo cuando el deploy ya esté verificado, no el mismo minuto. Por unos segundos la API no podrá conectarse.

1. cPanel → **Bases de datos MySQL** → sección **Usuarios actuales** → en el usuario de la API (`scmpro_…`, el `db_user` de `config.php`) → **Cambiar contraseña**.
2. Usa el **Generador de contraseñas** → copia la contraseña generada a tu gestor de contraseñas → **Cambiar contraseña**.
3. **Inmediatamente:** File Manager → `/home/scmpro/scm-private/config.php` → **Editar** → reemplaza solo el valor de `'db_pass' => '…'` → **Guardar cambios**. No cambies nada más.
4. Verifica:
   - https://scm-pro.cl/api/projects.php devuelve tus proyectos (si dice `db_unavailable`, la contraseña en `config.php` no coincide: corrígela);
   - el carrusel de la portada los muestra;
   - el panel (Ctrl + L) inicia sesión.
5. Si usas phpMyAdmin con ese mismo usuario en algún otro lugar, actualízalo también.

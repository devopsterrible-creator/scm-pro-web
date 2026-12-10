#!/usr/bin/env node
/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  deploy/make-htaccess.mjs  ·  genera el .htaccess de producción COMPLETO
 * ─────────────────────────────────────────────────────────────────────────────
 *  Uso:  node deploy/make-htaccess.mjs <ruta al .htaccess descargado del servidor>
 *        node deploy/make-htaccess.mjs <ruta> --check   (solo compara, no escribe)
 *
 *  Toma el .htaccess ACTUAL de /home/scmpro/public_html (descargado en el paso
 *  2.4 del RUNBOOK) y escribe tres archivos listos para pegar:
 *
 *    deploy/htaccess.production                  → HOY: sin cabeceras de seguridad
 *    deploy/htaccess.production-csp-report-only  → DESPUÉS, fase 1 (deploy/CSP.md)
 *    deploy/htaccess.production-csp              → DESPUÉS, fase 2 (deploy/CSP.md)
 *
 *  Cómo los arma:
 *   - ELIMINA el bloque "# BEGIN WordPress … # END WordPress".
 *   - COPIA TEXTUALES, byte a byte, los bloques "cPanel-generated php ini
 *     directives" y "cPanel-generated handler" (no se reescriben).
 *   - Pone ENCIMA la configuración del sitio (sección 1).
 *  Y verifica: bloques de cPanel idénticos al original, nada de WordPress,
 *  etiquetas <IfModule>/<If>/<FilesMatch> balanceadas, solo ASCII.
 *  Si el .htaccess del servidor trae algo fuera de esos tres bloques, ABORTA
 *  y lo muestra: hay que decidir qué hacer con eso antes de generar nada.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DEPLOY = path.dirname(fileURLToPath(import.meta.url));
const src = process.argv[2];
const fail = (m) => { console.error(`\n✖ ABORTADO: ${m}\n  No se escribió ningún archivo.\n`); process.exit(1); };
if (!src || !fs.existsSync(src)) fail("indica la ruta del .htaccess descargado del servidor.");

const raw = fs.readFileSync(src, "utf8").replace(/^﻿/, "");
const EOL = raw.includes("\r\n") ? "\r\n" : "\n";
const text = raw.replace(/\r\n/g, "\n");

/** Devuelve el bloque desde la línea que empieza con `begin` hasta la que empieza con `end` (incluidas). */
function block(begin, end) {
  const lines = text.split("\n");
  const i = lines.findIndex((l) => l.startsWith(begin));
  const j = lines.findIndex((l, k) => k > i && l.startsWith(end));
  if (i < 0 || j < 0) return null;
  return { start: i, end: j, text: lines.slice(i, j + 1).join("\n") };
}
const wp = block("# BEGIN WordPress", "# END WordPress");
const ini = block("# BEGIN cPanel-generated php ini directives", "# END cPanel-generated php ini directives");
const handler = block("# php -- BEGIN cPanel-generated handler", "# php -- END cPanel-generated handler");
if (!ini) fail('no se encontró el bloque "cPanel-generated php ini directives".');
if (!handler) fail('no se encontró el bloque "cPanel-generated handler".');

// Nada fuera de los tres bloques conocidos (salvo líneas en blanco).
const lines = text.split("\n");
const covered = new Set();
for (const b of [wp, ini, handler]) if (b) for (let k = b.start; k <= b.end; k++) covered.add(k);
const extra = lines.map((l, k) => ({ l, k })).filter(({ l, k }) => !covered.has(k) && l.trim() !== "");
if (extra.length) fail("el .htaccess del servidor tiene líneas fuera de los bloques conocidos:\n" +
  extra.map(({ l, k }) => `    línea ${k + 1}: ${l}`).join("\n"));

/* ─────────────────── Sección 1: sitio (solo ASCII a propósito) ─────────────
   Sin tildes en los comentarios: el editor de cPanel puede abrir el archivo con
   otra codificación y un byte raro no debe poder romper nada. */
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'";

const securityBlock = (mode) => `
    # Cabeceras de seguridad (todo el sitio salvo /api/ y /uploads/).
    <If "%{REQUEST_URI} !~ m#^/(api|uploads)/#">
${mode === "report-only"
    ? `        # FASE 1: la CSP solo INFORMA en la consola del navegador, no bloquea nada.
        # (upgrade-insecure-requests no aplica en modo Report-Only: va en la fase 2.)
        Header always set Content-Security-Policy-Report-Only "${CSP}"`
    : `        # FASE 2: la CSP se aplica (bloquea lo que no este permitido).
        Header always set Content-Security-Policy "${CSP}; upgrade-insecure-requests"`}
        Header always set X-Content-Type-Options "nosniff"
        Header always set Referrer-Policy "strict-origin-when-cross-origin"
        Header always set X-Frame-Options "SAMEORIGIN"
        Header always set Permissions-Policy "camera=(), microphone=(), geolocation=(), payment=()"
        Header always set Cross-Origin-Opener-Policy "same-origin"
    </If>
`;

const site = (variant) => `# =============================================================================
#  /home/scmpro/public_html/.htaccess  -  SCM PRO
#  Variante: ${variant.label}
# =============================================================================
#  Generado con deploy/make-htaccess.mjs a partir del .htaccess del servidor.
#  1. Sitio estatico (Next.js export): 404, cache, reescrituras.
#  2. Bloque "cPanel-generated php ini directives": copiado TEXTUAL del servidor.
#  3. Bloque "cPanel-generated handler": copiado TEXTUAL del servidor.
#  Eliminado: bloque "BEGIN WordPress ... END WordPress" (no hay WordPress; su
#  regla mandaba toda ruta inexistente a un index.php que no existe).
#  /api/ y /uploads/ tienen su propio .htaccess; las reescrituras los dejan pasar.
# =============================================================================

# --- 1. SITIO ESTATICO --------------------------------------------------------

Options -Indexes
DirectoryIndex index.html index.php
ErrorDocument 404 /404.html

# Archivos internos del servidor: nunca descargables por URL, en ninguna carpeta
# (el bloque de cPanel de abajo hace que PHP escriba "error_log" en cada carpeta).
<FilesMatch "^(error_log|\\.user\\.ini)$">
    Require all denied
</FilesMatch>

# Imagenes para redes sociales: Next.js las exporta sin extension.
<FilesMatch "^(opengraph|twitter)-image$">
    ForceType image/png
</FilesMatch>

<IfModule mod_headers.c>${variant.security ? securityBlock(variant.security) : ""}
    # Cache del build: /_next/static/ lleva hash en el nombre -> 1 ano, inmutable.
    <If "%{REQUEST_URI} =~ m#^/_next/static/#">
        Header set Cache-Control "public, max-age=31536000, immutable"
    </If>
    # HTML y datos de navegacion de Next (.txt): revalidar siempre.
    <FilesMatch "\\.(html|txt)$">
        Header set Cache-Control "no-cache"
    </FilesMatch>
</IfModule>

<IfModule mod_rewrite.c>
    RewriteEngine On

    # /api/ y /uploads/ pasan sin tocar.
    RewriteRule ^(api|uploads)(/|$) - [L]

    # URLs sin extension -> archivo .html exportado (p. ej. /servicios -> servicios.html).
    # Si no existe, Apache responde 404 y muestra /404.html (ErrorDocument).
    RewriteCond %{REQUEST_FILENAME} !-f
    RewriteCond %{REQUEST_FILENAME} !-d
    RewriteCond %{REQUEST_FILENAME}.html -f
    RewriteRule ^(.+?)/?$ $1.html [L]
</IfModule>

# --- 2 y 3. BLOQUES DE cPanel (TEXTUALES, NO EDITAR A MANO) -------------------

`;

const variants = [
  { file: "htaccess.production", label: "HOY - sin cabeceras de seguridad (las agrega deploy/CSP.md despues)", security: null },
  { file: "htaccess.production-csp-report-only", label: "CSP fase 1 - Report-Only (ver deploy/CSP.md)", security: "report-only" },
  { file: "htaccess.production-csp", label: "CSP fase 2 - CSP aplicada (ver deploy/CSP.md)", security: "enforce" },
];

/** Balance de etiquetas de bloque de Apache. */
function checkBalance(out) {
  const stack = [];
  for (const [n, l] of out.split("\n").entries()) {
    const t = l.trim();
    if (t.startsWith("#")) continue;
    const open = t.match(/^<(IfModule|If|FilesMatch|Files)\b/);
    const close = t.match(/^<\/(IfModule|If|FilesMatch|Files)>/);
    if (open) stack.push(open[1]);
    else if (close && stack.pop() !== close[1]) return `cierre inesperado </${close[1]}> en la línea ${n + 1}`;
  }
  return stack.length ? `quedan etiquetas sin cerrar: ${stack.join(", ")}` : null;
}

const results = [];
for (const v of variants) {
  const out = site(v) + ini.text + "\n\n" + handler.text + "\n";
  // Verificaciones antes de escribir.
  if (!out.includes(ini.text) || !out.includes(handler.text)) fail(`${v.file}: los bloques de cPanel no quedaron textuales.`);
  if (/^# (BEGIN|END) WordPress|RewriteRule \. \/index\.php|HTTP_AUTHORIZATION/m.test(out)) fail(`${v.file}: quedó parte del bloque de WordPress.`);
  if (/[^\x00-\x7F]/.test(site(v))) fail(`${v.file}: la sección del sitio tiene caracteres no ASCII.`);
  const bal = checkBalance(out);
  if (bal) fail(`${v.file}: ${bal}`);
  results.push({ ...v, out: out.replace(/\n/g, EOL) });
}
if (process.argv.includes("--check")) {
  // Solo compara con los archivos que ya están en deploy/; no escribe nada.
  let same = true;
  for (const r of results) {
    const cur = fs.existsSync(path.join(DEPLOY, r.file)) ? fs.readFileSync(path.join(DEPLOY, r.file), "utf8") : null;
    const ok = cur !== null && cur.replace(/\r\n/g, "\n") === r.out.replace(/\r\n/g, "\n");
    same &&= ok;
    console.log(`${ok ? "✔ IGUAL   " : "✖ DISTINTO"}  deploy/${r.file}`);
  }
  console.log(same
    ? "\nEl .htaccess del servidor es el mismo con que se generaron los archivos: úsalos tal cual."
    : "\nEl .htaccess del servidor CAMBIÓ: corre el comando sin --check para regenerarlos y revisa la diferencia.");
  process.exit(same ? 0 : 2);
}
for (const r of results) {
  fs.writeFileSync(path.join(DEPLOY, r.file), r.out);
  console.log(`✔ deploy/${r.file}  (${r.out.split(EOL).length} líneas)`);
}
console.log(`\nBloques de cPanel copiados byte a byte desde: ${src}`);
console.log(`Bloque de WordPress: ${wp ? "eliminado" : "no estaba"}. Fin de línea: ${EOL === "\r\n" ? "CRLF" : "LF"} (igual que el original).`);

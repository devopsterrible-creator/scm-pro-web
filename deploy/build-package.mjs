#!/usr/bin/env node
/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  deploy/build-package.mjs  ·  paquete de deploy para cPanel (SCM PRO)
 * ─────────────────────────────────────────────────────────────────────────────
 *  Uso (desde la raíz del repo):   npm run deploy:package
 *                          o bien: node deploy/build-package.mjs
 *
 *  1. Build limpio: borra out/ y .next/ (son compilados locales, se regeneran)
 *     y corre `next build` (output: "export" → out/). No toca nada más.
 *  2. Revisa que out/ no traiga NINGÚN intocable del servidor (PRESERVE.md):
 *     .well-known/, api/, uploads/, .user.ini. Si aparece → ABORTA.
 *     (.htaccess sí viene del build y se excluye: el del servidor se edita a mano.)
 *  3. Aplica deploy/.deployignore.
 *  4. Genera en deploy/dist/ DOS zips con rutas relativas a public_html
 *     (sin prefijo out/):
 *       scm-assets-<fecha>.zip → _next/ e images/  (se FUSIONA con lo existente:
 *                                 los chunks viejos quedan para pestañas abiertas)
 *       scm-pages-<fecha>.zip  → HTML, .txt de Next, robots, sitemap, imágenes OG,
 *                                 _not-found/  (el "cambio" visible del sitio)
 *     más un manifiesto .txt con el listado.
 *  5. Verifica de nuevo cada zip (lista de intocables + reglas) y aborta si falla.
 *  6. Imprime lo incluido y el peso, para revisarlo antes de subir.
 *
 *  Sin dependencias: Node 20+ (zip escrito aquí mismo con zlib).
 *  ⚠ El out.zip suelto en la raíz del repo es de un deploy viejo y tiene rutas
 *    con prefijo out/. NUNCA se sube: usa solo lo que genera este script.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "out");
const DIST = path.join(ROOT, "deploy", "dist");
const IGNORE_FILE = path.join(ROOT, "deploy", ".deployignore");

/** Intocables del servidor (deploy/PRESERVE.md). Su presencia aborta el deploy. */
const PRESERVE = [".well-known", "api", "uploads", ".htaccess", ".user.ini"];
/** De esos, los que el build genera a propósito y se excluyen (no abortan). */
const EXPECTED_FROM_BUILD = new Set([".htaccess"]);
/** Carpetas raíz que van al paquete de recursos (fusión, nunca reemplazo). */
const ASSET_DIRS = new Set(["_next", "images"]);

const fail = (msg) => {
  console.error(`\n✖ ABORTADO: ${msg}\n  No se generó ningún paquete.\n`);
  process.exit(1);
};
const kb = (n) => (n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(2)} MB`);

/* ───────────────────────────── 1. Build limpio ─────────────────────────── */
console.log("▶ Build limpio (se regeneran out/ y .next/)…");
for (const dir of [OUT, path.join(ROOT, ".next")]) fs.rmSync(dir, { recursive: true, force: true });
const build = spawnSync("npx", ["next", "build"], { cwd: ROOT, stdio: "inherit", shell: process.platform === "win32" });
if (build.status !== 0) fail("`next build` falló (ver arriba).");
if (!fs.existsSync(path.join(OUT, "index.html"))) fail("out/index.html no existe: ¿next.config.ts sigue con output: \"export\"?");

/* ───────────────────────────── 2. Recorrer out/ ────────────────────────── */
/** Lista recursiva de archivos y carpetas (rutas con "/"). */
function walk(dir, base = "") {
  const items = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isSymbolicLink()) fail(`enlace simbólico en el build: ${rel}`);
    if (e.isDirectory()) items.push({ rel, dir: true }, ...walk(path.join(dir, e.name), rel));
    else items.push({ rel, dir: false, size: fs.statSync(path.join(dir, e.name)).size });
  }
  return items;
}
const all = walk(OUT);

// Intocables: cualquier aparición (en cualquier nivel) que no sea la esperada aborta.
for (const it of all) {
  const parts = it.rel.split("/");
  for (const p of parts) {
    if (PRESERVE.includes(p) && !(EXPECTED_FROM_BUILD.has(p) && it.rel === p)) {
      fail(`el build contiene "${it.rel}", que coincide con un intocable del servidor (${p}). ` +
        `Al extraerlo pisaría producción. Revisa public/ y src/app/.`);
    }
  }
}

/* ───────────────────────────── 3. .deployignore ────────────────────────── */
const rules = fs.readFileSync(IGNORE_FILE, "utf8").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
const toRegex = (glob) => new RegExp("^" + glob.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*") + "$");
function ignored(rel) {
  const parts = rel.split("/");
  for (const r of rules) {
    if (r.startsWith("/")) { if (rel === r.slice(1) || rel.startsWith(r.slice(1).replace(/\/$/, "") + "/")) return r; continue; }
    const pat = toRegex(r.replace(/\/$/, ""));
    // Regla de carpeta o de nombre: coincide con cualquier segmento (y excluye su contenido).
    if (parts.some((p) => pat.test(p))) return r;
  }
  return null;
}
const excluded = [];
const files = all.filter((it) => {
  if (it.dir) return false;
  const r = ignored(it.rel);
  if (r) { excluded.push(`${it.rel}   (regla: ${r})`); return false; }
  return true;
});
if (!files.length) fail("no quedó ningún archivo para empaquetar.");

/* ───────────────────────────── 4. Zip (sin dependencias) ───────────────── */
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = zlib.crc32 ?? ((buf) => { let c = 0xffffffff; for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; });
function dosTime(d) {
  return { time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() };
}
/** Escribe un .zip estándar (deflate). Entradas: [{ rel, data|null(carpeta) }]. */
function writeZip(dest, entries) {
  const { time, date } = dosTime(new Date());
  const chunks = [], central = [];
  let offset = 0;
  for (const { rel, data } of entries) {
    const isDir = data === null;
    const name = Buffer.from(isDir ? `${rel}/` : rel, "utf8");
    const raw = isDir ? Buffer.alloc(0) : data;
    const comp = isDir ? raw : zlib.deflateRawSync(raw, { level: 9 });
    const method = isDir ? 0 : 8;
    const crc = isDir ? 0 : crc32(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8); local.writeUInt16LE(time, 10); local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(comp.length, 18); local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26); local.writeUInt16LE(0, 28);
    chunks.push(local, name, comp);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0); cen.writeUInt16LE(20, 4); cen.writeUInt16LE(20, 6); cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt16LE(method, 10); cen.writeUInt16LE(time, 12); cen.writeUInt16LE(date, 14);
    cen.writeUInt32LE(crc, 16); cen.writeUInt32LE(comp.length, 20); cen.writeUInt32LE(raw.length, 24);
    cen.writeUInt16LE(name.length, 28); cen.writeUInt32LE(isDir ? 0x10 : 0, 38); cen.writeUInt32LE(offset, 42);
    central.push(cen, name);
    offset += local.length + name.length + comp.length;
  }
  const cenBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cenBuf.length, 12); end.writeUInt32LE(offset, 16);
  fs.writeFileSync(dest, Buffer.concat([...chunks, cenBuf, end]));
}
/** Lee los nombres de un zip (directorio central) para la verificación final. */
function zipNames(file) {
  const buf = fs.readFileSync(file);
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  let p = buf.readUInt32LE(eocd + 16);
  const n = buf.readUInt16LE(eocd + 10), names = [];
  for (let i = 0; i < n; i++) {
    const len = buf.readUInt16LE(p + 28), extra = buf.readUInt16LE(p + 30), com = buf.readUInt16LE(p + 32);
    names.push(buf.toString("utf8", p + 46, p + 46 + len));
    p += 46 + len + extra + com;
  }
  return names;
}

const stamp = new Date().toISOString().slice(0, 16).replace(/[-:]/g, "").replace("T", "-");
fs.mkdirSync(DIST, { recursive: true });
const groups = { assets: [], pages: [] };
for (const f of files) groups[ASSET_DIRS.has(f.rel.split("/")[0]) ? "assets" : "pages"].push(f);

/** Incluye las carpetas intermedias como entradas propias (extracción más predecible). */
function withDirs(list) {
  const dirs = new Set();
  for (const f of list) { const parts = f.rel.split("/"); for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join("/")); }
  return [...[...dirs].sort().map((rel) => ({ rel, data: null })), ...list.map((f) => ({ rel: f.rel, data: fs.readFileSync(path.join(OUT, f.rel)) }))];
}
const outputs = [];
for (const [kind, list] of Object.entries(groups)) {
  if (!list.length) fail(`el paquete "${kind}" quedó vacío.`);
  const dest = path.join(DIST, `scm-${kind}-${stamp}.zip`);
  writeZip(dest, withDirs(list));
  outputs.push({ kind, dest, list });
}

/* ───────────────────────────── 5. Verificación final ───────────────────── */
const FORBIDDEN_EXT = /\.(php|sql|env|pem|key|zip|log|bak)$/i;
for (const { dest } of outputs) {
  for (const name of zipNames(dest)) {
    const clean = name.replace(/\/$/, "");
    if (clean.startsWith("out/") || clean.startsWith("/") || clean.includes("..")) { fs.rmSync(dest); fail(`ruta inválida en ${path.basename(dest)}: ${name}`); }
    if (clean.split("/").some((p) => PRESERVE.includes(p))) { fs.rmSync(dest); fail(`${path.basename(dest)} contiene un intocable: ${name}`); }
    if (FORBIDDEN_EXT.test(clean) || /(^|\/)\.env/.test(clean)) { fs.rmSync(dest); fail(`${path.basename(dest)} contiene un archivo prohibido: ${name}`); }
  }
}

/* ───────────────────────────── 6. Reporte ──────────────────────────────── */
const manifest = [];
const line = (s = "") => { console.log(s); manifest.push(s); };
line("════════════════════════════════════════════════════════════════════");
line(` PAQUETE DE DEPLOY SCM PRO · ${stamp}`);
line("════════════════════════════════════════════════════════════════════");
for (const { kind, dest, list } of outputs) {
  const raw = list.reduce((s, f) => s + f.size, 0);
  line(`\n■ ${path.basename(dest)}  →  ${kb(fs.statSync(dest).size)} comprimido (${kb(raw)} sin comprimir, ${list.length} archivos)`);
  line(kind === "assets"
    ? "  Se EXTRAE en /home/scmpro/public_html y se FUSIONA (paso 4 del RUNBOOK)."
    : "  Se EXTRAE en /home/scmpro/public_html y reemplaza estas páginas (paso 5 del RUNBOOK).");
  // Resumen por carpeta raíz + detalle de archivos sueltos.
  const byTop = new Map();
  for (const f of list) {
    const top = f.rel.includes("/") ? f.rel.split("/")[0] + "/" : f.rel;
    const cur = byTop.get(top) ?? { n: 0, size: 0 };
    byTop.set(top, { n: cur.n + 1, size: cur.size + f.size });
  }
  for (const [top, { n, size }] of [...byTop].sort()) line(`    ${top.padEnd(30)} ${top.endsWith("/") ? `${String(n).padStart(3)} archivos` : "           "}  ${kb(size).padStart(10)}`);
}
// Huella del HTML nuevo: el build id de Next 16 no va dentro del HTML, pero sí los
// nombres (con hash) de los chunks que la portada carga. Si el código cambió, cambian.
const buildId = fs.readdirSync(path.join(OUT, "_next", "static")).find((d) => !["chunks", "media"].includes(d)) ?? "(no encontrado)";
const html = fs.readFileSync(path.join(OUT, "index.html"), "utf8");
const refs = [...new Set(html.match(/\/_next\/static\/chunks\/[\w-]+\.(?:css|js)/g) ?? [])];
const fingerprint = [...refs.filter((r) => r.endsWith(".css")), ...refs.filter((r) => r.endsWith(".js")).slice(-2)].map((r) => r.split("/").pop());
line(`\n■ Build id: ${buildId}   (carpeta _next/static/${buildId}/ en el servidor tras el paso 4)`);
line("  Huella del HTML nuevo (chunks que carga la portada). En el paso 7 cada uno debe aparecer:");
for (const f of fingerprint) line(`    curl -s https://scm-pro.cl/ | findstr ${f}`);
line("\n■ Raíz del sitio que quedará en public_html (para comparar con el servidor):");
line("    " + [...new Set(files.map((f) => f.rel.split("/")[0] + (f.rel.includes("/") ? "/" : "")))].sort().join("  "));
line("\n■ Excluido por .deployignore:");
for (const e of excluded.length ? excluded : ["(nada)"]) line(`    ${e}`);
line("\n■ Intocables verificados (ausentes en ambos zips): " + PRESERVE.join("  "));
line("\nRevisa este listado ANTES de subir. Los zips están en deploy/dist/.");
line("Recuerda: el out.zip de la raíz del repo es VIEJO y no se usa nunca.");
const manifestPath = path.join(DIST, `scm-manifest-${stamp}.txt`);
const detail = outputs.flatMap(({ dest, list }) => [`\n## ${path.basename(dest)}`, ...list.map((f) => `${f.rel}\t${f.size}`)]);
fs.writeFileSync(manifestPath, manifest.join("\n") + "\n\n# Detalle de archivos (ruta\tbytes)" + detail.join("\n") + "\n");
console.log(`\nManifiesto completo: ${path.relative(ROOT, manifestPath)}\n`);

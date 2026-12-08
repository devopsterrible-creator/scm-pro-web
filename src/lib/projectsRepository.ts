/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  REPOSITORIO DE PROYECTOS  ·  API PHP (cPanel) con respaldo local
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * Única puerta de entrada a los datos de proyectos y a la sesión de admin.
 * Los componentes nunca llaman a `fetch` directamente.
 *
 * Endpoints (carpeta configurable en src/config/admin.ts → `apiBase`):
 *   GET    {api}/projects.php              → proyectos publicados (público)
 *   GET    {api}/projects.php?all=1        → todos, incluidos borradores (admin)
 *   POST   {api}/projects.php              → crear            (admin + CSRF)
 *   PUT    {api}/projects.php?id=…         → editar           (admin + CSRF)
 *   PUT    {api}/projects.php?action=reorder → reordenar      (admin + CSRF)
 *   DELETE {api}/projects.php?id=…         → eliminar         (admin + CSRF)
 *   POST   {api}/upload.php                → subir una foto   (admin + CSRF)
 *   GET/POST/DELETE {api}/auth.php         → sesión: consultar / ingresar / salir
 *
 * Modos:
 *   - "api":    hay PHP respondiendo JSON (producción en cPanel).
 *   - "local":  SOLO en `npm run dev` y sin PHP: los cambios se guardan en
 *               localStorage de este navegador (para probar el panel).
 *   - "static": sin API en producción: el sitio muestra src/data/projects.ts
 *               y el panel no permite guardar.
 *
 * Todo lo que llega de la red se valida y normaliza (`normalizeProject`) antes
 * de pintarse: textos saneados, rubro de la lista, máx. 5 imágenes con
 * `safeImageSrc`, 1–4 KPIs.
 */
import { adminConfig } from "@/config/admin";
import { projects as staticProjects, type Project, type ProjectMetric } from "@/data/projects";
import { getRubro, rubroIds } from "@/data/rubros";
import { safeImageSrc, sanitizeText } from "@/lib/security";
import { blobToDataUrl, prepareImage } from "@/lib/imageTools";

/** `next dev` (el bundle de producción elimina todo lo marcado con IS_DEV). */
const IS_DEV = process.env.NODE_ENV === "development";
const API = adminConfig.apiBase;
const LOCAL_KEY = "scm-admin-projects-v1";
const LOCAL_SESSION = "scm-admin-session";

export type DataSource = "api" | "local" | "static";

/** Lo que el panel envía al guardar (sin campos derivados del rubro). */
export type ProjectInput = {
  id?: string;
  title: string;
  rubroId: string;
  location: string;
  year: string;
  client: string;
  description: string;
  metrics: ProjectMetric[];
  images: string[];
  published: boolean;
};

export class ApiError extends Error {
  constructor(
    public code: "unavailable" | "unauthorized" | "locked" | "invalid" | "server",
    message: string = code,
  ) {
    super(message);
  }
}

/* ────────────────────────────── Validación ─────────────────────────────── */

export const LIMITS = {
  title: [3, 120],
  description: [20, 600],
  location: 80,
  year: 9,
  client: 80,
  kpiValue: 16,
  kpiLabel: 40,
  kpis: [1, 4],
} as const;

/**
 * Convierte cualquier objeto recibido (API o localStorage) en un `Project`
 * seguro, o `null` si no cumple lo mínimo. Acepta el formato de la API
 * (`rubro`, `kpis`) y el del sitio (`rubroId`, `metrics`).
 */
export function normalizeProject(raw: unknown, { allowData = false } = {}): Project | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const str = (v: unknown, max: number) => (typeof v === "string" ? sanitizeText(v, max) : "");

  const id = str(r.id, 40);
  if (!/^[a-z0-9][a-z0-9-]{1,39}$/i.test(id)) return null;
  const rubro = getRubro(str(r.rubroId ?? r.rubro, 32));
  if (!rubro) return null;
  const title = str(r.title, LIMITS.title[1]);
  const description = str(r.description, LIMITS.description[1]);
  if (!title || !description) return null;

  const rawKpis = Array.isArray(r.metrics) ? r.metrics : Array.isArray(r.kpis) ? r.kpis : [];
  const metrics = rawKpis
    .slice(0, LIMITS.kpis[1])
    .map((k) => ({
      value: str((k as ProjectMetric)?.value, LIMITS.kpiValue),
      label: str((k as ProjectMetric)?.label, LIMITS.kpiLabel),
    }))
    .filter((k) => k.value && k.label);

  const images = (Array.isArray(r.images) ? r.images : [])
    .map((src) => safeImageSrc(src, { allowData }))
    .filter((src): src is string => !!src)
    .slice(0, adminConfig.images.max);

  return {
    id,
    rubroId: rubro.id,
    title,
    category: rubro.label,
    serviceId: rubro.serviceId,
    mood: rubro.mood,
    location: str(r.location, LIMITS.location),
    year: str(r.year, LIMITS.year),
    client: str(r.client, LIMITS.client),
    description,
    metrics: metrics.length ? metrics : rubro.kpis,
    images,
    published: r.published !== false && r.published !== 0 && r.published !== "0",
  };
}

/** Errores de validación del formulario (claves de `adminText.form.errors`). */
export function validateInput(p: ProjectInput): ("title" | "rubro" | "description" | "kpis" | "images")[] {
  const errs: ("title" | "rubro" | "description" | "kpis" | "images")[] = [];
  const t = sanitizeText(p.title, 200).length;
  if (t < LIMITS.title[0] || t > LIMITS.title[1]) errs.push("title");
  if (!(rubroIds as string[]).includes(p.rubroId)) errs.push("rubro");
  const d = sanitizeText(p.description, 2000).length;
  if (d < LIMITS.description[0] || d > LIMITS.description[1]) errs.push("description");
  const kOk =
    p.metrics.length >= LIMITS.kpis[0] &&
    p.metrics.length <= LIMITS.kpis[1] &&
    p.metrics.every((k) => sanitizeText(k.value, 40) && sanitizeText(k.label, 80));
  if (!kOk) errs.push("kpis");
  if (p.images.length < 1 || p.images.length > adminConfig.images.max) errs.push("images");
  return errs;
}

/** Cuerpo limpio que se envía a la API. */
function toPayload(p: ProjectInput) {
  return {
    title: sanitizeText(p.title, LIMITS.title[1]),
    rubro: p.rubroId,
    location: sanitizeText(p.location, LIMITS.location),
    year: sanitizeText(p.year, LIMITS.year),
    client: sanitizeText(p.client, LIMITS.client),
    description: sanitizeText(p.description, LIMITS.description[1]),
    kpis: p.metrics.map((k) => ({
      value: sanitizeText(k.value, LIMITS.kpiValue),
      label: sanitizeText(k.label, LIMITS.kpiLabel),
    })),
    images: p.images.slice(0, adminConfig.images.max),
    published: p.published,
  };
}

/* ──────────────────────────────── Red ──────────────────────────────────── */

/** Token CSRF de la sesión actual (lo entrega auth.php; va en cada cambio). */
let csrf = "";
/** Modo detectado en la última consulta de sesión. */
let mode: DataSource | null = null;

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}/${path}`, {
      ...init,
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        Accept: "application/json",
        ...(csrf && init.method && init.method !== "GET" ? { "X-CSRF-Token": csrf } : {}),
        ...(init.body && !(init.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
        ...init.headers,
      },
    });
  } catch {
    throw new ApiError("unavailable");
  }
  // Sin PHP (p. ej. `npm run dev`) el servidor responde HTML 404: "no disponible".
  if (!(res.headers.get("content-type") ?? "").includes("application/json")) throw new ApiError("unavailable");
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (res.status === 401 || res.status === 403) throw new ApiError("unauthorized");
  if (res.status === 429) throw new ApiError("locked");
  if (res.status === 422 || res.status === 400) throw new ApiError("invalid", data?.error);
  if (!res.ok || !data) throw new ApiError("server", data?.error);
  return data;
}

/* ─────────────────────── Respaldo local (solo `next dev`) ───────────────── */

function readLocal(): Project[] | null {
  if (!IS_DEV) return null;
  try {
    const raw = JSON.parse(localStorage.getItem(LOCAL_KEY) ?? "null");
    if (!Array.isArray(raw)) return null;
    return raw.map((p) => normalizeProject(p, { allowData: true })).filter((p): p is Project => !!p);
  } catch {
    return null;
  }
}

function writeLocal(list: Project[]) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(list));
  } catch {
    throw new ApiError("server", "storage");
  }
}

function localList(): Project[] {
  return readLocal() ?? staticProjects.map((p) => normalizeProject(p)!).filter(Boolean);
}

/* ───────────────────────────── Lectura pública ─────────────────────────── */

/**
 * Proyectos para el carrusel. `all` (solo admin) incluye borradores.
 * Nunca lanza: si todo falla, devuelve los proyectos estáticos.
 */
export async function listProjects({ all = false } = {}): Promise<{ source: DataSource; projects: Project[] }> {
  try {
    const data = await api<{ projects: unknown[] }>(`projects.php${all ? "?all=1" : ""}`);
    const list = (data.projects ?? []).map((p) => normalizeProject(p)).filter((p): p is Project => !!p);
    return { source: "api", projects: list };
  } catch {
    if (IS_DEV) {
      const local = localList();
      return { source: "local", projects: all ? local : local.filter((p) => p.published !== false) };
    }
    return { source: "static", projects: staticProjects };
  }
}

/* ──────────────────────────────── Sesión ───────────────────────────────── */

/** ¿Hay sesión de admin activa? Detecta además el modo (api / local / static). */
export async function getSession(): Promise<{ authenticated: boolean; source: DataSource }> {
  try {
    const s = await api<{ authenticated: boolean; csrf?: string }>("auth.php");
    csrf = s.csrf ?? "";
    mode = "api";
    return { authenticated: !!s.authenticated, source: "api" };
  } catch {
    mode = IS_DEV ? "local" : "static";
    const authenticated = IS_DEV && sessionStorage.getItem(LOCAL_SESSION) === "1";
    return { authenticated, source: mode };
  }
}

export async function login(username: string, password: string): Promise<DataSource> {
  const user = sanitizeText(username, 60);
  if (!user || !password || password.length > 200) throw new ApiError("unauthorized");
  if (mode === null) await getSession();
  if (mode === "api") {
    const r = await api<{ csrf: string }>("auth.php", { method: "POST", body: JSON.stringify({ username: user, password }) });
    csrf = r.csrf;
    return "api";
  }
  if (IS_DEV) {
    // Credenciales SOLO para `npm run dev` sin PHP. Cámbialas en .env.local:
    //   NEXT_PUBLIC_DEV_ADMIN_USER / NEXT_PUBLIC_DEV_ADMIN_PASSWORD
    // Este bloque no existe en el build de producción.
    const devUser = process.env.NEXT_PUBLIC_DEV_ADMIN_USER || "admin";
    const devPass = process.env.NEXT_PUBLIC_DEV_ADMIN_PASSWORD || "scm-local";
    if (user !== devUser || password !== devPass) throw new ApiError("unauthorized");
    sessionStorage.setItem(LOCAL_SESSION, "1");
    return "local";
  }
  throw new ApiError("unavailable");
}

export async function logout(): Promise<void> {
  if (mode === "api") await api("auth.php", { method: "DELETE" }).catch(() => undefined);
  csrf = "";
  if (IS_DEV) sessionStorage.removeItem(LOCAL_SESSION);
}

/* ───────────────────────────── Escritura (admin) ───────────────────────── */

function requireWritable() {
  if (mode === "static" || mode === null) throw new ApiError("unavailable");
}

/** Crea o actualiza un proyecto. Devuelve el proyecto tal como quedó guardado. */
export async function saveProject(input: ProjectInput): Promise<Project> {
  requireWritable();
  if (mode === "api") {
    const body = JSON.stringify(toPayload(input));
    const r = input.id
      ? await api<{ project: unknown }>(`projects.php?id=${encodeURIComponent(input.id)}`, { method: "PUT", body })
      : await api<{ project: unknown }>("projects.php", { method: "POST", body });
    const saved = normalizeProject(r.project);
    if (!saved) throw new ApiError("server");
    return saved;
  }
  // Modo local (desarrollo)
  const list = localList();
  const id = input.id ?? `p-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const saved = normalizeProject({ ...toPayload(input), id }, { allowData: true });
  if (!saved) throw new ApiError("invalid");
  const i = list.findIndex((p) => p.id === id);
  if (i >= 0) list[i] = saved;
  else list.push(saved);
  writeLocal(list);
  return saved;
}

export async function deleteProject(id: string): Promise<void> {
  requireWritable();
  if (mode === "api") {
    await api(`projects.php?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    return;
  }
  writeLocal(localList().filter((p) => p.id !== id));
}

/** Guarda el nuevo orden (lista completa de ids, de primero a último). */
export async function reorderProjects(ids: string[]): Promise<void> {
  requireWritable();
  if (mode === "api") {
    await api("projects.php?action=reorder", { method: "PUT", body: JSON.stringify({ ids }) });
    return;
  }
  const byId = new Map(localList().map((p) => [p.id, p]));
  writeLocal(ids.map((id) => byId.get(id)).filter((p): p is Project => !!p));
}

/**
 * Prepara (reduce/recodifica) y sube una foto. Devuelve su URL pública.
 * En modo local la guarda como data URL (más pequeña) en el navegador.
 */
export async function uploadImage(file: File): Promise<string> {
  requireWritable();
  if (mode === "api") {
    const blob = await prepareImage(file);
    const ext = blob.type === "image/webp" ? "webp" : blob.type === "image/png" ? "png" : "jpg";
    const form = new FormData();
    form.append("file", blob, `foto.${ext}`);
    const r = await api<{ url: string }>("upload.php", { method: "POST", body: form });
    const url = safeImageSrc(r.url);
    if (!url) throw new ApiError("server");
    return url;
  }
  const blob = await prepareImage(file, 1280, 0.8);
  return blobToDataUrl(blob);
}

export function currentSource(): DataSource | null {
  return mode;
}

/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  UTILIDADES DE SEGURIDAD DE ENLACES Y TEXTOS
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * Toda URL que el sitio pinte en un `href` o abra con `window.open` debe pasar
 * por aquí. Así se evitan tres problemas clásicos:
 *
 *  1. Protocolos peligrosos: `javascript:`, `data:`, `vbscript:`, `file:`…
 *     (ejecutan código o muestran contenido falso al hacer clic).
 *  2. Redirecciones abiertas / phishing: enlaces que mandan al visitante a un
 *     dominio de terceros que no controlamos. Solo se permiten los dominios de
 *     la lista blanca `ALLOWED_EXTERNAL_HOSTS`.
 *  3. "Tabnabbing": una pestaña externa que manipula la nuestra vía
 *     `window.opener`. Por eso todo enlace externo lleva `rel="noopener noreferrer"`.
 *
 * ¿Necesitas enlazar a otro sitio (p. ej. Instagram)? Agrega su dominio exacto
 * a `ALLOWED_EXTERNAL_HOSTS`. Nunca agregues comodines.
 */
import { site } from "@/data/site";
import { dagnContact } from "@/data/credits";
import { seo } from "@/data/content";

/** Dominios externos permitidos (coincidencia exacta del hostname). */
export const ALLOWED_EXTERNAL_HOSTS: readonly string[] = ["wa.me"];

/** `rel` obligatorio para cualquier enlace que abra otra pestaña. */
export const EXTERNAL_REL = "noopener noreferrer";

/** Ancla interna válida: `#seccion` (letras, números, guiones). */
const INTERNAL_ANCHOR = /^#[A-Za-z][\w-]*$/;
/** Ruta interna válida: `/algo`, pero nunca `//dominio` (sería externa) ni con `\`. */
const INTERNAL_PATH = /^\/(?!\/)[^\s\\]*$/;
/** Caracteres de control (salvo salto de línea y tabulación) y marcas de dirección bidi. */
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F‪-‮⁦-⁩]/g;

/**
 * Limpia un texto escrito por el visitante antes de usarlo en un mensaje:
 * normaliza, quita caracteres de control/bidi (usados para disfrazar enlaces) y
 * recorta el largo. React ya escapa el HTML al mostrarlo: nunca uses
 * `dangerouslySetInnerHTML` con texto del usuario.
 */
export function sanitizeText(input: string, maxLength = 500): string {
  return input.normalize("NFC").replace(CONTROL_CHARS, "").trim().slice(0, maxLength);
}

/** URL externa segura: solo `https:` hacia un dominio de la lista blanca y sin credenciales. */
export function safeExternalUrl(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.username || url.password) return null; // https://usuario@dominio-falso…
  if (!ALLOWED_EXTERNAL_HOSTS.includes(url.hostname.toLowerCase())) return null;
  return url.toString();
}

/**
 * Destinatarios de correo permitidos: el oficial de SCM PRO y, si está
 * configurado, el de Dagn Group SpA (src/data/credits.ts). Cualquier otro
 * `mailto:` se bloquea (evita suplantar el destinatario).
 */
export const ALLOWED_MAILTO_RECIPIENTS: readonly string[] = [site.email, dagnContact.email]
  .filter(Boolean)
  .map((e) => e.toLowerCase());

/** `mailto:` solo hacia un destinatario de la lista permitida. */
function safeMailto(raw: string): string | null {
  const match = /^mailto:([^?]+)(\?.*)?$/i.exec(raw);
  if (!match) return null;
  let recipient: string;
  try {
    recipient = decodeURIComponent(match[1]).toLowerCase();
  } catch {
    return null;
  }
  return ALLOWED_MAILTO_RECIPIENTS.includes(recipient) ? raw : null;
}

/** Formato de correo razonable (sin espacios, una @, dominio con punto), máx. 120. */
export function isValidEmail(value: string): boolean {
  return value.length <= 120 && /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/.test(value);
}

/** Teléfono con caracteres permitidos (dígitos, espacios, + - ( )) y 8–15 dígitos. */
export function isValidPhone(value: string): boolean {
  const digits = value.replace(/\D/g, "").length;
  return /^[\d\s()+-]*$/.test(value) && digits >= 8 && digits <= 15;
}

/**
 * Fuente de imagen segura para fotos de proyectos (las que vienen de la API o
 * del panel). Solo se aceptan:
 *  - rutas internas del sitio terminadas en .jpg/.jpeg/.png/.webp
 *    (p. ej. /uploads/projects/abc123.webp, /images/obra.jpg);
 *  - URLs https del propio dominio (`seo.url`), con esa misma extensión;
 *  - `data:image/...;base64` SOLO si `allowData` (modo local de desarrollo).
 * Todo lo demás (otros dominios, javascript:, SVG con scripts…) se descarta.
 */
const IMAGE_PATH = /^\/(?!\/)[\w\-./%]+\.(?:jpe?g|png|webp)(?:\?[\w=&.-]*)?$/i;
const DATA_IMAGE = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;

export function safeImageSrc(raw: unknown, { allowData = false } = {}): string | null {
  if (typeof raw !== "string" || raw.length > 4_000_000) return null;
  const src = raw.trim();
  if (allowData && DATA_IMAGE.test(src)) return src;
  if (src.includes("..")) return null; // sin "subir de carpeta" (path traversal)
  if (IMAGE_PATH.test(src)) return src;
  try {
    const url = new URL(src);
    if (url.protocol === "https:" && url.origin === new URL(seo.url).origin && IMAGE_PATH.test(url.pathname)) {
      return url.toString();
    }
  } catch {
    /* no es una URL absoluta */
  }
  return null;
}

/** `tel:` solo con dígitos y un `+` inicial opcional. */
function safeTel(raw: string): string | null {
  return /^tel:\+?\d{8,15}$/.test(raw) ? raw : null;
}

/**
 * Valida cualquier `href` del sitio. Devuelve el enlace si es seguro o `null`
 * si debe bloquearse (protocolo peligroso, dominio no autorizado, etc.).
 */
export function safeHref(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const href = raw.trim();
  if (INTERNAL_ANCHOR.test(href) || INTERNAL_PATH.test(href)) return href;
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(href)?.[1]?.toLowerCase();
  switch (scheme) {
    case "https":
      return safeExternalUrl(href);
    case "mailto":
      return safeMailto(href);
    case "tel":
      return safeTel(href);
    default:
      return null; // javascript:, data:, http:, vbscript:, file:, rutas relativas raras…
  }
}

/** ¿El enlace sale del sitio (y por lo tanto debe abrirse con `rel` seguro)? */
export function isExternalHref(href: string): boolean {
  return /^https:\/\//i.test(href);
}

/**
 * Atributos de un enlace seguro: `href` validado y, si es externo, pestaña
 * nueva con `rel="noopener noreferrer"` (no se puede desactivar desde fuera).
 */
export function linkProps(raw: string): { href: string; target?: "_blank"; rel?: string } | null {
  const href = safeHref(raw);
  if (!href) {
    if (process.env.NODE_ENV !== "production") console.warn(`[security] Enlace bloqueado: ${raw}`);
    return null;
  }
  return isExternalHref(href) ? { href, target: "_blank", rel: EXTERNAL_REL } : { href };
}

/** Abre el cliente de correo con un `mailto:` validado (destinatario permitido). */
export function openMailto(raw: string): boolean {
  const href = safeMailto(raw);
  if (!href) {
    if (process.env.NODE_ENV !== "production") console.warn(`[security] Correo bloqueado: ${raw}`);
    return false;
  }
  window.location.href = href;
  return true;
}

/** Abre una URL externa validada en otra pestaña, sin acceso a `window.opener`. */
export function openExternal(raw: string): boolean {
  const url = safeExternalUrl(raw);
  if (!url) {
    if (process.env.NODE_ENV !== "production") console.warn(`[security] Apertura bloqueada: ${raw}`);
    return false;
  }
  window.open(url, "_blank", "noopener,noreferrer");
  return true;
}

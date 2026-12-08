/**
 * Constructores de enlaces de contacto (WhatsApp, correo, teléfono).
 *
 * Los destinos salen SIEMPRE de `src/data/site.ts` (números y correo oficiales):
 * el visitante solo puede cambiar el texto del mensaje, nunca a quién se envía.
 * Cada enlace pasa por `src/lib/security.ts` antes de llegar al HTML.
 */
import { site } from "@/data/site";
import { safeExternalUrl, sanitizeText } from "@/lib/security";

/** Largo máximo del texto precargado en WhatsApp / correo. */
const MAX_MESSAGE = 1500;

export function digitsOnly(value: string) {
  return value.replace(/\D/g, "");
}

/** `tel:+56…` a partir de un número con formato libre. */
export function telLink(phone: string) {
  return `tel:+${digitsOnly(phone)}`;
}

/**
 * Enlace `https://wa.me/<número>?text=<mensaje>`.
 * El número debe tener entre 8 y 15 dígitos (formato internacional E.164).
 */
export function whatsappLink(phone: string, text?: string): string {
  const digits = digitsOnly(phone);
  if (digits.length < 8 || digits.length > 15) throw new Error(`Número de WhatsApp inválido: ${phone}`);
  const message = text ? sanitizeText(text, MAX_MESSAGE) : "";
  const url = `https://wa.me/${digits}${message ? `?text=${encodeURIComponent(message)}` : ""}`;
  // Doble control: si alguien cambiara el dominio por error, el enlace se bloquea.
  const safe = safeExternalUrl(url);
  if (!safe) throw new Error("Enlace de WhatsApp no permitido");
  return safe;
}

/** `mailto:` siempre hacia el correo oficial; asunto y cuerpo van codificados. */
export function mailtoLink(subject: string, body = "") {
  return mailtoTo(site.email, subject, body);
}

/**
 * `mailto:` hacia un destinatario concreto. Úsalo solo con correos de
 * `src/data/` (nunca con uno escrito por el visitante): security.ts bloquea
 * cualquier destinatario fuera de la lista permitida al abrirlo.
 */
export function mailtoTo(recipient: string, subject: string, body = "") {
  const s = encodeURIComponent(sanitizeText(subject, 200));
  const b = body ? `&body=${encodeURIComponent(sanitizeText(body, MAX_MESSAGE))}` : "";
  return `mailto:${encodeURIComponent(recipient)}?subject=${s}${b}`.replace("%40", "@");
}

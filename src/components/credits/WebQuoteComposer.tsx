"use client";

/**
 * Cotizador de desarrollo web de Dagn Group SpA, con estética de "chat de IA"
 * (inspirado en AIComposer):
 *
 * Dos estados de la tarjeta:
 *
 *   PLEGADA (compacta): solo el campo de texto y, a la derecha, el control de
 *   datos de contacto (≡) y el botón circular de envío (↑).
 *   ┌─ borde luminoso animado (rojo → magenta) ──────────────────────────────┐
 *   │  Campo principal que crece + placeholders que rotan          (≡) ( ↑ ) │
 *   └────────────────────────────────────────────────────────────────────────┘
 *
 *   DESPLEGADA: arriba, 3 campos de igual ancho que ocupan todo el ancho útil;
 *   abajo, el mismo campo de texto y el botón de envío en su lugar de siempre.
 *   ┌────────────────────────────────────────────────────────────────────────┐
 *   │  [ ☎ Teléfono      ] [ ✉ Correo        ] [ ▣ Rubro         ▾ ]         │
 *   │  Campo principal que crece + placeholders que rotan          (≡) ( ↑ ) │
 *   └────────────────────────────────────────────────────────────────────────┘
 *
 * Se despliega al enfocar el campo de texto o con el botón (≡); se pliega con
 * ese mismo botón. Si al enviar falta un dato de contacto, se despliega sola
 * para mostrar el error junto al campo.
 *
 * Al enviar: valida y sanea cada campo (src/lib/security.ts), arma un resumen y
 * abre WhatsApp (o el correo, `mailto:` a `dagnContact.email`) HACIA DAGN GROUP.
 * Tras enviar se muestra una confirmación con alternativas por si el navegador
 * no abre el cliente de correo: abrirlo de nuevo, copiar el correo o copiar el
 * mensaje completo.
 *
 * Botón de envío: empieza circular (solo ↑) y se despliega hacia la izquierda
 * revelando "Enviar" al pasar el cursor, al enfocarlo o cuando el mensaje ya
 * tiene el largo mínimo. El ancho se anima con framer-motion; el campo de texto
 * (flex-1, min-w-0) cede el espacio, así la fila nunca se desborda. El destino sale de
 * src/data/credits.ts (`dagnContact`); el visitante solo escribe el contenido.
 * No se envía nada a ningún servidor.
 *
 * Textos, placeholders y rubros: src/data/credits.ts (`credits.composer`).
 */
import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUp, Briefcase, Check, ChevronDown, Copy, Mail, Phone, SlidersHorizontal, type LucideIcon } from "lucide-react";
import { credits, dagnContact } from "@/data/credits";
import { mailtoTo, whatsappLink } from "@/lib/links";
import { SafeLink } from "@/components/ui/SafeLink";
import { isValidEmail, isValidPhone, openExternal, openMailto, sanitizeText } from "@/lib/security";

const c = credits.composer;
const ease = [0.22, 1, 0.36, 1] as const;

/** Largo máximo de cada campo (también como `maxLength` en el HTML). */
const MAX = { message: 600, phone: 20, email: 120 } as const;

type Fields = { message: string; phone: string; email: string; industry: string };
type Errors = Partial<Record<keyof Fields | "form", string>>;
const empty: Fields = { message: "", phone: "", email: "", industry: "" };

/** Valida los campos; devuelve los errores (vacío = todo correcto). */
function validate(f: Fields): Errors {
  const e: Errors = {};
  if (sanitizeText(f.message, MAX.message).length < 10) e.message = c.errors.message;
  const phone = f.phone.trim();
  const email = f.email.trim();
  if (phone && !isValidPhone(phone)) e.phone = c.errors.phone;
  if (email && !isValidEmail(email)) e.email = c.errors.email;
  if (!phone && !email) e.form = c.errors.contact;
  return e;
}

/** Resumen estructurado que recibe Dagn Group (cada campo saneado). */
function compose(f: Fields): string {
  // El rubro solo puede ser una opción de la lista (evita valores manipulados).
  const industry = (c.industry.options as readonly string[]).includes(f.industry) ? f.industry : "";
  return [
    c.messageTitle,
    "",
    sanitizeText(f.message, MAX.message),
    "",
    f.phone ? `Teléfono / WhatsApp: ${sanitizeText(f.phone, MAX.phone)}` : null,
    f.email ? `Correo: ${sanitizeText(f.email, MAX.email)}` : null,
    industry ? `Rubro: ${industry}` : null,
  ]
    .filter((l) => l !== null)
    .join("\n");
}

/** Envía por WhatsApp si está configurado; si no, por correo. */
function send(text: string): "whatsapp" | "email" | null {
  if (dagnContact.whatsapp) {
    try {
      if (openExternal(whatsappLink(dagnContact.whatsapp, text))) return "whatsapp";
    } catch {
      /* número mal configurado: se intenta por correo */
    }
  }
  if (dagnContact.email && openMailto(mailtoTo(dagnContact.email, c.messageTitle, text))) return "email";
  return null;
}

export function WebQuoteComposer() {
  const reduce = useReducedMotion();
  const [f, setF] = useState<Fields>(empty);
  const [errors, setErrors] = useState<Errors>({});
  const [sent, setSent] = useState<null | "whatsapp" | "email">(null);
  /** Último mensaje enviado (para copiarlo o reabrir el correo si hiciera falta). */
  const [lastText, setLastText] = useState("");
  /** Qué se acaba de copiar (para el aviso "¡Copiado!"). */
  const [copied, setCopied] = useState<null | "email" | "message">(null);
  /** Cursor o foco sobre el botón de envío (lo despliega). */
  const [sendHot, setSendHot] = useState(false);
  const [ph, setPh] = useState(0);
  /** Fila de contacto (teléfono, correo, rubro) desplegada o plegada. */
  const [expanded, setExpanded] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const card = useRef<HTMLFormElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const ids = useId();

  // Placeholders rotativos: solo mientras el campo está vacío (y sin "reducir movimiento").
  useEffect(() => {
    if (reduce || f.message || sent) return;
    const t = window.setInterval(() => setPh((i) => (i + 1) % c.placeholders.length), c.rotateEvery * 1000);
    return () => window.clearInterval(t);
  }, [reduce, f.message, sent]);

  // Al desplegarse, la tarjeta crece hacia abajo: si su borde inferior queda bajo
  // la píldora de contacto (típico en móvil), se acerca lo justo para verla
  // completa (`scroll-mb-32` reserva el alto del dock). En escritorio no se mueve.
  useEffect(() => {
    if (!expanded) return;
    const t = window.setTimeout(
      () => card.current?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" }),
      reduce ? 0 : 420,
    );
    return () => window.clearTimeout(t);
  }, [expanded, reduce]);

  // La confirmación es más alta que el formulario: se acerca para que el dock
  // no tape sus botones (copiar / abrir correo).
  useEffect(() => {
    if (!sent) return;
    const t = window.setTimeout(
      () => shell.current?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" }),
      reduce ? 0 : 500,
    );
    return () => window.clearTimeout(t);
  }, [sent, reduce]);

  // El campo principal crece con el texto (hasta un máximo; luego hace scroll).
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [f.message]);

  const set = (k: keyof Fields) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setF((v) => ({ ...v, [k]: e.target.value }));
    if (errors[k] || errors.form) setErrors((er) => ({ ...er, [k]: undefined, form: undefined }));
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const er = validate(f);
    setErrors(er);
    // Si el problema está en los datos de contacto, se despliega la fila para verlo.
    if (er.phone || er.email || er.form) setExpanded(true);
    if (Object.keys(er).length) return;
    const text = compose(f);
    const channel = send(text);
    if (!channel) {
      setErrors({ form: c.errors.unavailable });
      return;
    }
    setSent(channel);
    setLastText(text);
    setCopied(null);
    setF(empty);
    setExpanded(false);
  };

  // Enter envía; Shift+Enter hace salto de línea (como en un chat).
  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      e.currentTarget.form?.requestSubmit();
    }
  };

  // Copia al portapapeles (si el navegador lo permite) y avisa 1,6 s.
  const copy = async (what: "email" | "message") => {
    try {
      await navigator.clipboard.writeText(what === "email" ? dagnContact.email : lastText);
      setCopied(what);
      window.setTimeout(() => setCopied((v) => (v === what ? null : v)), 1600);
    } catch {
      /* portapapeles no disponible: el correo sigue visible para copiarlo a mano */
    }
  };

  const ready = f.message.trim().length >= 10;
  const sendOpen = ready || sendHot;

  const errorText = errors.message ?? errors.phone ?? errors.email ?? errors.form;

  return (
    <div ref={shell} className="relative scroll-mb-32">
      {/* Resplandor difuso detrás de la tarjeta (mismo degradado, desenfocado) */}
      <div aria-hidden className="composer-ring pointer-events-none absolute -inset-1 rounded-[30px] opacity-40 blur-xl dark:opacity-50" />
      {/* Borde luminoso: 1.5 px del degradado que asoma alrededor de la tarjeta */}
      <div className="composer-ring relative rounded-[28px] p-[1.5px]">
        <div className="relative overflow-hidden rounded-[26.5px] bg-surface-2/90 backdrop-blur-md dark:bg-surface/90">
          <AnimatePresence mode="wait" initial={false}>
            {sent ? (
              <motion.div
                key="ok"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: reduce ? 0 : 0.45, ease }}
                className="flex min-h-[196px] flex-col items-start justify-center gap-3 px-6 py-6"
                role="status"
              >
                <motion.span
                  initial={{ scale: 0.6, rotate: -20 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: "spring", stiffness: 320, damping: 18 }}
                  className="grid size-11 place-items-center rounded-full bg-accent text-white"
                >
                  <Check className="size-5" strokeWidth={2} />
                </motion.span>
                <p className="font-display text-xl font-semibold tracking-[-0.02em]">{c.success.title}</p>
                <p className="text-sm text-ink-2">{sent === "whatsapp" ? c.success.whatsapp : c.success.email}</p>
                {sent === "email" && dagnContact.email && (
                  <div className="w-full space-y-3 rounded-2xl border border-line bg-bg/50 p-3 text-[13px]">
                    <p className="text-ink-3">
                      {c.success.fallback} <span className="select-all font-medium text-ink">{dagnContact.email}</span>
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <SafeLink
                        href={mailtoTo(dagnContact.email, c.messageTitle, lastText)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-full bg-ink px-3 font-medium text-bg transition-opacity hover:opacity-85"
                      >
                        <Mail aria-hidden className="size-3.5" strokeWidth={1.75} />
                        {c.success.reopen}
                      </SafeLink>
                      {(["email", "message"] as const).map((what) => (
                        <button
                          key={what}
                          type="button"
                          onClick={() => copy(what)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line-strong px-3 text-ink-2 transition-colors hover:border-ink hover:text-ink"
                        >
                          {copied === what ? (
                            <Check aria-hidden className="size-3.5 text-accent" strokeWidth={2} />
                          ) : (
                            <Copy aria-hidden className="size-3.5" strokeWidth={1.75} />
                          )}
                          {copied === what ? c.success.copied : what === "email" ? c.success.copyEmail : c.success.copyMessage}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => setSent(null)}
                  className="mt-1 text-sm font-medium text-ink underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-ink"
                >
                  {c.success.again}
                </button>
              </motion.div>
            ) : (
              <motion.form
                key="form"
                ref={card}
                noValidate
                onSubmit={onSubmit}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: reduce ? 0 : 0.3 }}
                className="flex scroll-mb-32 flex-col gap-3 p-3 sm:p-4"
                aria-describedby={errorText ? `${ids}-err` : undefined}
              >
                {/* ── Fila superior (solo desplegada): 3 campos de igual ancho ── */}
                <AnimatePresence initial={false}>
                  {expanded && (
                    <motion.div
                      key="contact-row"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: reduce ? 0 : 0.4, ease }}
                      className="overflow-hidden"
                    >
                      <div id={`${ids}-contact`} className="grid grid-cols-1 gap-2 p-px sm:grid-cols-3">
                        <Capsule icon={Phone} invalid={!!errors.phone}>
                          <input
                            type="tel"
                            inputMode="tel"
                            autoComplete="tel"
                            value={f.phone}
                            onChange={set("phone")}
                            maxLength={MAX.phone}
                            placeholder={c.phone.placeholder}
                            aria-label={c.phone.aria}
                            aria-invalid={!!errors.phone}
                            className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-3"
                          />
                        </Capsule>
                        <Capsule icon={Mail} invalid={!!errors.email}>
                          <input
                            type="email"
                            autoComplete="email"
                            value={f.email}
                            onChange={set("email")}
                            maxLength={MAX.email}
                            placeholder={c.email.placeholder}
                            aria-label={c.email.aria}
                            aria-invalid={!!errors.email}
                            className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-ink-3"
                          />
                        </Capsule>
                        <Capsule icon={Briefcase}>
                          <select
                            value={f.industry}
                            onChange={set("industry")}
                            aria-label={c.industry.aria}
                            className={`min-w-0 flex-1 cursor-pointer appearance-none bg-transparent pr-5 text-[13px] outline-none ${f.industry ? "text-ink" : "text-ink-3"}`}
                          >
                            <option value="">{c.industry.placeholder}</option>
                            {c.industry.options.map((o) => (
                              <option key={o} value={o}>
                                {o}
                              </option>
                            ))}
                          </select>
                          <ChevronDown aria-hidden className="pointer-events-none absolute right-3 size-3.5 text-ink-3" strokeWidth={1.75} />
                        </Capsule>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* ── Fila inferior: campo de texto + controles (envío siempre en el extremo derecho) ── */}
                <div className="flex items-end gap-2">
                  <div className="relative min-w-0 flex-1 px-2 pt-1">
                    <label htmlFor={`${ids}-msg`} className="sr-only">
                      {c.title}
                    </label>
                    <textarea
                      id={`${ids}-msg`}
                      ref={area}
                      rows={2}
                      value={f.message}
                      onChange={set("message")}
                      onKeyDown={onKeyDown}
                      onFocus={() => setExpanded(true)}
                      maxLength={MAX.message}
                      aria-invalid={!!errors.message}
                      className="block min-h-[56px] w-full resize-none bg-transparent text-[15px] leading-relaxed text-ink outline-none"
                    />
                    {!f.message && (
                      <div aria-hidden className="pointer-events-none absolute inset-x-2 top-1 text-[15px] leading-relaxed text-ink-3">
                        <AnimatePresence mode="wait" initial={false}>
                          <motion.span
                            key={ph}
                            initial={{ opacity: 0, y: 8, filter: "blur(4px)" }}
                            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                            exit={{ opacity: 0, y: -8, filter: "blur(4px)" }}
                            transition={{ duration: 0.45, ease }}
                            className="block"
                          >
                            {c.placeholders[ph]}
                          </motion.span>
                        </AnimatePresence>
                      </div>
                    )}
                  </div>

                  {/* Desplegar / plegar la fila de contacto */}
                  <button
                    type="button"
                    onClick={() => setExpanded((v) => !v)}
                    aria-expanded={expanded}
                    aria-controls={`${ids}-contact`}
                    aria-label={expanded ? c.expand.hide : c.expand.show}
                    title={expanded ? c.expand.hide : c.expand.show}
                    className={`grid size-10 shrink-0 place-items-center rounded-full border transition-colors duration-300 ${
                      expanded ? "border-ink text-ink" : "border-line-strong text-ink-3 hover:border-ink-3 hover:text-ink"
                    }`}
                  >
                    <SlidersHorizontal aria-hidden className="size-4" strokeWidth={1.75} />
                  </button>

                  {/* Botón de envío: círculo con ↑ que se despliega en píldora "Enviar" */}
                  <motion.button
                    type="submit"
                    aria-label={c.sendAria}
                    onHoverStart={() => setSendHot(true)}
                    onHoverEnd={() => setSendHot(false)}
                    onFocus={() => setSendHot(true)}
                    onBlur={() => setSendHot(false)}
                    initial={false}
                    animate={{ width: sendOpen ? 104 : 40 }}
                    transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 380, damping: 30 }}
                    whileTap={{ scale: 0.94 }}
                    className={`flex h-10 shrink-0 items-center justify-end overflow-hidden rounded-full pr-[11px] transition-colors duration-300 ${
                      ready ? "bg-ink text-bg" : "bg-line text-ink-3"
                    }`}
                  >
                    <AnimatePresence initial={false}>
                      {sendOpen && (
                        <motion.span
                          key="label"
                          aria-hidden
                          initial={{ opacity: 0, x: 8 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: 8 }}
                          transition={{ duration: reduce ? 0 : 0.2 }}
                          className="mr-2 whitespace-nowrap text-[13px] font-medium"
                        >
                          {c.sendLabel}
                        </motion.span>
                      )}
                    </AnimatePresence>
                    <ArrowUp aria-hidden className="size-[18px] shrink-0" strokeWidth={2} />
                  </motion.button>
                </div>

                <AnimatePresence>
                  {errorText && (
                    <motion.p
                      id={`${ids}-err`}
                      role="alert"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="px-2 text-[12.5px] text-accent"
                    >
                      {errorText}
                    </motion.p>
                  )}
                </AnimatePresence>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

/** Cápsula compacta (estilo selector de modelo en un chat de IA) con ícono + control. */
function Capsule({ icon: Icon, invalid = false, children }: { icon: LucideIcon; invalid?: boolean; children: React.ReactNode }) {
  return (
    <label
      className={`relative flex h-10 w-full min-w-0 items-center gap-2 rounded-full border px-3 transition-colors duration-300 focus-within:border-ink ${
        invalid ? "border-accent" : "border-line-strong hover:border-ink-3"
      } bg-bg/60`}
    >
      <Icon aria-hidden className="size-3.5 shrink-0 text-ink-3" strokeWidth={1.75} />
      {children}
    </label>
  );
}

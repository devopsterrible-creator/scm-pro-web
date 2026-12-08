"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Check, Mail, MessageCircle, X } from "lucide-react";
import { services } from "@/data/services";
import { salesPhone, site } from "@/data/site";
import { visit } from "@/data/content";
import { mailtoLink, whatsappLink } from "@/lib/links";
import { openExternal, sanitizeText } from "@/lib/security";

/*
 * Formulario "Solicitar visita técnica".
 * No envía datos a ningún servidor: arma un mensaje y abre WhatsApp hacia el
 * número OFICIAL de Ventas (src/data/site.ts). El visitante solo escribe el
 * contenido; el destino no se puede cambiar desde el formulario.
 * Textos y mensajes de error: src/data/content.ts (`visit`).
 */

/** Largo máximo de cada campo (también se aplica en el HTML con `maxLength`). */
const MAX = { nombre: 80, empresa: 80, telefono: 20, correo: 120, comuna: 60, mensaje: 800 } as const;

const isKnownService = (id: string) => services.some((s) => s.id === id);
import { PillButton } from "@/components/ui/PillButton";

type Props = { open: boolean; initialServiceId: string; onClose: () => void };

type Form = {
  nombre: string;
  empresa: string;
  telefono: string;
  correo: string;
  comuna: string;
  servicio: string;
  mensaje: string;
};

const empty: Form = {
  nombre: "",
  empresa: "",
  telefono: "",
  correo: "",
  comuna: "",
  servicio: "",
  mensaje: "",
};

type Errors = Partial<Record<keyof Form, string>>;

function validate(f: Form): Errors {
  const e: Errors = {};
  if (f.nombre.trim().length < 2) e.nombre = visit.errors.name;
  // Teléfono: solo dígitos, espacios, guiones, paréntesis y "+"; entre 8 y 15 dígitos.
  const digits = f.telefono.replace(/\D/g, "").length;
  if (!/^[\d\s()+-]*$/.test(f.telefono) || digits < 8 || digits > 15) e.telefono = visit.errors.phone;
  if (f.correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.correo)) e.correo = visit.errors.email;
  if (!f.comuna.trim()) e.comuna = visit.errors.city;
  // Solo se aceptan servicios de la lista (evita valores manipulados).
  if (!isKnownService(f.servicio)) e.servicio = visit.errors.service;
  return e;
}

/** Arma el mensaje con cada campo saneado (sin caracteres de control y con largo acotado). */
function compose(f: Form) {
  const c = (k: keyof typeof MAX) => sanitizeText(f[k], MAX[k]);
  const servicio = services.find((s) => s.id === f.servicio)?.title ?? "";
  const lines = [
    `${visit.messageTitle} — ${site.brand}`,
    "",
    `Servicio: ${servicio}`,
    `Nombre: ${c("nombre")}`,
    f.empresa ? `Empresa: ${c("empresa")}` : null,
    `Teléfono: ${c("telefono")}`,
    f.correo ? `Correo: ${c("correo")}` : null,
    `Comuna / ciudad: ${c("comuna")}`,
    f.mensaje ? `\nDetalle: ${c("mensaje")}` : null,
  ];
  return lines.filter((l) => l !== null).join("\n");
}

export function VisitModal({ open, initialServiceId, onClose }: Props) {
  const [form, setForm] = useState<Form>(empty);
  const [errors, setErrors] = useState<Errors>({});
  const [sent, setSent] = useState<null | { text: string }>(null);
  const firstField = useRef<HTMLInputElement>(null);
  const titleId = useId();

  // Reinicia el formulario y preselecciona el servicio al abrir.
  useEffect(() => {
    if (!open) return;
    setForm((f) => ({ ...f, servicio: isKnownService(initialServiceId) ? initialServiceId : f.servicio }));
    setErrors({});
    setSent(null);
    const t = setTimeout(() => firstField.current?.focus(), 120);
    return () => clearTimeout(t);
  }, [open, initialServiceId]);

  // Bloqueo de scroll + Escape.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    if (errors[k]) setErrors((er) => ({ ...er, [k]: undefined }));
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const er = validate(form);
    setErrors(er);
    if (Object.keys(er).length) return;
    const text = compose(form);
    // Destino fijo (Ventas) y validado; la pestaña nueva no tiene acceso a esta página.
    openExternal(whatsappLink(salesPhone.display, text));
    setSent({ text });
    setForm(empty);
  };

  const waAgain = sent ? whatsappLink(salesPhone.display, sent.text) : null;
  const mail = sent ? mailtoLink(`${visit.messageTitle} — ${site.brand}`, sent.text) : null;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[80] flex items-end justify-center p-3 sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
        >
          <button
            aria-label={visit.close}
            onClick={onClose}
            className="absolute inset-0 cursor-default bg-[rgb(10_11_14/0.38)] backdrop-blur-md"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={{ y: 40, opacity: 0, scale: 0.98 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 24, opacity: 0, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 260, damping: 30 }}
            className="relative max-h-[92svh] w-full max-w-[640px] overflow-y-auto rounded-[28px] border border-line bg-bg shadow-[0_40px_120px_-30px_rgb(0_0_0/0.45)]"
          >
            <div className="sticky top-0 z-10 flex items-start justify-between gap-6 border-b border-line bg-bg/90 px-6 pb-5 pt-6 backdrop-blur-xl sm:px-9">
              <div>
                <p className="meta">{visit.eyebrow}</p>
                <h2 id={titleId} className="mt-2 font-display text-[28px] font-medium leading-none tracking-[-0.03em] sm:text-[34px]">
                  {visit.title}
                </h2>
              </div>
              <button
                onClick={onClose}
                aria-label={visit.close}
                className="grid size-11 shrink-0 place-items-center rounded-full border border-line text-ink-2 transition-colors hover:border-ink hover:text-ink"
              >
                <X className="size-[18px]" strokeWidth={1.5} />
              </button>
            </div>

            {sent ? (
              <div className="px-6 py-10 sm:px-9">
                <div className="grid size-12 place-items-center rounded-full bg-ink text-bg">
                  <Check className="size-5" strokeWidth={1.75} />
                </div>
                <h3 className="mt-6 font-display text-2xl font-medium tracking-[-0.02em]">{visit.success.title}</h3>
                <p className="mt-3 max-w-md text-[15px] leading-relaxed text-ink-2">
                  {visit.success.body.replace("{phone}", salesPhone.display)}
                </p>
                <div className="mt-8 flex flex-wrap gap-3">
                  {waAgain && (
                    <PillButton href={waAgain} icon={MessageCircle}>
                      {visit.success.sendWhatsapp}
                    </PillButton>
                  )}
                  {mail && (
                    <PillButton href={mail} icon={Mail} variant="outline">
                      {visit.success.sendEmailPrefix} {site.email}
                    </PillButton>
                  )}
                </div>
              </div>
            ) : (
              <form noValidate onSubmit={onSubmit} className="grid gap-x-5 gap-y-5 px-6 py-7 sm:grid-cols-2 sm:px-9">
                <Field label={visit.fields.service} error={errors.servicio} className="sm:col-span-2">
                  <select value={form.servicio} onChange={set("servicio")} className={inputCls(!!errors.servicio)}>
                    <option value="">{visit.fields.servicePlaceholder}</option>
                    {services.map((s) => (
                      <option key={s.id} value={s.id}>{s.title}</option>
                    ))}
                  </select>
                </Field>
                <Field label={visit.fields.name} error={errors.nombre}>
                  <input ref={firstField} value={form.nombre} onChange={set("nombre")} maxLength={MAX.nombre} autoComplete="name" className={inputCls(!!errors.nombre)} />
                </Field>
                <Field label={visit.fields.company}>
                  <input value={form.empresa} onChange={set("empresa")} maxLength={MAX.empresa} autoComplete="organization" className={inputCls(false)} />
                </Field>
                <Field label={visit.fields.phone} error={errors.telefono}>
                  <input value={form.telefono} onChange={set("telefono")} maxLength={MAX.telefono} type="tel" inputMode="tel" autoComplete="tel" placeholder="+56 9" className={inputCls(!!errors.telefono)} />
                </Field>
                <Field label={visit.fields.email} error={errors.correo}>
                  <input value={form.correo} onChange={set("correo")} maxLength={MAX.correo} type="email" autoComplete="email" className={inputCls(!!errors.correo)} />
                </Field>
                <Field label={visit.fields.city} error={errors.comuna} className="sm:col-span-2">
                  <input value={form.comuna} onChange={set("comuna")} maxLength={MAX.comuna} autoComplete="address-level2" placeholder={visit.fields.cityPlaceholder} className={inputCls(!!errors.comuna)} />
                </Field>
                <Field label={visit.fields.detail} className="sm:col-span-2">
                  <textarea value={form.mensaje} onChange={set("mensaje")} maxLength={MAX.mensaje} rows={3} placeholder={visit.fields.detailPlaceholder} className={`${inputCls(false)} h-auto resize-none py-3`} />
                </Field>
                <div className="flex flex-col-reverse items-start justify-between gap-4 pt-2 sm:col-span-2 sm:flex-row sm:items-center">
                  <p className="meta max-w-[260px] normal-case tracking-normal">
                    {visit.privacy}
                  </p>
                  <PillButton type="submit" icon={ArrowRight} turn>
                    {visit.submit}
                  </PillButton>
                </div>
              </form>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function inputCls(err: boolean) {
  return `h-12 w-full rounded-2xl border bg-surface-2/60 px-4 text-[15px] text-ink placeholder:text-ink-3 outline-none transition-colors duration-200 focus:border-ink ${
    err ? "border-accent" : "border-line"
  }`;
}

function Field({
  label,
  error,
  className = "",
  children,
}: {
  label: string;
  error?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={`flex flex-col gap-2 ${className}`}>
      <span className="meta">{label}</span>
      {children}
      <AnimatePresence initial={false}>
        {error && (
          <motion.span
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="text-xs text-accent"
          >
            {error}
          </motion.span>
        )}
      </AnimatePresence>
    </label>
  );
}

"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Copy, type LucideIcon } from "lucide-react";
import { linkProps } from "@/lib/security";

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}

export type QuickAction = { href: string; label: string; icon: LucideIcon; external?: boolean };

const roundBtn =
  "relative grid size-9 shrink-0 place-items-center rounded-full border border-line text-ink-2 transition-colors duration-300 hover:border-ink hover:text-ink";

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const onCopy = async () => {
    if (await copyText(value)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };
  return (
    <button type="button" onClick={onCopy} aria-label={`Copiar ${label}`} title="Copiar" className={roundBtn}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={copied ? "ok" : "copy"}
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.6, opacity: 0 }}
          transition={{ type: "spring", stiffness: 500, damping: 30 }}
        >
          {copied ? <Check className="size-3.5 text-accent" strokeWidth={2} /> : <Copy className="size-3.5" strokeWidth={1.6} />}
        </motion.span>
      </AnimatePresence>
      <span aria-live="polite" className="sr-only">
        {copied ? "Copiado" : ""}
      </span>
    </button>
  );
}

/** Botón-enlace redondo. El destino se valida (security.ts); si no es seguro, no se muestra. */
export function ActionLink({ href, label, icon: Icon }: QuickAction) {
  const safe = linkProps(href);
  if (!safe) return null;
  return (
    <a {...safe} aria-label={label} title={label} className={roundBtn}>
      <Icon className="size-3.5" strokeWidth={1.6} />
    </a>
  );
}

export function CopyField({
  label,
  value,
  icon: Icon,
  href,
  actions = [],
}: {
  label: string;
  value: string;
  icon?: LucideIcon;
  href?: string;
  actions?: QuickAction[];
}) {
  // El enlace (p. ej. mailto) se valida; si no es seguro, se muestra como texto.
  const safe = href ? linkProps(href) : null;
  const Value = safe ? "a" : "span";
  return (
    <div className="flex items-center gap-3 border-t border-line py-2.5">
      {Icon && <Icon className="size-4 shrink-0 text-ink-3" strokeWidth={1.5} />}
      <div className="min-w-0 flex-1">
        <span className="meta block">{label}</span>
        <Value
          {...(safe ?? {})}
          className="mt-0.5 block text-[13.5px] leading-snug text-ink transition-colors [overflow-wrap:anywhere] hover:text-accent"
        >
          {value}
        </Value>
      </div>
      <div className="flex shrink-0 gap-1.5">
        {actions.map((a) => (
          <ActionLink key={a.label} {...a} />
        ))}
        <CopyButton value={value} label={label.toLowerCase()} />
      </div>
    </div>
  );
}

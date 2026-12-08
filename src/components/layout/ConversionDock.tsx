"use client";

/**
 * Píldora de contacto fija abajo (z 40): menú de WhatsApp (Ventas/Soporte) y
 * botón "Solicitar Visita Técnica". Números: src/data/site.ts · textos: src/data/content.ts (`dock`).
 * Los enlaces de WhatsApp se construyen y validan en src/lib/links.ts + src/lib/security.ts.
 */
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, CalendarCheck, MessageCircle } from "lucide-react";
import { PillButton } from "@/components/ui/PillButton";
import { useVisit } from "@/components/visit/VisitProvider";
import { site } from "@/data/site";
import { dock } from "@/data/content";
import { whatsappLink } from "@/lib/links";
import { EXTERNAL_REL } from "@/lib/security";

/** Canales de WhatsApp: números y mensajes en src/data/site.ts (`phones`). */

const channels = site.phones.map((p) => ({
  id: p.label.toLowerCase(),
  label: p.label,
  role: p.role,
  number: p.display,
  href: whatsappLink(p.display, p.message),
}));

export function ConversionDock() {
  const { open } = useVisit();
  const [waOpen, setWaOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!waOpen) return;
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setWaOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setWaOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [waOpen]);

  return (
    <motion.div
      ref={ref}
      initial={{ y: 40, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 160, damping: 24, delay: 0.5 }}
      className="pointer-events-none fixed inset-x-3 bottom-3 z-40 flex justify-center sm:inset-x-0 sm:bottom-6"
    >
      <div className="pointer-events-auto relative flex w-full gap-2 rounded-full border border-line bg-pill p-1.5 shadow-[0_20px_60px_-25px_rgb(0_0_0/0.35)] backdrop-blur-xl sm:w-auto">
        <AnimatePresence>
          {waOpen && (
            <motion.div
              role="menu"
              initial={{ opacity: 0, y: 24, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16, scale: 0.96, transition: { duration: 0.18 } }}
              transition={{ type: "spring", stiffness: 300, damping: 26 }}
              className="absolute inset-x-0 bottom-[calc(100%+10px)] mx-auto w-full origin-bottom overflow-hidden rounded-[26px] border border-line bg-bg p-1.5 shadow-[0_30px_80px_-30px_rgb(0_0_0/0.4)] sm:w-[340px]"
            >
              <p className="meta px-4 pb-2 pt-3">{dock.whatsappMenuTitle}</p>
              {channels.map((c, i) => (
                <motion.a
                  key={c.id}
                  role="menuitem"
                  href={c.href}
                  target="_blank"
                  rel={EXTERNAL_REL}
                  onClick={() => setWaOpen(false)}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ type: "spring", stiffness: 320, damping: 28, delay: 0.05 + i * 0.06 }}
                  className="group flex items-center gap-4 rounded-[20px] px-3 py-3 transition-colors hover:bg-surface"
                >
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#25D366] text-white">
                    <MessageCircle className="size-[18px]" strokeWidth={1.8} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-display text-[17px] font-semibold tracking-[-0.01em] tabular-nums">
                      {c.number}
                    </span>
                    <span className="block text-xs text-ink-2">
                      {c.label} · {c.role}
                    </span>
                  </span>
                  <ArrowUpRight
                    className="size-4 text-ink-2 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink"
                    strokeWidth={1.6}
                  />
                </motion.a>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        <PillButton
          variant="ghost"
          icon={MessageCircle}
          aria-haspopup="menu"
          aria-expanded={waOpen}
          onClick={() => setWaOpen((v) => !v)}
          className="flex-1 border-transparent bg-transparent sm:flex-none"
        >
          <span className="sm:hidden">{dock.whatsapp.short}</span>
          <span className="hidden sm:inline">{dock.whatsapp.long}</span>
        </PillButton>
        <PillButton icon={CalendarCheck} onClick={() => open()} className="flex-1 sm:flex-none">
          <span className="sm:hidden">{dock.visit.short}</span>
          <span className="hidden sm:inline">{dock.visit.long}</span>
        </PillButton>
      </div>
    </motion.div>
  );
}

"use client";

/**
 * Columna "¿Qué hacemos?": acordeón de servicios (uno abierto a la vez).
 * Servicios: src/data/services.ts · títulos: src/data/content.ts (`servicesSection`).
 *
 * SEO: los 6 paneles están SIEMPRE en el HTML (los cerrados quedan con alto 0,
 * `overflow: hidden` e `inert`, nunca `display: none` ni desmontados), así
 * Google lee todas las descripciones sin tener que hacer clic.
 */
import { useId, useState } from "react";
import { motion } from "framer-motion";
import { Plus } from "lucide-react";
import { services } from "@/data/services";
import { servicesSection } from "@/data/content";


const ease = [0.22, 1, 0.36, 1] as const;

type Props = {
  /** true: cada ítem aparece una sola vez al entrar en pantalla (móvil/tablet). null: hidratando. */
  inView?: boolean | null;
  reduce?: boolean | null;
};

export function ServicesPillar({ inView = false, reduce = false }: Props) {
  const [openId, setOpenId] = useState<string | null>(services[0].id);
  const baseId = useId();

  return (
    <aside aria-labelledby={`${baseId}-title`} className="flex h-full min-h-0 flex-col">
      <div className="flex items-end justify-between border-b border-line pb-5">
        <h2 id={`${baseId}-title`} className="font-display text-[13px] font-semibold tracking-[0.14em]">
          {servicesSection.title}
        </h2>
        <span className="meta">{String(services.length).padStart(2, "0")} {servicesSection.countSuffix}</span>
      </div>

      <ul className="no-scrollbar min-h-0 flex-1 overflow-y-auto">
        {services.map((s, i) => {
          const isOpen = openId === s.id;
          const Icon = s.icon;
          const panelId = `${baseId}-${s.id}`;
          return (
            <motion.li
              key={s.id}
              initial={{ opacity: 0, x: 16 }}
              {...(inView
                ? {
                    // Móvil/tablet: todos al 100 %, revelados una vez al entrar en pantalla.
                    whileInView: { opacity: [0, 1], x: 0, y: [16, 0] },
                    viewport: { once: true, amount: 0 },
                    transition: { duration: reduce ? 0 : 0.5, ease },
                    "data-reveal": "",
                  }
                : {
                    animate: inView === null ? undefined : { opacity: 1, x: 0 },
                    transition: { duration: 0.8, ease, delay: 0.35 + i * 0.06 },
                  })}
              className="border-b border-line"
            >
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpenId(isOpen ? null : s.id)}
                className="group flex w-full items-start gap-4 py-4 text-left"
              >
                <span className={`meta mt-[3px] w-6 shrink-0 transition-colors ${isOpen ? "text-accent" : ""}`}>
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span
                  className={`flex-1 font-display text-[17px] font-bold leading-[1.2] tracking-[-0.015em] transition-colors duration-300 xl:text-[18px] ${
                    isOpen ? "text-ink" : "text-ink-2 group-hover:text-ink"
                  }`}
                >
                  {s.title}
                </span>
                <motion.span
                  animate={{ rotate: isOpen ? 45 : 0 }}
                  transition={{ type: "spring", stiffness: 320, damping: 24 }}
                  className={`grid size-7 shrink-0 place-items-center rounded-full border transition-colors duration-300 ${
                    isOpen ? "border-ink bg-ink text-bg" : "border-line text-ink-2 group-hover:border-ink group-hover:text-ink"
                  }`}
                >
                  <Plus className="size-3.5" strokeWidth={1.75} />
                </motion.span>
              </button>

              {/* Panel siempre montado: cerrado = alto 0 (el texto sigue en el HTML) */}
              <motion.div
                id={panelId}
                inert={!isOpen}
                initial={false}
                animate={{ height: isOpen ? "auto" : 0, opacity: isOpen ? 1 : 0 }}
                transition={{ height: { duration: 0.55, ease }, opacity: { duration: 0.35 } }}
                style={{ height: isOpen ? "auto" : 0 }}
                className="overflow-hidden"
              >
                    <motion.div
                      initial={false}
                      animate={{ y: isOpen ? 0 : -8 }}
                      transition={{ duration: 0.55, ease }}
                      className="pb-6 pl-10"
                    >
                      <div className="mb-3 flex items-center gap-2 text-ink-3">
                        <Icon className="size-4" strokeWidth={1.4} />
                        <span className="h-px flex-1 bg-line" />
                      </div>
                      <p className="text-[14px] leading-relaxed text-ink-2">{s.description}</p>
                    </motion.div>
              </motion.div>
            </motion.li>
          );
        })}
      </ul>
    </aside>
  );
}

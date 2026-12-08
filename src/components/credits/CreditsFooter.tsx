"use client";

/**
 * Botón flotante "Ver / Ocultar" + pie de página moderno desplegable.
 *
 * Estados del pie (un solo interruptor, sin otros botones de cierre):
 *   - OCULTO  → el botón dice "Ver". Al pulsarlo, el pie aparece al final de la
 *               página y el scroll baja suavemente hasta dejarlo visible.
 *   - VISIBLE → el botón dice "Ocultar". Al pulsarlo, el scroll sube lo justo y
 *               el pie se retira con un desvanecido (sin saltos de página).
 *
 * - El botón vive fijo abajo a la derecha (z 40, como el dock). Su borde
 *   derecho se alinea con el borde derecho del contenido (lamas de servicios y
 *   flechas del carrusel): mismo padding lateral que el contenedor de 1680 px
 *   (px-5 / sm:px-8 / xl:px-12) más el margen sobrante en pantallas anchas.
 *   En móvil y tablet sube por encima del dock; desde 1024 px va a su altura.
 * - Decoración (globals.css): `.credits-glow` (luz interna que va y viene) y
 *   `.credits-spark` (destello rojo → magenta que recorre el borde).
 * - El espacio inferior del pie (pb) evita que el dock tape su contenido.
 *
 * SEO: el <footer> está SIEMPRE en el HTML (con los datos institucionales y el
 * cotizador). Oculto = alto 0 + `inert`; no se desmonta ni usa `display: none`.
 *
 * El <footer> lleva `data-motion-blur` (recibe el desenfoque de scroll); el
 * botón NO (queda siempre nítida). Textos: src/data/credits.ts.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Mail, MapPin, Sparkles } from "lucide-react";
import { credits } from "@/data/credits";
import { hero } from "@/data/content";
import { mailtoLink } from "@/lib/links";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { SafeLink } from "@/components/ui/SafeLink";
import { WebQuoteComposer } from "./WebQuoteComposer";

const ease = [0.22, 1, 0.36, 1] as const;
const inst = credits.institutional;
const comp = credits.composer;

export function CreditsFooter() {
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLElement>(null);
  const closing = useRef<number | null>(null);
  const behavior: ScrollBehavior = reduce ? "auto" : "smooth";

  // Al abrir: desplaza hasta el final para revelar el panel completo. Si el
  // panel termina de medirse un instante después (logo, campo que crece), un
  // ResizeObserver corrige el destino durante el primer segundo y medio.
  useEffect(() => {
    if (!open) return;
    const toBottom = () =>
      window.scrollTo({ top: document.documentElement.scrollHeight - window.innerHeight, behavior });
    const id = requestAnimationFrame(toBottom);
    let last = panel.current?.offsetHeight ?? 0;
    const ro = new ResizeObserver(() => {
      const h = panel.current?.offsetHeight ?? 0;
      if (h !== last) {
        last = h;
        toBottom();
      }
    });
    if (panel.current) ro.observe(panel.current);
    const stop = window.setTimeout(() => ro.disconnect(), 1500);
    return () => {
      cancelAnimationFrame(id);
      window.clearTimeout(stop);
      ro.disconnect();
    };
  }, [open, behavior]);

  useEffect(() => () => {
    if (closing.current) window.clearTimeout(closing.current);
  }, []);

  const close = useCallback(() => {
    const h = panel.current?.offsetHeight ?? 0;
    // Sube lo justo para que, al quitar el panel, la página no "salte".
    const maxAfter = document.documentElement.scrollHeight - h - window.innerHeight;
    window.scrollTo({ top: Math.max(0, Math.min(window.scrollY, maxAfter)), behavior });
    if (closing.current) window.clearTimeout(closing.current);
    closing.current = window.setTimeout(() => setOpen(false), reduce ? 0 : 450);
  }, [behavior, reduce]);

  const toggle = () => (open ? close() : setOpen(true));

  return (
    <>
          <motion.footer
            ref={panel}
            id="creditos"
            data-motion-blur
            inert={!open}
            initial={false}
            animate={{ opacity: open ? 1 : 0 }}
            transition={{ duration: reduce ? 0 : 0.35 }}
            style={{ height: open ? "auto" : 0 }}
            className="relative z-20 mx-auto w-full max-w-[1680px] overflow-hidden"
          >
            <motion.div
              initial={false}
              animate={{ y: open || reduce ? 0 : 32 }}
              transition={{ duration: 0.7, ease }}
              className="px-5 pb-36 pt-16 sm:px-8 sm:pb-32 xl:px-12"
            >
            <div className="grid gap-12 border-t border-line pt-12 lg:grid-cols-2 lg:gap-16">
              {/* ── Izquierda: pie institucional de SCM PRO ── */}
              <div className="flex flex-col justify-between gap-10">
                <div className="space-y-6">
                  <BrandLogo height={30} />
                  <p className="max-w-md font-display text-[15px] font-medium leading-snug text-ink">
                    {inst.copyright}
                  </p>
                  <dl className="space-y-4 text-[14px]">
                    <div className="flex gap-3">
                      <MapPin aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-3" strokeWidth={1.6} />
                      <div>
                        <dt className="meta">{inst.addressLabel}</dt>
                        <dd className="mt-1 text-ink-2">{inst.address}</dd>
                      </div>
                    </div>
                    <div className="flex gap-3">
                      <Mail aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-3" strokeWidth={1.6} />
                      <div>
                        <dt className="meta">{inst.emailLabel}</dt>
                        <dd className="mt-1">
                          <SafeLink href={mailtoLink(hero.fields.emailSubject)} className="text-ink underline decoration-line-strong underline-offset-4 transition-colors hover:decoration-ink">
                            {inst.email}
                          </SafeLink>
                        </dd>
                      </div>
                    </div>
                  </dl>
                </div>
                <p className="meta normal-case tracking-normal">{inst.devCredit}</p>
              </div>

              {/* ── Derecha: cotizador web de Dagn Group SpA ── */}
              <div className="flex flex-col gap-5">
                <div>
                  <p className="meta flex items-center gap-2">
                    <Sparkles aria-hidden className="size-3.5 text-accent" strokeWidth={1.75} />
                    {comp.eyebrow}
                  </p>
                  <h2 className="mt-3 font-display text-[clamp(1.6rem,2.4vw,2.2rem)] font-semibold leading-tight tracking-[-0.03em]">
                    {comp.title}
                  </h2>
                </div>
                <WebQuoteComposer />
              </div>
            </div>
            </motion.div>
          </motion.footer>

      {/* Interruptor fijo "Ver / Ocultar": fuera del <footer> para no recibir el desenfoque de scroll */}
      <motion.button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls="creditos"
        aria-label={open ? credits.toggle.hideAria : credits.toggle.showAria}
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 180, damping: 24, delay: 0.7 }}
        whileTap={{ scale: 0.96 }}
        className="fixed bottom-[88px] right-5 z-40 sm:bottom-[100px] sm:right-8 lg:bottom-6 xl:right-[calc(max(0px,(100%-1680px)/2)+3rem)] inline-flex h-10 items-center gap-2 overflow-hidden rounded-full border border-line bg-pill px-4 text-[13px] font-medium text-ink shadow-[0_12px_40px_-18px_rgb(0_0_0/0.4)] backdrop-blur-xl transition-colors duration-300 hover:border-line-strong"
      >
        {/* Luz interna en movimiento y destello que recorre el contorno */}
        <span aria-hidden className="credits-glow pointer-events-none absolute inset-y-0 left-0 w-full rounded-full" />
        <span aria-hidden className="credits-spark pointer-events-none absolute inset-0 rounded-full" />
        <span className={`relative size-1.5 rounded-full transition-colors duration-300 ${open ? "bg-accent" : "bg-ink-3"}`} />
        {/* La etiqueta cambia con un leve deslizamiento: "Ver" ↔ "Ocultar" */}
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={open ? "hide" : "show"}
            initial={{ opacity: 0, y: reduce ? 0 : 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduce ? 0 : -6 }}
            transition={{ duration: 0.18 }}
            className="relative"
          >
            {open ? credits.toggle.hide : credits.toggle.show}
          </motion.span>
        </AnimatePresence>
      </motion.button>
    </>
  );
}

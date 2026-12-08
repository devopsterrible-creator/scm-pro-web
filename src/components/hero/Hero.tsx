"use client";

/**
 * Portada (Acto 1): titular, propuesta de valor, botón 24/7 y datos de contacto a la
 * izquierda; servicios a la derecha. El isotipo central vive en StageLayer.
 * Textos: src/data/content.ts (`hero`) · datos de contacto: src/data/site.ts.
 */
import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import { Clock, Mail, MapPin } from "lucide-react";
import { site, supportPhone } from "@/data/site";
import { hero } from "@/data/content";
import { mailtoLink, whatsappLink } from "@/lib/links";
import { SafeLink } from "@/components/ui/SafeLink";
import { CopyField } from "./CopyField";
import { HERO_GRID } from "./StageLayer";
import { ServicesPillar } from "./ServicesPillar";

const ease = [0.22, 1, 0.36, 1] as const;
const rise = (delay: number) => ({
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 1, ease, delay },
});

export function Hero() {
  const [lead, ...rest] = site.valueProp[0].split(":");
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();

  // Las columnas laterales suben más rápido que el scroll y se desvanecen; el
  // núcleo (StageLayer) queda anclado. Todo depende del scroll: es reversible.
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const progress = useSpring(scrollYProgress, { stiffness: 140, damping: 30, mass: 0.4 });
  const sideY = useTransform(progress, [0, 1], [0, reduce ? 0 : -160]);
  const sideOpacity = useTransform(progress, [0, 0.4], [1, reduce ? 1 : 0]);
  const side = { y: sideY, opacity: sideOpacity };

  return (
    <section
      ref={ref}
      id="inicio"
      className={`relative z-10 pb-32 lg:h-svh lg:min-h-[800px] ${HERO_GRID}`}
    >
      {/* Columna izquierda — titular, respaldo y contacto apilados desde arriba, sin hueco (sube con el scroll) */}
      <motion.div style={side} className="flex min-h-0 min-w-0 flex-col gap-8 will-change-transform xl:gap-10">
        <div>
          <motion.h1
            {...rise(0.12)}
            className="font-display text-[clamp(2.6rem,min(4.6vw,7vh),5rem)] font-medium leading-[0.92] tracking-[-0.045em]"
          >
            {hero.headline}
            <br />
            <span className="text-ink-3">{hero.headlineMuted}</span>
          </motion.h1>
        </div>

        <div className="space-y-4">
          <motion.div {...rise(0.3)} className="max-w-[460px] text-[13.5px] leading-[1.6] text-ink-2">
            <p className="text-ink">
              <strong className="font-semibold">{lead}:</strong>
              {rest.join(":")}
            </p>
          </motion.div>

          {/* Disponibilidad 24/7 */}
          <motion.div {...rise(0.35)} className="flex items-center gap-3">
            <SafeLink
              href={whatsappLink(supportPhone.display, hero.urgency.whatsappMessage)}
              aria-label={hero.urgency.aria}
              className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full border border-line-strong pl-1 pr-3.5 font-mono text-[12px] font-medium tracking-[0.04em] text-ink transition-colors duration-300 hover:border-accent hover:text-accent"
            >
              <span className="grid size-7 place-items-center rounded-full bg-accent text-white">
                <Clock className="size-3.5" strokeWidth={1.75} />
              </span>
              {hero.urgency.badge}
            </SafeLink>
            <span className="text-[12px] leading-snug text-ink-3">{hero.urgency.text}</span>
          </motion.div>

          <motion.div {...rise(0.4)} className="max-w-[460px]">
            <CopyField label={hero.fields.address} icon={MapPin} value={site.address} />
            <CopyField
              label={hero.fields.email}
              icon={Mail}
              value={site.email}
              href={mailtoLink(hero.fields.emailSubject)}
            />
          </motion.div>
        </div>
      </motion.div>

      {/* Columna central — reserva el espacio; el núcleo vive anclado en <StageLayer /> */}
      <div aria-hidden className="order-first h-[380px] lg:order-none lg:h-auto" />

      {/* Columna derecha — pilar de servicios (sube con el scroll) */}
      <motion.div style={side} className="min-h-0 will-change-transform lg:pt-2">
        <ServicesPillar />
      </motion.div>
    </section>
  );
}

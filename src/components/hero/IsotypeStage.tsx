"use client";

import { motion, useReducedMotion } from "framer-motion";
import { LiquidSculptureHero } from "@/components/effects/liquid/LiquidSculptureHero";
import { site } from "@/data/site";
import { hero } from "@/data/content";

/**
 * Escenario protagonista sin recuadro: halo ambiental y sistema orbital WebGL2
 * (isotipo como núcleo estable + dos anillos 3D con chispas de energía).
 * El núcleo NO rota, para que la desintegración con el puntero sea precisa.
 */
export function IsotypeStage() {
  const reduce = useReducedMotion();

  return (
    <div className="relative isolate flex h-full min-h-[360px] w-full items-center justify-center">
      {/* Halo ambiental */}
      <motion.div
        aria-hidden
        style={{ background: "radial-gradient(closest-side, var(--halo), transparent 72%)" }}
        animate={reduce ? undefined : { scale: [1, 1.08, 1], opacity: [0.85, 1, 0.85] }}
        transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
        className="pointer-events-none absolute aspect-square w-[72%] max-w-[520px] rounded-full blur-2xl"
      />

      {/* Motor WebGL2 de partículas líquidas (isotipo estable, levemente más grande) */}
      {/* Se extiende más allá de la columna para que las órbitas no se recorten */}
      <div className="pointer-events-none absolute inset-y-0 inset-x-0 lg:-inset-x-[16%]">
        <LiquidSculptureHero src={site.isotype} alt={hero.isotypeAlt} occluders="[data-stage-occluder]" />
      </div>

    </div>
  );
}


"use client";

import { motion } from "framer-motion";
import { IsotypeStage } from "./IsotypeStage";

/**
 * Capa del escenario central (núcleo + anillos), separada del flujo del Hero.
 *
 * Abarca Hero + Proyectos (absolute inset-0 dentro de <main>) y, en escritorio,
 * contiene un bloque `sticky` de 100svh con la MISMA retícula que el Hero, así el
 * núcleo aparece exactamente en la columna central y queda anclado mientras las
 * columnas laterales suben. La galería (z superior) sube después por encima.
 * En móvil no se ancla: ocupa su sitio arriba del contenido, como antes.
 */
export const HERO_GRID =
  "mx-auto grid w-full max-w-[1680px] grid-cols-1 gap-10 px-5 pt-28 sm:px-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)_minmax(0,0.92fr)] lg:gap-8 lg:pb-28 xl:gap-12 xl:px-12";

export function StageLayer() {
  return (
    <div className="pointer-events-none absolute inset-0 z-0">
      <div className="lg:sticky lg:top-0 lg:h-svh lg:min-h-[800px]">
        <div className={`${HERO_GRID} lg:h-full`}>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 1.2, delay: 0.1 }}
            className="h-[380px] lg:col-start-2 lg:h-auto lg:min-h-0"
          >
            <IsotypeStage />
          </motion.div>
        </div>
      </div>
    </div>
  );
}

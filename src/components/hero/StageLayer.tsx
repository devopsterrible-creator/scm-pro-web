"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { dofState } from "@/lib/dofState";
import { useCompactViewport } from "@/lib/useCompactViewport";
import { IsotypeStage } from "./IsotypeStage";

/**
 * Capa del escenario central (núcleo + anillos), separada del flujo del Hero.
 *
 * Abarca Hero + Proyectos (absolute inset-0 dentro de <main>) y contiene un
 * bloque `sticky` de 100svh con la MISMA retícula que el Hero, así el núcleo
 * aparece exactamente en la columna central (escritorio) o en el hueco superior
 * (móvil) y queda anclado de fondo mientras el contenido sube por encima.
 *
 * Móvil/tablet: profundidad de campo. Cuando el texto pasa por encima, el fondo
 * sale de foco como con un 50mm abierto: el isotipo se desenfoca (filter: blur,
 * máximo en `--hero-dof-blur`, globals.css), retrocede (escala 1 → 0,85, sube
 * 72px) y baja apenas su opacidad (→ 0,55). Las partículas (RedParticleField)
 * no participan: se ven igual que siempre. Con "reducir movimiento": blur fijo intermedio.
 */
export const HERO_GRID =
  "mx-auto grid w-full max-w-[1680px] grid-cols-1 gap-10 px-5 pt-28 sm:px-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)_minmax(0,0.92fr)] lg:gap-8 lg:pb-28 xl:gap-12 xl:px-12";

/** Recorrido del retroceso (px de scroll). */
const RECEDE_RANGE = [0, 900];
const STILL = { scale: 1, opacity: 1, y: 0, filter: "none" } as const;
const DEFAULT_MAX_BLUR = 16;

export function StageLayer() {
  const compact = useCompactViewport();
  const reduce = useReducedMotion();
  const stageRef = useRef<HTMLDivElement>(null);
  const { scrollY } = useScroll();

  // Tramo de scroll en que el texto cubre el isotipo: empieza cuando el borde
  // superior del texto toca la base del isotipo y termina cuando llega a su tope.
  const focusRange = useRef<[number, number]>([40, 420]);
  const heroBottom = useRef(Infinity);
  const [maxBlur, setMaxBlur] = useState(DEFAULT_MAX_BLUR);
  const [onHero, setOnHero] = useState(true);

  useEffect(() => {
    const measure = () => {
      const stage = stageRef.current?.getBoundingClientRect();
      const hero = document.getElementById("inicio");
      const col = hero?.querySelector<HTMLElement>(".hero-col");
      if (!stage || !hero || !col) return;
      const colTop = col.getBoundingClientRect().top + window.scrollY;
      const start = Math.max(0, colTop - stage.bottom);
      focusRange.current = [start, Math.max(start + 200, colTop - stage.top)];
      heroBottom.current = hero.offsetTop + hero.offsetHeight;
      const css = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--hero-dof-blur"));
      setMaxBlur(Number.isFinite(css) ? css : DEFAULT_MAX_BLUR);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(document.body);
    return () => ro.disconnect();
  }, [compact]);

  const focus = useTransform(scrollY, (v) => {
    const [a, b] = focusRange.current;
    return Math.min(1, Math.max(0, (v - a) / (b - a)));
  });
  // Cuantizado a 1px: no se re-rasteriza el filtro por cambios imperceptibles.
  const filter = useTransform(focus, (p) => `blur(${Math.round(p * maxBlur)}px)`);
  const scale = useTransform(scrollY, RECEDE_RANGE, [1, 0.85]);
  // La opacidad baja con el foco (no con el recorrido total): 0,55 justo cuando el texto lo cubre.
  const opacity = useTransform(focus, [0, 1], [1, 0.55]);
  const y = useTransform(scrollY, RECEDE_RANGE, [0, -72]);

  const recede = compact === true && !reduce;
  const fixedDof = compact === true && !!reduce;

  // Profundidad compartida con los lienzos de fondo (0 en escritorio).
  useEffect(() => {
    dofState.amount = recede ? focus.get() : fixedDof ? 0.5 : 0;
    return () => {
      dofState.amount = 0;
    };
  }, [recede, fixedDof, focus]);
  useMotionValueEvent(focus, "change", (p) => {
    if (recede) dofState.amount = p;
  });
  // will-change solo mientras el Hero está en pantalla; después se libera la capa.
  useMotionValueEvent(scrollY, "change", (v) => {
    const inHero = v < heroBottom.current;
    if (inHero !== onHero) setOnHero(inHero);
  });

  const style = recede
    ? { scale, opacity, y, filter, willChange: onHero ? "transform, opacity, filter" : "auto" }
    : fixedDof
      ? { ...STILL, opacity: 0.55, filter: `blur(${Math.round(maxBlur / 2)}px)` }
      : STILL;

  return (
    <div className="pointer-events-none absolute inset-0 z-0">
      <div className="sticky top-0 h-svh lg:min-h-[800px]">
        <div className={`${HERO_GRID} lg:h-full`}>
          <motion.div
            ref={stageRef}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 1.2, delay: 0.1 }}
            className="h-[380px] lg:col-start-2 lg:h-auto lg:min-h-0"
          >
            <motion.div style={style} className="hero-dof h-full w-full">
              <IsotypeStage />
            </motion.div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}

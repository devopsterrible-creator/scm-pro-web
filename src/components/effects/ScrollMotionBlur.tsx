"use client";

import { useEffect, useRef } from "react";
import { useMotionValueEvent, useScroll, useVelocity } from "framer-motion";
import { motionBlur } from "@/config/effects";
import { COMPACT_QUERY } from "@/lib/useCompactViewport";

// Ajustes (zona muerta, curva, máximos, tiempos): src/config/effects.ts (`motionBlur`).
const { deadZone, full, maxDesktop, maxCompact, maxIsoDesktop, maxIsoCompact, riseMs, fallMs, step } = motionBlur;

const FILTER_ID = "motion-blur-y";

/**
 * Safari y todo iOS (WebKit) rinden mal los filtros SVG sobre HTML (no van por
 * GPU): ahí se usa `blur()` isotrópico con un máximo menor.
 */
function prefersCssBlur() {
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const safari = /AppleWebKit/.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox|FxiOS/.test(ua);
  return ios || safari;
}

/**
 * Desenfoque de movimiento VERTICAL proporcional a la velocidad del scroll.
 *
 * Solo afecta al contenido que se desplaza (`[data-motion-blur]`: Hero +
 * Proyectos y el pie). El fondo fijo (partículas e isotipo, con su propia
 * profundidad de campo), el navbar, la barra de contacto, el botón "Ver" y el
 * modal viven fuera de esos elementos y quedan siempre nítidos. (Un elemento con
 * `filter` ancla a sus hijos `position: fixed`: por eso ninguno va dentro.)
 *
 * Velocidad: `useScroll` + `useVelocity` de Framer Motion. El valor se suaviza
 * con constantes de tiempo distintas para subir y bajar (un resorte no permite
 * esa asimetría). El bucle rAF solo corre mientras hay desenfoque; en reposo el
 * filtro queda en `none` y sin `will-change`. Con "reducir movimiento": apagado.
 */
export function ScrollMotionBlur() {
  const { scrollY } = useScroll();
  const velocity = useVelocity(scrollY);
  const blurNode = useRef<SVGFEGaussianBlurElement>(null);
  // API imperativa del bucle (se crea en el efecto; el evento de velocidad la alimenta).
  const feed = useRef<((pxPerMs: number) => void) | null>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const compactMq = window.matchMedia(COMPACT_QUERY);
    const css = prefersCssBlur();
    const max = () =>
      css ? (compactMq.matches ? maxIsoCompact : maxIsoDesktop) : compactMq.matches ? maxCompact : maxDesktop;

    let targets: HTMLElement[] = [];
    let target = 0; // px deseados según la velocidad actual
    let current = 0; // px suavizados
    let applied = 0; // px escritos en el DOM (cuantizados)
    let raf: number | null = null;
    let last = 0;

    const apply = (px: number) => {
      if (px === applied) return;
      applied = px;
      if (!css) blurNode.current?.setAttribute("stdDeviation", `0 ${px}`);
      for (const el of targets) {
        if (px > 0) {
          el.style.willChange = "filter";
          el.style.filter = css ? `blur(${px}px)` : `url(#${FILTER_ID})`;
        } else {
          // Reposo: render nítido normal (sin filtro ni capa extra).
          el.style.filter = "none";
          el.style.willChange = "";
        }
      }
    };

    const frame = (now: number) => {
      const dt = Math.min(64, now - last);
      last = now;
      const tau = target > current ? riseMs : fallMs;
      current += (target - current) * (1 - Math.exp(-dt / tau));
      // Cola final (< 0,75px, imperceptible) cortada: nítido en ~200ms, no 250.
      if (target === 0 && current < step * 1.5) current = 0;
      apply(Math.round(current / step) * step);
      raf = current > 0 || target > 0 ? requestAnimationFrame(frame) : null;
    };

    feed.current = (pxPerMs) => {
      const t = Math.min(1, Math.max(0, (pxPerMs - deadZone) / (full - deadZone)));
      target = t * max();
      if (raf === null && (target > 0 || current > 0)) {
        targets = Array.from(document.querySelectorAll<HTMLElement>("[data-motion-blur]"));
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };

    return () => {
      feed.current = null;
      if (raf !== null) cancelAnimationFrame(raf);
      apply(0);
    };
  }, []);

  // px/s → px/ms. Framer baja la velocidad a 0 cuando el scroll se detiene.
  useMotionValueEvent(velocity, "change", (v) => feed.current?.(Math.abs(v) / 1000));

  return (
    <svg aria-hidden width="0" height="0" style={{ position: "absolute", pointerEvents: "none" }}>
      <defs>
        {/* Desenfoque solo en Y; región ampliada arriba/abajo para que no se recorte. */}
        <filter id={FILTER_ID} x="0" y="-10%" width="100%" height="120%" colorInterpolationFilters="sRGB">
          <feGaussianBlur ref={blurNode} stdDeviation="0 0" />
        </filter>
      </defs>
    </svg>
  );
}

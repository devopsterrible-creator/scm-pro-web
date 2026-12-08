"use client";

import { useEffect } from "react";
import { motionBlur } from "@/config/effects";

// Ajustes (umbral, intensidad, tope, amortiguación): src/config/effects.ts (`motionBlur`).
const { threshold: THRESHOLD, gain: GAIN, max: MAX_BLUR, rise: RISE, fall: FALL } = motionBlur;

/**
 * Desenfoque de movimiento proporcional a la velocidad del scroll.
 *
 * Solo afecta a los elementos `[data-motion-blur]` (el <main> y el pie): el navbar,
 * la píldora de contacto, el modal y el cursor líquido viven fuera de ellos y quedan
 * siempre nítidos. El bucle rAF solo corre mientras hay scroll o desenfoque
 * residual; en reposo el filtro se retira por completo (`filter` vacío, sin
 * `will-change`), así no queda ninguna capa extra en la GPU.
 */
export function ScrollMotionBlur() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let targets: HTMLElement[] = [];
    let raf: number | null = null;
    let lastY = window.scrollY;
    let lastT = performance.now();
    let velocity = 0; // px/ms, amortiguada
    let applied = 0; // px aplicados (cuantizados)

    const apply = (px: number) => {
      if (px === applied) return;
      applied = px;
      for (const el of targets) {
        if (px > 0) {
          el.style.willChange = "filter";
          el.style.filter = `blur(${px}px)`;
        } else {
          el.style.filter = "";
          el.style.willChange = "";
        }
      }
    };

    const frame = (now: number) => {
      raf = null;
      const dt = Math.max(1, now - lastT);
      const y = window.scrollY;
      const raw = Math.abs(y - lastY) / dt;
      lastY = y;
      lastT = now;

      const k = 1 - Math.pow(1 - (raw > velocity ? RISE : FALL), dt / 16.67);
      velocity += (raw - velocity) * k;

      const blur = Math.min(MAX_BLUR, Math.max(0, (velocity - THRESHOLD) * GAIN));
      // Cuantizado a 0.2 px: evita re-rasterizar por cambios imperceptibles.
      apply(Math.round(blur * 5) / 5);

      if (velocity > 0.02 || applied > 0) raf = requestAnimationFrame(frame);
      else velocity = 0;
    };

    const onScroll = () => {
      if (raf === null) {
        targets = Array.from(document.querySelectorAll<HTMLElement>("[data-motion-blur]"));
        lastT = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf !== null) cancelAnimationFrame(raf);
      apply(0);
    };
  }, []);

  return null;
}

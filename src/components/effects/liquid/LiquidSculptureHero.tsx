"use client";

import { useEffect, useRef, useState } from "react";
import { LiquidEngine, type LiquidTheme } from "./LiquidEngine";

type Props = {
  /** Imagen local del logo, p. ej. "/images/iso_color_SCM.png". */
  src: string;
  alt: string;
  /** Margen interior relativo al lado menor del contenedor. */
  padding?: number;
  /** Selector de elementos que tapan el escenario (desactivan la desintegración). */
  occluders?: string;
  className?: string;
};

function currentTheme(): LiquidTheme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

/**
 * Isotipo de partículas líquidas con dos anillos orbitales (WebGL2). Ocupa el
 * 100 % de su contenedor y no captura eventos: escucha el puntero en window.
 * Fallback estático si no hay WebGL2/float render o con prefers-reduced-motion.
 */
export function LiquidSculptureHero({ src, alt, padding = 0.02, occluders = "", className = "" }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<"loading" | "webgl" | "static">("loading");

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduce.matches) {
      setMode("static");
      return;
    }

    setMode("loading");
    const engine = new LiquidEngine(canvas, host, {
      src,
      padding,
      occluders,
      theme: currentTheme(),
      onReady: () => setMode("webgl"),
      onFallback: (reason) => {
        if (process.env.NODE_ENV !== "production") console.info("[LiquidEngine] fallback:", reason);
        setMode("static");
      },
    });

    // Sincroniza con el tema activo (el selector cambia data-theme en <html>).
    const mo = new MutationObserver(() => engine.setTheme(currentTheme()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    // Si el usuario activa "reducir movimiento" en vivo, pasa a estático.
    const onReduce = () => {
      if (reduce.matches) {
        engine.destroy();
        setMode("static");
      }
    };
    reduce.addEventListener("change", onReduce);

    return () => {
      mo.disconnect();
      reduce.removeEventListener("change", onReduce);
      engine.destroy();
    };
  }, [src, padding, occluders]);

  return (
    <div
      ref={hostRef}
      role="img"
      aria-label={alt}
      className={`pointer-events-none relative size-full select-none ${className}`}
    >
      <canvas
        ref={canvasRef}
        aria-hidden
        className={`absolute inset-0 size-full transition-opacity duration-700 ${mode === "webgl" ? "opacity-100" : "opacity-0"}`}
      />
      {mode === "static" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          aria-hidden
          className="absolute inset-0 size-full object-contain"
          style={{ padding: "21%" }}
          draggable={false}
        />
      )}
    </div>
  );
}

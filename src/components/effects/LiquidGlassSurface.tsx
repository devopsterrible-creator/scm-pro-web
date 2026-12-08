"use client";

import React, { useCallback, useMemo, useRef } from "react";
import dynamic from "next/dynamic";
import { useResolvedTheme } from "@/lib/useResolvedTheme";

const LiquidGlassSurfaceCanvas = dynamic(() => import("./LiquidGlassSurfaceCanvas"), {
  ssr: false,
  loading: () => null,
});

export interface LiquidGlassSurfaceProps extends React.HTMLAttributes<HTMLElement> {
  as?: "div" | "article" | "section" | "aside";
  children: React.ReactNode;
  captureKey?: string | number;
  settleDelays?: number[];
  containerRef?: React.Ref<HTMLElement>;
  velocityDissipation?: number;
  densityDissipation?: number;
  vorticity?: number;
  spill?: number;
  linger?: number;
  swirl?: number;
  refractStrength?: number;
  blurStrength?: number;
  chromatic?: number;
  fresnelIntensity?: number;
  borderMargin?: number;
  surfaceTone?: "dark" | "light";
  /** false = sin lienzo WebGL (p. ej. tarjetas plegadas en tira): ahorra un contexto. */
  effect?: boolean;
}

function forwardRefValue<T>(ref: React.Ref<T> | undefined, value: T | null) {
  if (typeof ref === "function") {
    ref(value);
  } else if (ref && typeof ref === "object") {
    (ref as { current: T | null }).current = value;
  }
}

/**
 * Reusable WebGL2 physical liquid glass refraction surface.
 * Renders the semantic DOM container and its children synchronously for fast LCP / zero CLS,
 * while dynamically mounting the WebGL2 refraction canvas only on the client.
 *
 * ⚠ NO usar sobre contenido que cambia (acordeones, tarjetas con hover, textos
 * animados): la refracción arrastra una CAPTURA del contenido y, si este cambia,
 * se ve un texto "fantasma" duplicado. Solo para bloques estáticos (p. ej. TmuxConsole).
 *
 * SCM PRO: el tema sale de <html data-theme> (Claro / Oscuro / Sistema); el lienzo es
 * `pointer-events: none` y la fuerza del arrastre sigue la activación gradual del cursor.
 */
export default function LiquidGlassSurface({
  as = "div",
  children,
  captureKey,
  settleDelays,
  containerRef,
  velocityDissipation = 0.945,
  densityDissipation = 0.966,
  vorticity = 2,
  spill = 0.16,
  linger = 1,
  swirl = 1,
  refractStrength = 0.045,
  blurStrength = 0,
  chromatic = 0.0,
  fresnelIntensity = 0,
  borderMargin = 72,
  surfaceTone,
  effect = true,
  className = "",
  ...rest
}: LiquidGlassSurfaceProps) {
  void surfaceTone;
  const resolvedTheme = useResolvedTheme();
  const localRef = useRef<HTMLElement | null>(null);

  const mergedRef = useCallback(
    (node: HTMLElement | null) => {
      localRef.current = node;
      forwardRefValue(containerRef, node);
    },
    [containerRef],
  );

  const params = useMemo(
    () => ({
      velocityDissipation,
      densityDissipation,
      vorticity,
      spill,
      linger,
      swirl,
      refractStrength,
      blurStrength,
      chromatic,
      fresnelIntensity,
      borderMargin,
    }),
    [
      velocityDissipation,
      densityDissipation,
      vorticity,
      spill,
      linger,
      swirl,
      refractStrength,
      blurStrength,
      chromatic,
      fresnelIntensity,
      borderMargin,
    ],
  );

  const rootClassName = `${className.replace(/\boverflow-hidden\b/g, "").replace(/\s+/g, " ").trim()} overflow-visible [&>:first-child]:rounded-t-[inherit] [&>:nth-last-child(2)]:rounded-b-[inherit]`;

  const overlayCanvas = effect && (
    <LiquidGlassSurfaceCanvas
      containerRef={localRef}
      params={params}
      resolvedTheme={resolvedTheme}
      captureKey={captureKey}
      settleDelays={settleDelays}
    />
  );

  if (as === "article") {
    return (
      <article ref={mergedRef} className={rootClassName} {...rest}>
        {children}
        {overlayCanvas}
      </article>
    );
  }

  if (as === "aside") {
    return (
      <aside ref={mergedRef} className={rootClassName} {...rest}>
        {children}
        {overlayCanvas}
      </aside>
    );
  }

  if (as === "section") {
    return (
      <section ref={mergedRef} className={rootClassName} {...rest}>
        {children}
        {overlayCanvas}
      </section>
    );
  }

  return (
    <div ref={mergedRef} className={rootClassName} {...rest}>
      {children}
      {overlayCanvas}
    </div>
  );
}

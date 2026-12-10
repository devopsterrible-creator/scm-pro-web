"use client";

import { useState, useSyncExternalStore } from "react";

/**
 * Modo "compacto": móvil y tablet. Pantallas de hasta 1024px de ancho O
 * dispositivos táctiles sin hover (cubre iPad Pro y tablets en horizontal).
 * La misma consulta vive en src/app/globals.css (bloque "HERO COMPACTO").
 */
export const COMPACT_QUERY = "(max-width: 1024px), (hover: none) and (pointer: coarse)";

const subscribe = (onChange: () => void) => {
  const mq = window.matchMedia(COMPACT_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
};

/**
 * `true` en móvil/tablet, `false` en escritorio, `null` mientras se hidrata
 * (el HTML estático no sabe qué pantalla lo abrirá). Se actualiza al rotar
 * el dispositivo o cambiar el tamaño de la ventana.
 */
export function useCompactViewport(): boolean | null {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(COMPACT_QUERY).matches,
    () => null,
  );
}

/**
 * Primer valor conocido de `useCompactViewport`, fijo para toda la visita.
 * Sirve para decidir el tipo de animación de entrada (al montar o al entrar en
 * pantalla) sin que una rotación posterior vuelva a ocultar lo ya mostrado.
 */
export function useInitialCompact(): boolean | null {
  const live = useCompactViewport();
  const [locked, setLocked] = useState<boolean | null>(null);
  if (locked === null && live !== null) setLocked(live);
  return locked ?? live;
}

/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  AJUSTES DE EFECTOS VISUALES
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * Valores "de diseño" de los efectos animados, reunidos en un solo lugar para
 * ajustarlos sin leer el código WebGL. Todos se desactivan solos con
 * `prefers-reduced-motion: reduce` y en pantallas táctiles (salvo el blur).
 */

/** Estela de cristal líquido que sigue al cursor (`src/components/effects/LiquidGlassCursor.tsx`). */
export const trail = {
  /** Paleta galáctica (hex): [rojo profundo, carmesí, magenta, fucsia nebular]. */
  colors: {
    dark: ["#7a0918", "#e11d48", "#c026d3", "#e879f9"],
    /** En tema claro, los mismos tonos más profundos para no lavarse sobre fondo claro. */
    light: ["#7a0918", "#be123c", "#a21caf", "#db2777"],
  },
  /** Multiplicador de la opacidad final (1 = calibración original; 0.93 = −7 %). */
  alpha: 0.93,
  /**
   * Opacidad de la estela en Modo Claro (en oscuro es 0.62). Antes era 0.95 y,
   * junto con el tono oscuro de la rampa, dejaba una sombra gris sobre fondo
   * claro. Más bajo = rastro más vaporoso. Rango útil: 0.35–0.7.
   */
  lightOpacity: 0.5,
  /** Activación gradual: px de movimiento continuo para empezar / llegar al máximo. */
  sustainStart: 60,
  sustainFull: 280,
  /** Pausa (ms) que corta la racha de movimiento continuo. */
  sustainGap: 220,
  /** Capa (z-index): sobre contenido (≤ 20), bajo el dock (40) y el navbar (50). */
  zIndex: 25,
} as const;

/** Desenfoque de movimiento al hacer scroll rápido (`src/components/effects/ScrollMotionBlur.tsx`). */
export const motionBlur = {
  /** Velocidad (px/ms) bajo la cual no hay desenfoque: el scroll normal queda nítido. */
  threshold: 0.7,
  /** px de desenfoque por cada px/ms sobre el umbral. */
  gain: 0.9,
  /** Tope del desenfoque, en px. */
  max: 2.6,
  /** Amortiguación por frame de 60 fps: sube rápido, baja suave. */
  rise: 0.35,
  fall: 0.14,
} as const;

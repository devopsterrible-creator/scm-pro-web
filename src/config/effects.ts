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

/**
 * Desenfoque de movimiento al hacer scroll (`src/components/effects/ScrollMotionBlur.tsx`).
 *
 * Solo lo recibe el CONTENIDO que se desplaza (`[data-motion-blur]`: Hero +
 * Proyectos y el pie). El fondo (partículas, isotipo), el navbar, la barra de
 * contacto y el botón "Ver" quedan fuera y siempre nítidos.
 *
 * Curva: 0 bajo `deadZone`, sube en línea recta y llega al máximo en `full`.
 * Velocidades en px/ms (1 px/ms = 1000 px/s). Referencias medidas: lectura con
 * rueda o arrastre ≈ 0,2–0,5 · un "tick" de rueda ≈ 0,7–1,2 · deslizón rápido 3–12.
 */
export const motionBlur = {
  /** Bajo esta velocidad no hay desenfoque (lectura). Antes: 0,7. */
  deadZone: 0.5,
  /** Velocidad a la que se alcanza el máximo (un deslizón rápido). */
  full: 3,
  /** Máximo con desenfoque VERTICAL (filtro SVG). Antes: 2,6 isotrópico. */
  maxDesktop: 10,
  maxCompact: 8,
  /** Máximo con el respaldo isotrópico `blur()` (Safari/iOS): ensucia más el texto. */
  maxIsoDesktop: 6,
  maxIsoCompact: 5,
  /** Constantes de tiempo (ms): sube rápido y baja aún más rápido; al frenar,
   *  el texto vuelve a nitidez en ~200ms (3 × fallMs + la latencia de la velocidad)
   *  y queda en `filter: none`. */
  riseMs: 45,
  fallMs: 55,
  /** Cuantizado del desenfoque (px): no se reescribe el estilo si no cambió. */
  step: 0.5,
} as const;

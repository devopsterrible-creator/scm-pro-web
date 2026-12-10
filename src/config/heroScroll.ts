/**
 * Recorrido Hero → Proyectos en ESCRITORIO (> 1024px con mouse/trackpad).
 * Móvil y tablet (modo compacto) no usan estos valores.
 *
 * Medido antes del ajuste (1440×900): el texto se apagaba al 40 % del Hero
 * mientras seguía en pantalla y sobre las cards había 443px de espacio (vacío
 * del Hero + padding de Proyectos), así que quedaban ~300px de scroll con la
 * mayor parte de la pantalla sin contenido. Estos valores acortan esa distancia
 * y retrasan el desvanecido; la coreografía (subida + desvanecido del texto,
 * núcleo anclado, inversión del isotipo bajo Proyectos) es la misma.
 */
export const heroDesktop = {
  /**
   * Punto de entrada de Proyectos: px BAJO el borde inferior de la pantalla en
   * que queda su primer elemento (fila 01/06 + flechas) con scroll = 0. Debe ser
   * > 0 para que en la primera pantalla no asome nada de Proyectos. El alto del
   * Hero sale de aquí: 100svh − projectsTopPadding + entryOffset.
   * (Versión anterior: alto fijo 100svh − 112px, la fila asomaba 64px.)
   */
  entryOffset: 24,
  /**
   * Alto mínimo del Hero en pantallas bajas: su contenido (padding 112 + columnas)
   * llega a ~750px en anchos cercanos a 1024. Igual al valor original (800).
   */
  minHeight: 800,
  /** Padding inferior del Hero. Antes: 112 (lg:pb-28). */
  bottomPadding: 0,
  /** Padding superior de Proyectos (espacio sobre la fila 01/06). Antes: 96 (pt-24). */
  projectsTopPadding: 48,
  /**
   * Desvanecido del texto, como fracción del recorrido del Hero (0 = arriba,
   * 1 = el Hero salió de pantalla). Antes: empezaba en 0 y terminaba en 0,4.
   */
  fadeStart: 0.15,
  fadeEnd: 0.55,
  /** px extra que suben las columnas durante el recorrido (efecto de profundidad). */
  lift: 160,
} as const;

/** Variables CSS que usa globals.css (bloque "HERO ESCRITORIO"). */
export const heroDesktopCssVars = {
  "--hero-desk-entry": `${heroDesktop.entryOffset}px`,
  "--hero-desk-min": `${heroDesktop.minHeight}px`,
  "--hero-desk-pb": `${heroDesktop.bottomPadding}px`,
  "--projects-desk-pt": `${heroDesktop.projectsTopPadding}px`,
} as React.CSSProperties;

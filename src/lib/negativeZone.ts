/**
 * "Zona negativa": los lienzos WebGL de fondo (núcleo/anillos y partículas rojas)
 * pintan en NEGATIVO cromático lo que queda detrás de la galería de Proyectos.
 *
 * Se resuelve en cada shader de fragmento comparando gl_FragCoord.y con el borde
 * superior del elemento marcado con `data-negative-zone`, así solo se invierten
 * los objetos dibujados (rojos → cian, azules → ámbar, tinta → blanco) y el
 * fondo claro/oscuro del tema (que el lienzo deja transparente) queda intacto.
 */
export const NEGATIVE_ZONE_SELECTOR = "[data-negative-zone]";
/** Transición suave en el borde superior de la zona, en px CSS. */
export const NEGATIVE_RAMP_CSS = 96;

export const NEGATIVE_GLSL = /* glsl */ `
uniform float uNegLine;  // borde superior de la zona, en px del canvas medidos desde abajo
uniform float uNegRamp;  // ancho de la transición, en px del canvas
float negAmount(){ return 1.0 - smoothstep(uNegLine - uNegRamp, uNegLine, gl_FragCoord.y); }
vec3 negate(vec3 c, float k){ return mix(c, vec3(1.0) - clamp(c, 0.0, 1.0), k); }
`;

/**
 * Línea de la zona para un canvas: [línea, rampa] en px del canvas (origen abajo,
 * como gl_FragCoord). Si la zona no existe o está por debajo del canvas, la
 * línea queda negativa y nada se invierte.
 */
let cachedZone: Element | null = null;

/** El elemento de la zona se busca una sola vez (y de nuevo solo si sale del DOM). */
function zoneElement(): Element | null {
  if (!cachedZone || !cachedZone.isConnected) cachedZone = document.querySelector(NEGATIVE_ZONE_SELECTOR);
  return cachedZone;
}

export function negativeLine(canvas: HTMLCanvasElement): [number, number] {
  const zone = zoneElement();
  const cb = canvas.getBoundingClientRect();
  if (!zone || cb.height <= 0) return [-1e6, 1];
  const scale = canvas.height / cb.height;
  const top = zone.getBoundingClientRect().top;
  return [(cb.bottom - top) * scale, NEGATIVE_RAMP_CSS * scale];
}

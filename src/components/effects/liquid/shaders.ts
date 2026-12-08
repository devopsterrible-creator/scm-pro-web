/**
 * Shaders GLSL ES 3.00 del LiquidEngine (núcleo + anillos orbitales + arcos).
 *
 * Espacios de coordenadas:
 *  - "logo-uv": [0,1]² sobre el rectángulo del isotipo (núcleo), Y hacia abajo.
 *  - Textura de rastro (trail): cubre logo-uv ∈ [-0.5, 1.5]², t = (p + 0.5) / 2.
 *
 * Partículas (textura uHome, w = tipo):
 *  - 1 Núcleo: (hx, hy, rnd, 1)  → píxel del isotipo.
 *  - 2 Anillo: (θ, índice, rnd, 2) → punto de una órbita 3D (rotación X·Y·Z + perspectiva).
 *  - 3 Arco:   (t, índice, rnd, 3) → punto de un micro-arco eléctrico intermitente.
 * El estado guarda el DESPLAZAMIENTO respecto al hogar (offset.xy, vel.xy).
 *
 * La textura del isotipo está en alfa PREMULTIPLICADO (los píxeles transparentes
 * del PNG son negros y ensuciarían los bordes al interpolar).
 */

import { NEGATIVE_GLSL } from "@/lib/negativeZone";

const NOISE = /* glsl */ `
vec3 permute(vec3 x){ return mod(((x * 34.0) + 1.0) * x, 289.0); }
float snoise(vec2 v){
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod(i, 289.0);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m; m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x = a0.x * x0.x + h.x * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}
`;

/** Órbitas, chispa única por anillo y micro-arcos eléctricos. */
const ORBIT = /* glsl */ `
uniform mat3 uRing[3];
uniform vec3 uRingR;     // radio de cada anillo (en alturas del núcleo)
uniform float uPersp;    // distancia focal de la perspectiva
uniform float uAspect;   // ancho/alto del núcleo
uniform vec3 uSpark;     // ángulo de la chispa de cada anillo
uniform float uFlow;     // multiplicador del flujo de energía (scroll); <0 = sentido inverso
uniform float uTime;

float hash11(float n){ return fract(sin(n) * 43758.5453123); }
float vnoise(float x){ float i = floor(x); float f = fract(x); return mix(hash11(i), hash11(i + 1.0), f * f * (3.0 - 2.0 * f)); }
float wrapPi(float a){ return mod(a + 3.14159265, 6.2831853) - 3.14159265; }

vec4 project(int i, float theta, float rScale){
  float r = uRingR[i] * rScale;
  vec3 P = uRing[i] * vec3(cos(theta) * r, sin(theta) * r, 0.0);
  float s = uPersp / (uPersp - P.z);
  return vec4(0.5 + P.x * s / uAspect, 0.5 + P.y * s, P.z / r, s);
}

// Parámetros de un micro-arco: cada arco vive en "épocas" cortas y aleatorias.
struct Arc { float on; float life; float seed; };
Arc arcOf(float k){
  float len = 0.38 + hash11(k * 3.1) * 0.34;
  float tt = uTime + k * 0.37;
  float e = floor(tt / len);
  Arc a;
  a.seed = k * 17.3 + e * 3.17;
  a.on = step(0.64, hash11(a.seed));            // ~36 % del tiempo activo
  a.life = fract(tt / len);
  return a;
}

// xy = posición en logo-uv, z = profundidad (>0 delante del núcleo), w = escala de perspectiva
vec4 homeOf(vec4 h){
  if (h.w < 1.5) return vec4(h.xy, 0.0, 1.0);
  if (h.w < 2.5) return project(int(h.y + 0.5), h.x, 1.0);
  // Micro-arco: trazo dentado que se re-sortea ~30 veces por segundo.
  Arc a = arcOf(h.y);
  float span = 0.1 + hash11(a.seed + 3.0) * 0.16;   // arcos cortos (chasquidos)
  float ang = hash11(a.seed + 2.0) * 6.2831853 + (h.x - 0.5) * span;
  float flick = floor(uTime * 30.0);
  float env = sin(3.14159 * h.x);
  // Quiebre principal + temblor fino de alta frecuencia.
  float j = ((vnoise(h.x * 6.0 + flick * 13.1 + a.seed) - 0.5) * 2.0
          + (hash11(h.x * 97.0 + flick) - 0.5) * 0.6) * env;
  if (hash11(a.seed + 1.0) < 0.5) {
    int ri = int(min(hash11(a.seed + 4.0) * 3.0, 2.0));
    return project(ri, ang, 1.0 + j * 0.035);      // sobre un anillo
  }
  float r = 0.53 * (1.0 + j * 0.04);               // ceñido al contorno del núcleo
  return vec4(0.5 + cos(ang) * r / uAspect, 0.5 + sin(ang) * r, 0.5, 1.0);
}

// Cabeza brillante + estela exponencial detrás del sentido de avance.
float sparkGlow(float theta, float head, float dir){
  float d = wrapPi(theta - head) * dir;
  return d > 0.0 ? exp(-d * d / 0.0018) : exp(d / 0.42);
}

/** Energía luminosa de la partícula (chispa del anillo o arco), 0 en el núcleo. */
float energyOf(vec4 h){
  if (h.w < 1.5) return 0.0;
  if (h.w < 2.5) {
    int ri = int(h.y + 0.5);
    float dir = ri == 1 ? -1.0 : 1.0;                 // sentido de avance de cada anillo
    // Si el scroll invierte el flujo, la estela queda detrás del nuevo sentido.
    return sparkGlow(h.x, uSpark[ri], dir * (uFlow < 0.0 ? -1.0 : 1.0));
  }
  Arc a = arcOf(h.y);
  float flicker = 0.55 + 0.45 * hash11(floor(uTime * 40.0) + h.y * 7.0);
  return a.on * sin(3.14159 * a.life) * sin(3.14159 * h.x) * flicker;
}
`;

/** Color del isotipo: des-premultiplica y lleva los blancos a la tinta del tema. */
const LOGO_COLOR = /* glsl */ `
uniform vec3 uInk;
uniform float uRecolor;
float whiteness(vec3 rgb){ return clamp((min(rgb.r, min(rgb.g, rgb.b)) - 0.235) / 0.765, 0.0, 1.0); }
vec3 logoColor(vec4 pm){
  vec3 rgb = pm.rgb / max(pm.a, 1e-4);
  return mix(rgb, uInk, whiteness(rgb) * uRecolor);
}
`;

/** Triángulo a pantalla completa para los pases de simulación. */
export const FULLSCREEN_VS = /* glsl */ `#version 300 es
const vec2 P[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
void main(){ gl_Position = vec4(P[gl_VertexID], 0.0, 1.0); }
`;

/** Rastro del cursor: decae con el tiempo y acumula un trazo gaussiano A→B. */
export const TRAIL_FS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uPrev;
uniform vec2 uRes;
uniform vec2 uA;
uniform vec2 uB;
uniform float uDecay;
uniform float uRadius;
uniform float uStrength;
uniform float uAspect;
out vec4 o;
float segDist(vec2 p, vec2 a, vec2 b){
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h);
}
void main(){
  vec2 t = gl_FragCoord.xy / uRes;
  vec2 p = t * 2.0 - 0.5;
  float prev = texture(uPrev, t).r * uDecay;
  vec2 s = vec2(uAspect, 1.0);
  float d = segDist(p * s, uA * s, uB * s);
  float splat = exp(-(d * d) / (uRadius * uRadius)) * uStrength;
  o = vec4(min(prev + splat, 1.0), 0.0, 0.0, 1.0);
}
`;

/** Integración GPGPU: estado = (offset.xy, vel.xy) respecto al hogar. */
export const SIM_FS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uState;
uniform sampler2D uHome;
uniform sampler2D uTrail;
uniform float uDt;
uniform vec2 uMouse;
uniform vec2 uMouseVel;
uniform float uPointer;
out vec4 o;
${NOISE}
${ORBIT}
vec2 curl(vec2 p){
  const float e = 0.01;
  float a = snoise(p + vec2(0.0, e));
  float b = snoise(p - vec2(0.0, e));
  float c = snoise(p + vec2(e, 0.0));
  float d = snoise(p - vec2(e, 0.0));
  return vec2(a - b, -(c - d)) / (2.0 * e);
}
void main(){
  ivec2 id = ivec2(gl_FragCoord.xy);
  vec4 s = texelFetch(uState, id, 0);
  vec4 h = texelFetch(uHome, id, 0);
  if (h.w < 0.5) { o = s; return; }

  vec2 home = homeOf(h).xy;
  vec2 off = s.xy;
  vec2 v = s.zw;
  vec2 p = home + off;
  float heat = max(texture(uTrail, (p + 0.5) * 0.5).r, texture(uTrail, (home + 0.5) * 0.5).r);
  vec2 sc = vec2(uAspect, 1.0);

  // Resorte hacia el hogar: se relaja mientras el rastro está "caliente".
  vec2 acc = -off * mix(28.0, 0.9, heat);

  // Flujo líquido (curl noise), libre de divergencia.
  vec2 c = curl(p * sc * 2.4 + vec2(h.z * 0.35, uTime * 0.11));
  c.x /= uAspect;
  acc += c * heat * 0.58;

  // Empuje radial + arrastre del cursor.
  vec2 d = (p - uMouse) * sc;
  float r2 = dot(d, d);
  float f = exp(-r2 / 0.011) * uPointer;
  vec2 dir = d / max(sqrt(r2), 1e-4);
  dir.x /= uAspect;
  acc += dir * f * 2.6 + uMouseVel * f * 1.4;

  // Chispas y arcos estallan: impulso aleatorio donde los alcanza el rastro.
  float energy = energyOf(h);
  if (energy > 0.01) {
    float tick = floor(uTime * 24.0);
    vec2 rnd = vec2(hash11(h.z * 91.7 + tick), hash11(h.z * 57.3 + tick + 3.1)) - 0.5;
    acc += rnd * energy * smoothstep(0.08, 0.5, heat) * 14.0;
  }

  float damp = mix(9.5, 2.6, heat);
  v = (v + acc * uDt) * exp(-damp * uDt);
  off += v * uDt;
  o = vec4(off, v);
}
`;

/** Pase de imagen (sombra/halo o núcleo nítido). */
export const IMAGE_VS = /* glsl */ `#version 300 es
uniform vec4 uRect;
uniform vec2 uRes;
out vec2 vUv;
const vec2 Q[4] = vec2[4](vec2(0.0, 0.0), vec2(1.0, 0.0), vec2(0.0, 1.0), vec2(1.0, 1.0));
void main(){
  vec2 uv = Q[gl_VertexID];
  vUv = uv;
  vec2 c = (uRect.xy + uv * uRect.zw) / uRes * 2.0 - 1.0;
  gl_Position = vec4(c.x, -c.y, 0.0, 1.0);
}
`;

export const IMAGE_FS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uLogo;
uniform sampler2D uTrail;
uniform float uIntro;
uniform float uTime;
uniform int uMode;          // 0 = sombra/halo, 1 = núcleo
uniform float uShadowScale; // el quad de sombra es más grande que el núcleo
uniform vec2 uShadowOff;
uniform vec4 uShadow;       // color + alfa de la sombra/halo
uniform vec3 uBrand;        // rojo de marca del isotipo
uniform float uPulse;       // posición del pulso a lo largo del rayo (fuera de [−.3,1.3] = apagado)
uniform vec3 uPulseCol;
in vec2 vUv;
out vec4 o;
${NOISE}
${LOGO_COLOR}
${NEGATIVE_GLSL}

float dissolveAt(vec2 uv){
  float heat = texture(uTrail, (uv + 0.5) * 0.5).r;
  float n = snoise(uv * 14.0 + vec2(0.0, uTime * 0.25)) * 0.5 + 0.5;
  return smoothstep(0.06, 0.38, heat + (n - 0.5) * 0.22);
}

// Re-afilado tipo SDF: umbral en 0.5 con ancho = 1 píxel de pantalla.
float crisp(float x){
  float w = max(fwidth(x) * 0.75, 1e-3);
  return smoothstep(0.5 - w, 0.5 + w, x);
}

void main(){
  float intro = smoothstep(0.55, 1.0, uIntro);

  float neg = negAmount();
  if (uMode == 0) {
    // Desenfoque de 13 muestras sobre un mip medio; fuera de la imagen = transparente
    // (evita que el clamp repita los bordes del PNG y forme franjas).
    vec2 uv = (vUv - 0.5) * uShadowScale + 0.5 - uShadowOff;
    float a = 0.0;
    float wsum = 0.0;
    for (int i = 0; i < 13; i++) {
      float fi = float(i);
      float ang = fi * 2.39996;                      // ángulo áureo
      float rad = 0.085 * sqrt(fi / 12.0);
      vec2 q = uv + vec2(cos(ang), sin(ang)) * rad;
      float inside = step(0.0, q.x) * step(0.0, q.y) * step(q.x, 1.0) * step(q.y, 1.0);
      float w = 1.0 - 0.5 * fi / 12.0;
      a += textureLod(uLogo, q, 2.5).a * inside * w;
      wsum += w;
    }
    a = a / wsum * uShadow.a * intro * (1.0 - dissolveAt(uv));
    o = vec4(negate(uShadow.rgb, neg) * a, a);
    return;
  }

  vec4 pm = texture(uLogo, vUv);
  float alpha = crisp(pm.a);
  vec3 rgb = pm.rgb / max(pm.a, 1e-4);
  float white = crisp(whiteness(rgb));
  // El isotipo es bicolor: rojo de marca + blanco (o tinta en tema claro).
  vec3 col = mix(uBrand, mix(vec3(1.0), uInk, uRecolor), white);

  // Pulso de energía que recorre el rayo central (diagonal arriba-derecha → abajo-izquierda).
  vec2 A = vec2(0.70, 0.06);
  vec2 B = vec2(0.27, 0.94);
  vec2 ab = B - A;
  float s = dot(vUv - A, ab) / dot(ab, ab);
  float dist = length(vUv - (A + ab * clamp(s, 0.0, 1.0)));
  float near = exp(-(dist * dist) / 0.010);
  float ps = (s - uPulse) / 0.09;
  float pulse = exp(-ps * ps) * near;
  float glow = pulse * (0.35 + 0.65 * white);

  float dis = dissolveAt(vUv);
  float a = alpha * (1.0 - dis) * intro;
  // Luz aditiva: suma color sin aumentar la opacidad.
  vec3 emit = negate(mix(uPulseCol, vec3(1.0), 0.35), neg) * glow * (1.0 - dis) * intro * alpha;
  o = vec4(negate(col, neg) * a + emit, a);
}
`;

/**
 * Pase de partículas. uLayer: 0 = mitad trasera de anillos y arcos (antes del núcleo),
 * 1 = partículas del núcleo + mitad delantera (después del núcleo).
 */
export const PARTICLE_VS = /* glsl */ `#version 300 es
precision highp float;
uniform sampler2D uState;
uniform sampler2D uHome;
uniform sampler2D uTrail;
uniform sampler2D uLogo;
uniform int uCols;
uniform int uLayer;
uniform vec4 uRect;
uniform vec2 uRes;
uniform float uPointSize;
uniform float uRingPoint;
uniform float uIntro;
uniform vec4 uLine;      // color + alfa base de la vía de los anillos
uniform vec3 uSparkCol;
uniform vec3 uArcCol;
uniform float uAdditive; // 1 = la energía suma luz (tema oscuro)
out vec4 vColor;
out float vGlow;
out float vAdd;
${ORBIT}
${LOGO_COLOR}
void hide(){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vColor = vec4(0.0); vGlow = 0.0; vAdd = 0.0; }
void main(){
  ivec2 id = ivec2(gl_VertexID % uCols, gl_VertexID / uCols);
  vec4 h = texelFetch(uHome, id, 0);
  if (h.w < 0.5) { hide(); return; }
  bool core = h.w < 1.5;
  bool arc = h.w > 2.5;
  vec4 H = homeOf(h);
  if (uLayer == 0 && (core || H.z >= 0.0)) { hide(); return; }
  if (uLayer == 1 && !core && H.z < 0.0) { hide(); return; }

  vec4 s = texelFetch(uState, id, 0);
  vec2 p = H.xy + s.xy;
  float heat = texture(uTrail, (H.xy + 0.5) * 0.5).r;
  float disp = length(s.xy);
  float size;

  if (core) {
    float vis = max(smoothstep(0.05, 0.28, heat), smoothstep(0.002, 0.018, disp));
    vis = max(vis, 1.0 - smoothstep(0.55, 1.0, uIntro));
    vec4 pm = textureLod(uLogo, h.xy, 0.0);
    float a = pm.a * vis;
    if (a < 0.004) { hide(); return; }
    vColor = vec4(logoColor(pm), a);
    vGlow = 0.0;
    vAdd = 0.0;
    size = uPointSize * (0.85 + min(length(s.zw), 1.5) * 0.45 + h.z * 0.3);
  } else {
    // Energía (chispa del anillo o arco): se disuelve al dispersarse y chisporrotea con el rastro.
    float glow = energyOf(h);
    float hot = smoothstep(0.06, 0.4, heat);
    glow *= 1.0 - smoothstep(0.01, 0.08, disp) * 0.75;
    glow *= mix(1.0, 0.25 + 1.5 * hash11(floor(uTime * 30.0) + h.z * 173.0), hot);
    glow = clamp(glow, 0.0, 1.4);
    float depth = 0.5 + 0.5 * clamp(H.z, -1.0, 1.0);
    if (arc) {
      if (glow < 0.02) { hide(); return; }
      vColor = vec4(uArcCol, min(glow, 1.0));
      vGlow = min(glow, 1.0);
      vAdd = uAdditive;
      size = uRingPoint * H.w * (0.8 + glow * 1.6);
    } else {
      float lineA = uLine.a * mix(0.45, 1.0, depth) * (1.0 - hot * 0.35);
      vec3 col = mix(uLine.rgb, uSparkCol, min(glow, 1.0));
      vColor = vec4(col, max(lineA, min(glow, 1.0) * 0.95));
      vGlow = min(glow, 1.0);
      vAdd = uAdditive * vGlow;
      size = uRingPoint * H.w * (1.0 + glow * 2.4 + hot * 0.4);
    }
  }

  vec2 cc = (uRect.xy + p * uRect.zw) / uRes * 2.0 - 1.0;
  gl_Position = vec4(cc.x, -cc.y, 0.0, 1.0);
  gl_PointSize = size;
}
`;

export const PARTICLE_FS = /* glsl */ `#version 300 es
precision highp float;
in vec4 vColor;
in float vGlow;
in float vAdd;
out vec4 o;
${NEGATIVE_GLSL}
void main(){
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float d = dot(q, q);
  if (d > 1.0) discard;
  // Punto nítido para la vía; halo gaussiano suave para la energía.
  float falloff = mix(1.0 - smoothstep(0.45, 1.0, d), exp(-d * 3.2), vGlow);
  float a = vColor.a * falloff;
  // Alfa premultiplicado; con vAdd > 0 parte de la luz se suma (resplandor).
  o = vec4(negate(vColor.rgb, negAmount()) * a, a * (1.0 - vAdd * 0.85));
}
`;

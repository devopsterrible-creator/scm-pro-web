"use client";

import { useEffect, useRef } from "react";
import { getRafManager, type FrameTask } from "@/lib/rafManager";
import { sceneState } from "@/lib/sceneState";
import { scheduleGLInit, warmPrograms } from "@/lib/glWarmup";
import { trail } from "@/config/effects";

type Props = {
  colors?: string[];
  spill?: number;
  linger?: number;
  swirl?: number;
  aberration?: number;
  className?: string;
};

/*
 * Valores de diseño (paleta rojo/magenta, opacidad, activación gradual, capa):
 * se editan en src/config/effects.ts (`trail`), no aquí.
 */
const DEFAULT_COLORS: readonly string[] = trail.colors.dark;
const LIGHT_COLORS: readonly string[] = trail.colors.light;
const ALPHA_TRIM = trail.alpha;

/** SCM PRO: el tema efectivo (Claro / Oscuro / Sistema resuelto) vive en <html data-theme>. */
function isLightMode(): boolean {
  return document.documentElement.dataset.theme !== "dark";
}

/** Activación gradual: px CSS de movimiento continuo para empezar / llegar al máximo. */
const SUSTAIN_START = trail.sustainStart;
const SUSTAIN_FULL = trail.sustainFull;
/** Pausa (ms) que corta la racha de movimiento continuo. */
const SUSTAIN_GAP = trail.sustainGap;
const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const head = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
`;

const COPY = `${head}
uniform sampler2D uTexture;
void main() { o = texture(uTexture, vUv); }`;

const BLUR = `${head}
uniform sampler2D uTexture;
uniform vec2 uDelta;
void main() {
  vec4 c = texture(uTexture, vUv) * 0.1633;
  vec2 d = uDelta;
  c += (texture(uTexture, vUv - d) + texture(uTexture, vUv + d)) * 0.1531; d += uDelta;
  c += (texture(uTexture, vUv - d) + texture(uTexture, vUv + d)) * 0.12245; d += uDelta;
  c += (texture(uTexture, vUv - d) + texture(uTexture, vUv + d)) * 0.0918; d += uDelta;
  c += (texture(uTexture, vUv - d) + texture(uTexture, vUv + d)) * 0.051;
  o = c;
}`;

const PAINT = `${head}
uniform sampler2D uLow, uPrev;
uniform vec2 uTexel;
uniform vec4 uFrom, uTo;
uniform float uPush;
uniform vec3 uFade;
uniform vec2 uVel;
vec2 segment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return vec2(length(pa - ba * h), h);
}
void main() {
  vec2 s = segment(gl_FragCoord.xy, uFrom.xy, uTo.xy);
  vec2 rw = mix(uFrom.zw, uTo.zw, s.y);
  float d = (1.0 - smoothstep(-0.01, max(rw.x, 1e-4), s.x)) * step(1e-4, rw.x);
  vec2 push = (0.5 - texture(uLow, vUv).xy) * uPush;
  vec4 data = texture(uPrev, vUv + push * uTexel);
  data.xy -= 0.5;
  vec4 delta = (uFade.xxyz - 1.0) * data;
  delta += vec4(uVel * d, rw.yy * d);
  delta.zw = sign(delta.zw) * max(vec2(0.004), abs(delta.zw));
  data += delta;
  data.xy += 0.5;
  o = clamp(data, 0.0, 1.0);
}`;

const DISPLAY_TRAIL = `${head}
uniform sampler2D uPaint, uLow;
uniform vec2 uPaintTexel;
uniform float uDisp, uSeed, uTime, spill, still, uAlphaMult, uLightMode;
uniform vec3 c0, c1, c2, c3;

vec3 ramp(vec3 deep, vec3 light, float x) {
  vec3 c = mix(vec3(0.0), deep, smoothstep(0.08, 0.42, x));
  c = mix(c, light, smoothstep(0.42, 0.78, x));
  return mix(c, vec3(1.0), smoothstep(0.93, 1.0, x));
}

vec4 paint(vec2 uv) {
  if (still > 0.5) return vec4(0.5, 0.5, 0.0, 0.0);
  return texture(uPaint, uv);
}

float weightAt(vec2 p) { vec4 d = paint(p); return (d.z + d.w) * 0.5; }

vec3 scene(vec2 p) {
  vec2 q = p * vec2(4.2, 2.6);
  q += 0.5 * sin(q.yx * 1.1 + vec2(uTime * 0.16, -uTime * 0.12));
  q += 0.22 * sin(q.yx * 2.7 - uTime * 0.1);
  float phase = q.x * 2.6 + 1.7 * sin(q.y * 1.3 + q.x * 0.4);
  float v = 0.5 + 0.5 * sin(phase);
  float k = floor((phase - 1.5708) / 6.2832 + 0.5);
  float warm = mod(k, 2.0);
  float light = pow(v, 2.4);
  return mix(ramp(c0, c1, light), ramp(c2, c3, light), warm);
}

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  vec4 data = paint(vUv);
  float weight = (data.z + data.w) * 0.5;
  if (weight <= 0.004) {
    o = vec4(0.0);
    return;
  }
  float cover = smoothstep(0.004, 0.14, weight);
  vec2 vel = (0.5 - data.xy - 0.001) * 2.0 * weight;
  float bn = hash(gl_FragCoord.xy + uSeed);
  vec2 e = uPaintTexel * 2.5;
  vec2 g = vec2(
    weightAt(vUv + vec2(e.x, 0.0)) - weightAt(vUv - vec2(e.x, 0.0)),
    weightAt(vUv + vec2(0.0, e.y)) - weightAt(vUv - vec2(0.0, e.y))
  );
  vec3 n = normalize(vec3(-g * 10.0, 1.0));
  float body = smoothstep(0.0, 0.5, weight);
  vec2 refr = n.xy * 0.09 * body;

  vec4 soft = still > 0.5 ? vec4(0.5, 0.5, 0.0, 0.0) : texture(uLow, vUv);
  float softWeight = (soft.z + soft.w) * 0.5;
  float age = clamp(soft.z - soft.w, 0.0, 1.0);
  vec2 look = vUv * 0.3 + n.xy * 0.6 * body + (0.5 - soft.xy) * 2.2 + vec2(0.9, -0.5) * softWeight + vec2(age * 1.8, age * 0.45);

  vec2 velocity = vel * 6.0 * uPaintTexel;
  vec2 p = look + bn * velocity;
  vec2 disp = (refr * uDisp * 4.0 + velocity * uDisp * 2.0 + n.xy * uDisp * 0.04) * mix(0.2, 1.0, body);
  vec3 col = vec3(0.0);
  for (int i = 0; i < 9; i++) {
    vec2 q = p + velocity * 2.0 * float(i);
    col.r += scene(q + disp).r;
    col.g += scene(q).g;
    col.b += scene(q - disp).b;
  }
  col /= 9.0;

  // Nearly clear glass interior (alpha <= 0.04) + thin iridescent Fresnel rim (alpha <= 0.24)
  float fres = pow(1.0 - n.z, 2.5);
  float interiorAlpha = weight * 0.036;
  vec3 rimCol = col * fres * 1.85;
  float shimmer = 0.5 + 0.5 * sin((vel.x + vel.y) * 36.0 + bn * 0.5);
  rimCol += mix(vec3(0.957, 0.247, 0.369), vec3(0.91, 0.475, 0.976), shimmer) * fres * max(abs(vel.x), abs(vel.y)) * 0.08;
  float spec = pow(max(dot(n, normalize(vec3(-0.45, 0.6, 0.9))), 0.0), 32.0);
  vec3 specCol = mix(vec3(1.0, 0.9, 0.94), vec3(0.745, 0.071, 0.235), uLightMode);
  rimCol += specCol * spec * (0.16 + fres * 1.25) * body;
  rimCol = max(rimCol, 0.0);

  float rimScale = clamp(spill * 3.0, 0.25, 1.0);
  float show = smoothstep(0.02, 0.42, weight);
  vec3 finalRgb = rimCol * cover * show;
  float rimEnergy = max(max(rimCol.r, rimCol.g), rimCol.b);

  // ── MODO CLARO: por qué se veía una "sombra" gris y cómo se evita ──────────
  // 1) La rampa de color parte de NEGRO (ramp → vec3(0.0)) y finalRgb se
  //    multiplica otra vez por cover * show: en bordes y zonas tenues el color
  //    queda casi negro. En oscuro eso es invisible; sobre fondo claro, un
  //    color oscuro con alfa se lee como mancha gris.
  // 2) El interior del cristal (interiorAlpha * spill) suma alfa aunque su
  //    color sea oscuro: velo gris uniforme dentro de la estela.
  // 3) En claro el alfa era MAYOR que en oscuro (tope 0.42 vs 0.24 y
  //    multiplicador 0.95 vs 0.62): la estela pesaba más justo donde más ensucia.
  // Solución (solo con uLightMode = 1):
  //  - Color = tono puro de la paleta (se normaliza por su canal más brillante):
  //    se conserva el rojo/magenta pero se elimina el componente negro/gris.
  //  - Sin alfa de interior; las zonas oscuras de la rampa se vuelven
  //    transparentes (alfa × energía del color) en vez de grises.
  //  - Tope de alfa más bajo; la opacidad general la fija trail.lightOpacity
  //    (src/config/effects.ts).
  vec3 lightRgb = rimCol / max(rimEnergy, 0.001);
  vec3 color = mix(finalRgb, lightRgb, uLightMode);
  float interior = interiorAlpha * spill * (1.0 - uLightMode);
  float maxAlpha = mix(0.24, 0.16, uLightMode);
  float a = clamp((interior + (fres * 0.36 + rimEnergy * 0.24) * rimScale) * cover * show, 0.0, maxAlpha);
  a *= mix(1.0, smoothstep(0.04, 0.5, rimEnergy), uLightMode);
  a *= mix(0.90 * 0.90, 1.0, uLightMode) * uAlphaMult;
  o = vec4(color * a, a);
}`;

interface FBO {
  texture: WebGLTexture;
  framebuffer: WebGLFramebuffer;
  width: number;
  height: number;
}

interface DoubleFBO {
  read: FBO;
  write: FBO;
  swap: () => void;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, "");
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) / 255,
      parseInt(clean[1] + clean[1], 16) / 255,
      parseInt(clean[2] + clean[2], 16) / 255,
    ];
  }
  if (clean.length === 6) {
    return [
      parseInt(clean.slice(0, 2), 16) / 255,
      parseInt(clean.slice(2, 4), 16) / 255,
      parseInt(clean.slice(4, 6), 16) / 255,
    ];
  }
  return [0, 0.898, 1];
}

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const prog = gl.createProgram();
  if (!prog) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

function createFBO(gl: WebGL2RenderingContext, width: number, height: number): FBO | null {
  const texture = gl.createTexture();
  const framebuffer = gl.createFramebuffer();
  if (!texture || !framebuffer) {
    if (texture) gl.deleteTexture(texture);
    if (framebuffer) gl.deleteFramebuffer(framebuffer);
    return null;
  }

  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  gl.viewport(0, 0, width, height);
  gl.clearColor(0.5, 0.5, 0.0, 0.0);
  gl.clear(gl.COLOR_BUFFER_BIT);

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, null);
  return { texture, framebuffer, width, height };
}

function createDoubleFBO(gl: WebGL2RenderingContext, width: number, height: number): DoubleFBO | null {
  const fbo1 = createFBO(gl, width, height);
  const fbo2 = createFBO(gl, width, height);
  if (!fbo1 || !fbo2) {
    if (fbo1) {
      gl.deleteTexture(fbo1.texture);
      gl.deleteFramebuffer(fbo1.framebuffer);
    }
    if (fbo2) {
      gl.deleteTexture(fbo2.texture);
      gl.deleteFramebuffer(fbo2.framebuffer);
    }
    return null;
  }
  return {
    read: fbo1,
    write: fbo2,
    swap() {
      const tmp = this.read;
      this.read = this.write;
      this.write = tmp;
    },
  };
}

/**
 * Full-viewport WebGL2 translucent Fresnel liquid glass cursor (`fixed inset-0 z-[25] pointer-events-none`).
 * Calibrated with spill=0.16, swirl=1, linger=1, aberration=50; keeps all headlines and surfaces 100% crisp.
 *
 * SCM PRO: z 25 = sobre contenido, textos y tarjetas (≤ 20) y bajo el dock (40) y el navbar (50).
 * Sin aro ni lente fija en el puntero: solo estela; su fuerza crece con movimiento sostenido.
 */
export default function LiquidGlassCursor({
  colors = DEFAULT_COLORS as string[],
  spill = 0.16,
  linger = 1,
  swirl = 1,
  aberration = 50,
  className = "",
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const colorsKey = colors.join(",");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (coarse || reduced) return;

    const mountCanvas = canvasRef.current;
    if (!mountCanvas) return;

    // Pre-warm once at load (first staggered slot), never on scroll.
    let teardown: (() => void) | undefined;
    const cancelInit = scheduleGLInit(() => {
      teardown = setup(mountCanvas);
    });
    return () => {
      cancelInit();
      teardown?.();
    };

    function setup(canvas: HTMLCanvasElement): (() => void) | undefined {
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
    });
    if (!gl) return;

    const progCopy = createProgram(gl, VERT, COPY);
    const progBlur = createProgram(gl, VERT, BLUR);
    const progPaint = createProgram(gl, VERT, PAINT);
    const progDisplay = createProgram(gl, VERT, DISPLAY_TRAIL);
    if (!progCopy || !progBlur || !progPaint || !progDisplay) {
      if (progCopy) gl.deleteProgram(progCopy);
      if (progBlur) gl.deleteProgram(progBlur);
      if (progPaint) gl.deleteProgram(progPaint);
      if (progDisplay) gl.deleteProgram(progDisplay);
      return;
    }

    const vao = gl.createVertexArray();
    const quadBuf = gl.createBuffer();
    if (!vao || !quadBuf) {
      if (vao) gl.deleteVertexArray(vao);
      if (quadBuf) gl.deleteBuffer(quadBuf);
      gl.deleteProgram(progCopy);
      gl.deleteProgram(progBlur);
      gl.deleteProgram(progPaint);
      gl.deleteProgram(progDisplay);
      return;
    }

    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    const aPosCopy = gl.getAttribLocation(progCopy, "aPos");
    const aPosBlur = gl.getAttribLocation(progBlur, "aPos");
    const aPosPaint = gl.getAttribLocation(progPaint, "aPos");
    const aPosDisplay = gl.getAttribLocation(progDisplay, "aPos");
    const loc = Math.max(0, aPosCopy, aPosBlur, aPosPaint, aPosDisplay);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const copyLoc = {
      uTexture: gl.getUniformLocation(progCopy, "uTexture"),
    };
    const blurLoc = {
      uTexture: gl.getUniformLocation(progBlur, "uTexture"),
      uDelta: gl.getUniformLocation(progBlur, "uDelta"),
    };
    const paintLoc = {
      uLow: gl.getUniformLocation(progPaint, "uLow"),
      uPrev: gl.getUniformLocation(progPaint, "uPrev"),
      uTexel: gl.getUniformLocation(progPaint, "uTexel"),
      uFrom: gl.getUniformLocation(progPaint, "uFrom"),
      uTo: gl.getUniformLocation(progPaint, "uTo"),
      uPush: gl.getUniformLocation(progPaint, "uPush"),
      uFade: gl.getUniformLocation(progPaint, "uFade"),
      uVel: gl.getUniformLocation(progPaint, "uVel"),
    };
    const dispLoc = {
      uPaint: gl.getUniformLocation(progDisplay, "uPaint"),
      uLow: gl.getUniformLocation(progDisplay, "uLow"),
      uPaintTexel: gl.getUniformLocation(progDisplay, "uPaintTexel"),
      uDisp: gl.getUniformLocation(progDisplay, "uDisp"),
      uSeed: gl.getUniformLocation(progDisplay, "uSeed"),
      uTime: gl.getUniformLocation(progDisplay, "uTime"),
      spill: gl.getUniformLocation(progDisplay, "spill"),
      still: gl.getUniformLocation(progDisplay, "still"),
      uAlphaMult: gl.getUniformLocation(progDisplay, "uAlphaMult"),
      uLightMode: gl.getUniformLocation(progDisplay, "uLightMode"),
      c0: gl.getUniformLocation(progDisplay, "c0"),
      c1: gl.getUniformLocation(progDisplay, "c1"),
      c2: gl.getUniformLocation(progDisplay, "c2"),
      c3: gl.getUniformLocation(progDisplay, "c3"),
    };

    const palette = [0, 1, 2, 3].map((i) => parseHexRgb(colors[i % colors.length] ?? DEFAULT_COLORS[i]));
    const lightPalette = [0, 1, 2, 3].map((i) => parseHexRgb(LIGHT_COLORS[i]));

    let dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let curr: FBO | null = null;
    let prevT: FBO | null = null;
    let lowFBO: DoubleFBO | null = null;

    let hasPointer = false;
    let lastClientX = 0;
    let lastClientY = 0;
    let targetClientX = 0;
    let targetClientY = 0;
    let smoothClientX = 0;
    let smoothClientY = 0;
    let prevSmoothClientX = 0;
    let prevSmoothClientY = 0;
    let targetX = 0;
    let targetY = 0;
    let prevX = 0;
    let prevY = 0;
    let prevRadius = 0;
    let prevWeight = 0;
    let wakeIdx = 0;

    // Activación gradual (0 → 1) ante movimiento constante/creciente; se disipa al parar.
    let sustained = 0;
    let activation = 0;
    let lastMoveAt = 0;
    let actClock = 0;

    let activeUntil = 0;
    let needsClear = false;
    let frame = 0;
    let lastTime = performance.now();
    let rafTask: FrameTask | null = null;

    const destroyFBOs = () => {
      for (const f of [curr, prevT, lowFBO?.read, lowFBO?.write]) {
        if (!f) continue;
        gl.deleteTexture(f.texture);
        gl.deleteFramebuffer(f.framebuffer);
      }
      curr = null;
      prevT = null;
      lowFBO = null;
    };

    const initSize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      const W = Math.max(1, Math.floor(vw * dpr));
      const H = Math.max(1, Math.floor(vh * dpr));
      canvas.width = W;
      canvas.height = H;

      const pw = Math.max(1, Math.round(W / 4));
      const ph = Math.max(1, Math.round(H / 4));
      const lw = Math.max(1, Math.round(pw / 4));
      const lh = Math.max(1, Math.round(ph / 4));

      destroyFBOs();
      curr = createFBO(gl, pw, ph);
      prevT = createFBO(gl, pw, ph);
      lowFBO = createDoubleFBO(gl, lw, lh);
      hasPointer = false;
      prevRadius = 0;
      prevWeight = 0;
    };

    initSize();
    warmPrograms(gl, vao, [progCopy, progBlur, progPaint, progDisplay], null);

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || !curr || !prevT) return;
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      const now = performance.now();
      lastTime = now;
      rafTask?.wake();

      const cx = e.clientX * dpr;
      const cy = canvas.height - e.clientY * dpr;

      if (!hasPointer) {
        hasPointer = true;
        targetClientX = e.clientX;
        targetClientY = e.clientY;
        smoothClientX = prevSmoothClientX = e.clientX;
        smoothClientY = prevSmoothClientY = e.clientY;
        targetX = prevX = cx;
        targetY = prevY = cy;
        lastClientX = e.clientX;
        lastClientY = e.clientY;
        prevRadius = 0;
        prevWeight = 0;

        const fp = sceneState.fluidPointer;
        fp.active = true;
        fp.clientX = e.clientX;
        fp.clientY = e.clientY;
        fp.smoothX = e.clientX;
        fp.smoothY = e.clientY;
        fp.prevSmoothX = e.clientX;
        fp.prevSmoothY = e.clientY;
        fp.vx = 0;
        fp.vy = 0;
        fp.speed = 0;
        fp.lastMoveTime = now;
        return;
      }

      const rawDx = e.clientX - lastClientX;
      const rawDy = e.clientY - lastClientY;
      const dist = Math.hypot(rawDx, rawDy);
      sceneState.pointerSpeed = dist;

      // Racha de movimiento: se acumula mientras no haya pausas; una pausa la descuenta.
      const gap = lastMoveAt ? now - lastMoveAt : Infinity;
      lastMoveAt = now;
      if (gap > SUSTAIN_GAP) {
        const idle = Number.isFinite(gap) ? (gap - SUSTAIN_GAP) / 1000 : 10;
        sustained = Math.max(0, sustained - 600 * idle);
        activation *= Math.exp(-2.2 * idle);
      }
      sustained = Math.min(SUSTAIN_FULL * 1.5, sustained + dist);

      lastClientX = e.clientX;
      lastClientY = e.clientY;
      targetClientX = e.clientX;
      targetClientY = e.clientY;

      const fp = sceneState.fluidPointer;
      fp.active = true;
      fp.clientX = e.clientX;
      fp.clientY = e.clientY;
      fp.lastMoveTime = now;

      activeUntil = now + Math.max(2600, linger * 2000);

      if (dist < 0.5) return;

      // Feed live fluid normal wake to 3D background refraction pass
      const normDx = rawDx / vw;
      const normDy = -rawDy / vh;
      const speedNorm = Math.min(1, dist / 42);
      const wakeSlot = sceneState.fluidWake[wakeIdx];
      wakeIdx = (wakeIdx + 1) % sceneState.fluidWake.length;
      const invLen = 1 / Math.max(1e-4, Math.hypot(normDx, normDy));
      wakeSlot.x = e.clientX / vw;
      wakeSlot.y = 1.0 - e.clientY / vh;
      wakeSlot.nx = normDx * invLen;
      wakeSlot.ny = normDy * invLen;
      wakeSlot.strength = Math.min(1, 0.45 + speedNorm * 0.55);
    };

    const step = (dt: number, now: number) => {
      if (!curr || !prevT || !lowFBO) return;

      needsClear = true;
      gl.disable(gl.BLEND);
      gl.bindVertexArray(vao);

      const W = Math.max(1, canvas.width);
      const H = Math.max(1, canvas.height);
      const pw = curr.width;
      const ph = curr.height;
      const lw = lowFBO.read.width;
      const lh = lowFBO.read.height;

      const dx = hasPointer ? targetX - prevX : 0;
      const dy = hasPointer ? targetY - prevY : 0;
      const moved = Math.hypot(dx, dy);
      const radius = 48 * Math.min(moved / 95, 1) * activation;

      const decayStep = (dt * 60) / Math.max(0.3, linger);
      const velFade = Math.pow(0.945, decayStep);
      const slowFade = Math.pow(0.966, decayStep);
      const fastFade = Math.pow(0.932, decayStep);

      // 1. PAINT pass (quarter-res curr <- prevT)
      gl.useProgram(progPaint);
      gl.viewport(0, 0, pw, ph);
      gl.bindFramebuffer(gl.FRAMEBUFFER, curr.framebuffer);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, lowFBO.read.texture);
      gl.uniform1i(paintLoc.uLow, 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, prevT.texture);
      gl.uniform1i(paintLoc.uPrev, 1);

      gl.uniform2f(paintLoc.uTexel, 1.0 / pw, 1.0 / ph);
      if (moved > 0.05) {
        const prevFx = (prevX / W) * pw;
        const prevFy = (prevY / H) * ph;
        const currFx = (targetX / W) * pw;
        const currFy = (targetY / H) * ph;
        const weight = Math.min(1.0, 0.6 + Math.min(moved / 95, 1) * 0.4) * activation;
        const velX = Math.max(-0.48, Math.min(0.48, (dx / W) * 14.0)) * activation;
        const velY = Math.max(-0.48, Math.min(0.48, (dy / H) * 14.0)) * activation;

        gl.uniform4f(paintLoc.uFrom, prevFx, prevFy, prevRadius, prevWeight);
        gl.uniform4f(paintLoc.uTo, currFx, currFy, radius, weight);
        gl.uniform2f(paintLoc.uVel, velX, velY);

        prevX = targetX;
        prevY = targetY;
        prevRadius = radius;
        prevWeight = weight;
      } else {
        gl.uniform4f(paintLoc.uFrom, 0, 0, 0, 0);
        gl.uniform4f(paintLoc.uTo, 0, 0, 0, 0);
        gl.uniform2f(paintLoc.uVel, 0, 0);

        prevX = targetX;
        prevY = targetY;
        prevRadius = 0;
        prevWeight = 0;
      }
      gl.uniform1f(paintLoc.uPush, swirl * 16.0);
      gl.uniform3f(paintLoc.uFade, velFade, slowFade, fastFade);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // 2. COPY downsample curr into low FBO
      gl.useProgram(progCopy);
      gl.viewport(0, 0, lw, lh);
      gl.bindFramebuffer(gl.FRAMEBUFFER, lowFBO.write.framebuffer);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, curr.texture);
      gl.uniform1i(copyLoc.uTexture, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      lowFBO.swap();

      // 3. Separable Gaussian BLUR on low FBO (2 iterations H + V)
      gl.useProgram(progBlur);
      for (let i = 0; i < 2; i++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, lowFBO.write.framebuffer);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, lowFBO.read.texture);
        gl.uniform1i(blurLoc.uTexture, 0);
        gl.uniform2f(blurLoc.uDelta, 1.0 / lw, 0.0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        lowFBO.swap();

        gl.bindFramebuffer(gl.FRAMEBUFFER, lowFBO.write.framebuffer);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, lowFBO.read.texture);
        gl.uniform1i(blurLoc.uTexture, 0);
        gl.uniform2f(blurLoc.uDelta, 0.0, 1.0 / lh);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        lowFBO.swap();
      }

      // 4. DISPLAY_TRAIL translucent Fresnel liquid glass pass
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.useProgram(progDisplay);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, curr.texture);
      gl.uniform1i(dispLoc.uPaint, 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, lowFBO.read.texture);
      gl.uniform1i(dispLoc.uLow, 1);

      const light = isLightMode();
      const activePalette = light ? lightPalette : palette;

      gl.uniform2f(dispLoc.uPaintTexel, 1.0 / pw, 1.0 / ph);
      gl.uniform1f(dispLoc.uDisp, (aberration / 100) * 0.08);
      gl.uniform1f(dispLoc.uSeed, ((frame++) % 1000) * 0.37);
      gl.uniform1f(dispLoc.uTime, now * 0.001);
      gl.uniform1f(dispLoc.spill, spill);
      gl.uniform1f(dispLoc.still, 0.0);
      // Opacidad general por tema (claro más tenue: ver trail.lightOpacity).
      gl.uniform1f(dispLoc.uAlphaMult, (light ? trail.lightOpacity : 0.62) * ALPHA_TRIM);
      gl.uniform1f(dispLoc.uLightMode, light ? 1.0 : 0.0);
      gl.uniform3fv(dispLoc.c0, activePalette[0]);
      gl.uniform3fv(dispLoc.c1, activePalette[1]);
      gl.uniform3fv(dispLoc.c2, activePalette[2]);
      gl.uniform3fv(dispLoc.c3, activePalette[3]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      const tmp = prevT;
      prevT = curr;
      curr = tmp;
    };

    const render = (now: number) => {
      const dt = Math.min(0.033, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;
      const dt60 = dt * 60;
      sceneState.pointerSpeed *= 0.85;

      // Activación gradual: sube con la racha sostenida y baja suave al detenerse.
      // Tiempo real (no el dt acotado de la simulación): igual de gradual a 30 o a 144 fps.
      const realDt = actClock ? Math.min(0.25, Math.max(0, (now - actClock) / 1000)) : dt;
      actClock = now;
      if (now - lastMoveAt > SUSTAIN_GAP) sustained = Math.max(0, sustained - 600 * realDt);
      const actTarget = smoothstep(SUSTAIN_START, SUSTAIN_FULL, sustained);
      const actRate = actTarget > activation ? 3.2 : 2.2;
      activation += (actTarget - activation) * (1 - Math.exp(-actRate * realDt));
      if (activation < 0.002 && actTarget === 0) activation = 0;
      sceneState.fluidPointer.activation = activation;

      // Elastic smoothed global pointer coordinates shared with LiquidGlassSurface
      if (hasPointer) {
        const lerp = 1 - Math.pow(0.62, dt60);
        prevSmoothClientX = smoothClientX;
        prevSmoothClientY = smoothClientY;
        smoothClientX += (targetClientX - smoothClientX) * lerp;
        smoothClientY += (targetClientY - smoothClientY) * lerp;

        const vx = (smoothClientX - prevSmoothClientX) / Math.max(dt60, 0.25);
        const vy = (smoothClientY - prevSmoothClientY) / Math.max(dt60, 0.25);
        const speed = Math.hypot(vx, vy);
        const radiusPx = 48 + 96 * Math.min(speed / 42, 1);

        const fp = sceneState.fluidPointer;
        fp.prevSmoothX = prevSmoothClientX;
        fp.prevSmoothY = prevSmoothClientY;
        fp.smoothX = smoothClientX;
        fp.smoothY = smoothClientY;
        fp.vx = vx;
        fp.vy = vy;
        fp.speed = speed;
        fp.radiusPx = radiusPx;
        if (speed > 0.08) {
          fp.energy = Math.max(fp.energy, Math.min(1, 0.3 + speed / 26));
        } else {
          fp.energy *= Math.pow(0.94, dt60);
          if (fp.energy < 0.001) fp.energy = 0;
        }

        targetX = smoothClientX * dpr;
        targetY = canvas.height - smoothClientY * dpr;
      }

      // Decay coupled fluid wake points smoothly in sync with linger
      let energy = 0;
      const wakeDecay = Math.exp((-2.6 * dt) / Math.max(0.4, linger));
      for (let i = 0; i < sceneState.fluidWake.length; i++) {
        const wp = sceneState.fluidWake[i];
        wp.strength *= wakeDecay;
        if (wp.strength < 0.004) wp.strength = 0;
        if (wp.strength > energy) energy = wp.strength;
      }
      sceneState.fluidEnergy = energy;

      if (!curr || !prevT || !lowFBO) {
        return false;
      }

      const hasMove = hasPointer && Math.hypot(targetX - prevX, targetY - prevY) > 0.05;
      if (!hasMove && now >= activeUntil) {
        if (needsClear) {
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.viewport(0, 0, canvas.width, canvas.height);
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
          needsClear = false;
        }
        if (sceneState.fluidEnergy === 0 && sceneState.fluidPointer.energy === 0) {
          return false;
        }
        return;
      }

      step(dt, now);
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("resize", initSize, { passive: true });
    rafTask = getRafManager().subscribe(render, { awake: false });

    return () => {
      rafTask?.dispose();
      rafTask = null;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("resize", initSize);
      sceneState.fluidEnergy = 0;
      for (const wp of sceneState.fluidWake) wp.strength = 0;
      const fp = sceneState.fluidPointer;
      fp.active = false;
      fp.vx = 0;
      fp.vy = 0;
      fp.speed = 0;
      fp.energy = 0;
      fp.activation = 0;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      gl.bindVertexArray(null);
      destroyFBOs();
      gl.deleteVertexArray(vao);
      gl.deleteBuffer(quadBuf);
      gl.deleteProgram(progCopy);
      gl.deleteProgram(progBlur);
      gl.deleteProgram(progPaint);
      gl.deleteProgram(progDisplay);
    };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- colorsKey tracks colors array cleanly
  }, [colorsKey, spill, linger, swirl, aberration]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 h-full w-full ${className}`}
      style={{ zIndex: trail.zIndex, transform: "translateZ(0)", willChange: "transform" }}
    />
  );
}

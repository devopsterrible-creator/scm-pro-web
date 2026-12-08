"use client";

import { useEffect, useRef } from "react";
import { NEGATIVE_GLSL, negativeLine } from "@/lib/negativeZone";

/**
 * Campo espacial de partículas rojas (WebGL2, sin estado en GPU: cada partícula
 * se calcula analíticamente en el vertex shader a partir de su id y el tiempo).
 *
 * - Sticky dentro de una capa que abarca Hero + Proyectos: acompaña al bajar
 *   hasta la vitrina y regresa al subir, con parallax amortiguado por profundidad.
 * - Gravedad al cursor: las partículas se abren y orbitan alrededor del puntero
 *   (empuje radial + componente tangencial) y vuelven suavemente al alejarse.
 * - Profundidad: tamaño, brillo y enfoque/desenfoque (bokeh) varían por capa.
 * - pointer-events: none — nunca bloquea clics ni scroll.
 */

const VS = /* glsl */ `#version 300 es
precision highp float;
uniform float uTime;
uniform float uScroll;   // desplazamiento suavizado, en alturas de viewport
uniform float uVel;      // velocidad de scroll suavizada
uniform float uDpr;
uniform float uAlpha;
uniform float uAspect;   // ancho / alto del canvas
uniform vec2 uMouse;     // cursor suavizado, [0,1]², Y hacia abajo
uniform float uPresence; // 0…1, presencia suavizada del cursor
out float vAlpha;
out float vBlur;
out float vBright;
float hash(float n){ return fract(sin(n) * 43758.5453123); }
void main(){
  float id = float(gl_VertexID);
  float r1 = hash(id * 1.17 + 0.3);
  float r2 = hash(id * 2.31 + 1.7);
  float r3 = hash(id * 3.73 + 2.9);
  float r4 = hash(id * 5.19 + 4.1);
  float r5 = hash(id * 7.07 + 5.3);
  float depth = pow(r3, 0.8);                    // 0 lejos … 1 cerca

  // Deriva lenta hacia arriba + oscilación lateral; parallax de scroll por profundidad.
  float y = fract(r2 + uTime * (0.004 + 0.016 * depth) + uScroll * (0.2 + 0.6 * depth));
  float x = r1 + sin(uTime * (0.08 + r4 * 0.12) + r4 * 6.2831) * 0.012 * (0.3 + depth);
  vec2 pos = vec2(x, y);

  // Gravedad del cursor: apertura radial + giro tangencial (sentido por partícula).
  vec2 d = (pos - uMouse) * vec2(uAspect, 1.0);
  float r = length(d);
  float R = 0.12 + 0.14 * depth;
  float fall = exp(-(r * r) / (R * R)) * uPresence;
  vec2 n = d / max(r, 1e-4);
  vec2 t = vec2(-n.y, n.x) * (r5 < 0.5 ? -1.0 : 1.0);
  vec2 disp = (n * 0.85 + t * 0.5) * fall * (0.03 + 0.07 * depth);
  disp.x /= uAspect;
  pos += disp;

  vec2 clip = vec2(pos.x * 2.0 - 1.0, 1.0 - pos.y * 2.0);
  clip.y += uVel * 0.02 * depth;
  gl_Position = vec4(clip, 0.0, 1.0);

  // Profundidad de campo: plano focal medio nítido; cerca y lejos desenfocados.
  float blur = clamp(abs(depth - 0.5) * 2.2 - 0.25, 0.0, 1.0);
  float twinkle = 0.7 + 0.3 * sin(uTime * (0.6 + r1) + r2 * 6.2831);
  float edge = smoothstep(0.0, 0.08, pos.y) * smoothstep(1.0, 0.9, pos.y);
  vBright = (0.55 + 0.45 * r4) * (0.6 + 0.6 * depth) * (1.0 + fall * 0.6);
  vBlur = blur;
  vAlpha = uAlpha * (0.25 + 0.75 * depth) * twinkle * edge * (1.0 - blur * 0.5);
  float size = (0.9 + depth * 3.2) * (1.0 + blur * 1.8) * (1.0 + fall * 0.35);
  gl_PointSize = size * uDpr * (1.0 + min(abs(uVel), 2.0) * 0.2);
}
`;

const FS = /* glsl */ `#version 300 es
precision mediump float;
uniform vec3 uColor;
uniform vec3 uHot;       // tono hacia el que se aclaran las partículas brillantes
in float vAlpha;
in float vBlur;
in float vBright;
out vec4 o;
${NEGATIVE_GLSL}
void main(){
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float d = dot(q, q);
  if (d > 1.0) discard;
  // Nítido en el plano focal; disco suave (bokeh) fuera de foco.
  float sharp = 1.0 - smoothstep(0.35, 1.0, d);
  float soft = exp(-d * 2.4) * (1.0 - smoothstep(0.8, 1.0, d));
  float a = vAlpha * mix(sharp, soft, vBlur);
  vec3 col = mix(uColor, uHot, clamp(vBright - 0.75, 0.0, 1.0)) * min(vBright, 1.2);
  o = vec4(negate(col, negAmount()) * a, a);
}
`;

const PALETTE = {
  light: { color: [196 / 255, 35 / 255, 45 / 255], hot: [0.92, 0.28, 0.32], alpha: 0.6 },
  dark: { color: [224 / 255, 51 / 255, 62 / 255], hot: [1.0, 0.62, 0.6], alpha: 0.8 },
} as const;

function compile(gl: WebGL2RenderingContext, type: number, src: string) {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
  return s;
}

export function RedParticleField() {
  const layerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const layer = layerRef.current;
    const canvas = canvasRef.current;
    if (!layer || !canvas) return;
    const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false });
    if (!gl) return; // sin WebGL2: simplemente no hay campo de fondo

    let prog: WebGLProgram;
    try {
      prog = gl.createProgram()!;
      const v = compile(gl, gl.VERTEX_SHADER, VS);
      const f = compile(gl, gl.FRAGMENT_SHADER, FS);
      gl.attachShader(prog, v);
      gl.attachShader(prog, f);
      gl.linkProgram(prog);
      gl.deleteShader(v);
      gl.deleteShader(f);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error("link");
    } catch {
      return;
    }
    const vao = gl.createVertexArray();
    const u = (n: string) => gl.getUniformLocation(prog, n);
    const U = {
      time: u("uTime"), scroll: u("uScroll"), vel: u("uVel"), dpr: u("uDpr"), alpha: u("uAlpha"),
      aspect: u("uAspect"), mouse: u("uMouse"), presence: u("uPresence"), color: u("uColor"), hot: u("uHot"),
      negLine: u("uNegLine"), negRamp: u("uNegRamp"),
    };

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    let count = 0;
    let dpr = 1;
    let theme: keyof typeof PALETTE = "light";
    let running = false;

    // Scroll suavizado (resorte crítico) en alturas de viewport.
    let target = window.scrollY / window.innerHeight;
    let pos = target;
    let vel = 0;
    let time = Math.random() * 100;

    // Cursor suavizado y presencia (retorno suave al alejarse).
    const mouseTarget = { x: 0.5, y: 0.5 };
    const mouse = { x: 0.5, y: 0.5 };
    let presenceTarget = 0;
    let presence = 0;

    function draw() {
      if (!gl) return;
      const c = PALETTE[theme];
      gl.viewport(0, 0, canvas!.width, canvas!.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(prog);
      gl.bindVertexArray(vao);
      gl.uniform1f(U.time, time);
      gl.uniform1f(U.scroll, pos);
      gl.uniform1f(U.vel, vel);
      gl.uniform1f(U.dpr, dpr);
      gl.uniform1f(U.alpha, c.alpha);
      gl.uniform1f(U.aspect, canvas!.width / Math.max(1, canvas!.height));
      gl.uniform2f(U.mouse, mouse.x, mouse.y);
      gl.uniform1f(U.presence, presence);
      gl.uniform3f(U.color, c.color[0], c.color[1], c.color[2]);
      gl.uniform3f(U.hot, c.hot[0], c.hot[1], c.hot[2]);
      const [negLine, negRamp] = negativeLine(canvas!);
      gl.uniform1f(U.negLine, negLine);
      gl.uniform1f(U.negRamp, negRamp);
      gl.drawArrays(gl.POINTS, 0, count);
    }

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * dpr));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * dpr));
      const area = (canvas.clientWidth * canvas.clientHeight) / 1e6;
      count = Math.round(Math.min(coarse ? 450 : 1200, area * (coarse ? 520 : 820)));
      draw();
    };

    const readTheme = () => {
      theme = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
      if (!running) draw();
    };

    const onScroll = () => {
      target = window.scrollY / window.innerHeight;
    };
    const onPointer = (e: PointerEvent) => {
      const b = canvas.getBoundingClientRect();
      mouseTarget.x = (e.clientX - b.left) / Math.max(1, b.width);
      mouseTarget.y = (e.clientY - b.top) / Math.max(1, b.height);
      presenceTarget = e.pointerType === "touch" ? 0.6 : 1;
    };
    const onLeave = () => {
      presenceTarget = 0;
    };

    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;
      time += dt;
      // Resorte amortiguado del scroll: k=36, críticamente amortiguado (c = 2√k).
      vel += ((target - pos) * 36 - vel * 12) * dt;
      pos += vel * dt;
      // Cursor con inercia (sensación de masa) y presencia que entra/sale suave.
      const km = 1 - Math.exp(-dt * 5);
      mouse.x += (mouseTarget.x - mouse.x) * km;
      mouse.y += (mouseTarget.y - mouse.y) * km;
      presence += (presenceTarget - presence) * (1 - Math.exp(-dt * 3));
      draw();
      raf = requestAnimationFrame(frame);
    };
    const start = () => {
      if (running || reduce) return;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    const stop = () => {
      running = false;
      cancelAnimationFrame(raf);
    };

    readTheme();
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? start() : stop()));
    io.observe(layer);
    const mo = new MutationObserver(readTheme);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onPointer, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("blur", onLeave);
    const onVis = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVis);

    return () => {
      stop();
      ro.disconnect();
      io.disconnect();
      mo.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onPointer);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("blur", onLeave);
      document.removeEventListener("visibilitychange", onVis);
      gl.deleteProgram(prog);
      gl.deleteVertexArray(vao);
    };
  }, []);

  return (
    <div ref={layerRef} aria-hidden className="pointer-events-none absolute inset-0 overflow-clip">
      <canvas ref={canvasRef} className="pointer-events-none sticky top-0 block h-svh w-full" />
    </div>
  );
}

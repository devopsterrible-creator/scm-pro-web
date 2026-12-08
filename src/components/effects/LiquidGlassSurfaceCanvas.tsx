"use client";

import React, { useEffect, useRef } from "react";
import { getRafManager, type FrameTask } from "@/lib/rafManager";
import { scheduleGLInit, warmPrograms } from "@/lib/glWarmup";
import { trackLayout, whenScrollIdle, type ViewportRect } from "@/lib/layoutCache";
import { sceneState } from "@/lib/sceneState";

export const BLEED_PX = 48;

export interface LiquidGlassParams {
  velocityDissipation: number;
  densityDissipation: number;
  vorticity: number;
  spill: number;
  linger: number;
  swirl: number;
  refractStrength: number;
  blurStrength: number;
  chromatic: number;
  fresnelIntensity: number;
  borderMargin: number;
}

export interface LiquidGlassSurfaceCanvasProps {
  containerRef: React.RefObject<HTMLElement | null>;
  params: LiquidGlassParams;
  resolvedTheme: string;
  captureKey?: string | number;
  settleDelays?: number[];
}

const VERT_SRC = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const COPY_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uTexture;
void main() { o = texture(uTexture, vUv); }`;

const BLUR_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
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

const PAINT_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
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

const DISPLAY_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;
out vec4 o;

uniform sampler2D uFlowMap;
uniform sampler2D uSceneTex;
uniform float uHasScene;
uniform float uRefractStrength;
uniform vec2 uViewportToCard;

void main() {
  if (uHasScene < 0.5) discard;

  vec4 flow = texture(uFlowMap, vUv);
  vec2 vel = (flow.rg - 0.5) * 2.0;
  float weight = (flow.z + flow.w) * 0.5;

  float mask = clamp(max(weight, length(vel) * 0.85), 0.0, 1.0);
  if (mask <= 0.004) discard;

  float alpha = smoothstep(0.004, 0.14, mask);
  vec2 drag = vel * uViewportToCard * (uRefractStrength * mask);

  // Pure liquid pixel drag strictly along velocity vector (transparent background, foreground pixels only)
  vec3 colSum = vec3(0.0);
  float alphaSum = 0.0;
  float weightSum = 0.0;
  for (int i = 0; i < 12; i++) {
    float t = float(i) / 11.0;
    float w = 1.0 - t * 0.35;
    vec2 blurUv = vUv - drag * t;
    vec4 s = (blurUv.x >= 0.0 && blurUv.x <= 1.0 && blurUv.y >= 0.0 && blurUv.y <= 1.0)
      ? texture(uSceneTex, blurUv)
      : vec4(0.0);
    colSum += s.rgb * (s.a * w);
    alphaSum += s.a * w;
    weightSum += w;
  }

  if (alphaSum <= 1e-4) discard;

  vec3 finalRgb = colSum / alphaSum;
  float refractedAlpha = clamp(alphaSum / max(weightSum, 1e-4), 0.0, 1.0);
  float outAlpha = alpha * refractedAlpha;
  if (outAlpha <= 0.002) discard;

  o = vec4(clamp(finalRgb, 0.0, 1.0) * outAlpha, outAlpha);
}`;

interface FlowFBO {
  texture: WebGLTexture;
  framebuffer: WebGLFramebuffer;
  width: number;
  height: number;
}

interface DoubleFlowFBO {
  read: FlowFBO;
  write: FlowFBO;
  swap: () => void;
}

const CURATED_HTML_PROPS = [
  "display",
  "position",
  "top",
  "right",
  "bottom",
  "left",
  "z-index",
  "box-sizing",
  "width",
  "min-width",
  "max-width",
  "height",
  "min-height",
  "max-height",
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "flex-direction",
  "flex-wrap",
  "justify-content",
  "align-items",
  "align-content",
  "gap",
  "row-gap",
  "column-gap",
  "flex-grow",
  "flex-shrink",
  "flex-basis",
  "align-self",
  "grid-template-columns",
  "grid-template-rows",
  "grid-column",
  "grid-row",
  "overflow",
  "overflow-x",
  "overflow-y",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "line-height",
  "letter-spacing",
  "text-transform",
  "text-align",
  "white-space",
  "text-overflow",
  "color",
  "background-color",
  "background-image",
  "border-top-width",
  "border-right-width",
  "border-bottom-width",
  "border-left-width",
  "border-top-style",
  "border-right-style",
  "border-bottom-style",
  "border-left-style",
  "border-top-color",
  "border-right-color",
  "border-bottom-color",
  "border-left-color",
  "border-top-left-radius",
  "border-top-right-radius",
  "border-bottom-right-radius",
  "border-bottom-left-radius",
  "box-shadow",
  "opacity",
  "list-style-type",
] as const;

const CURATED_SVG_PROPS = [
  "width",
  "height",
  "display",
  "flex-shrink",
  "color",
  "fill",
  "stroke",
  "stroke-width",
  "stroke-linecap",
  "stroke-linejoin",
  "opacity",
  "overflow",
] as const;

let cachedFontCssPromise: Promise<string> | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function inferFontMime(url: string): string {
  const lower = url.toLowerCase();
  if (lower.includes(".woff2")) return "font/woff2";
  if (lower.includes(".woff")) return "font/woff";
  if (lower.includes(".ttf")) return "font/ttf";
  if (lower.includes(".otf")) return "font/otf";
  return "font/woff2";
}

function getEmbeddedFontCss(): Promise<string> {
  if (cachedFontCssPromise) return cachedFontCssPromise;

  cachedFontCssPromise = (async () => {
    if (typeof document === "undefined") return "";
    try {
      if (document.fonts?.ready) {
        await document.fonts.ready;
      }
      const origin = window.location.origin;
      const rulesOut: string[] = [];
      const dataUrlCache = new Map<string, string>();

      for (const sheet of Array.from(document.styleSheets)) {
        let cssRules: CSSRuleList;
        try {
          cssRules = sheet.cssRules;
        } catch {
          continue;
        }
        const baseHref = sheet.href || window.location.href;

        for (const rule of Array.from(cssRules)) {
          if (rule.type !== CSSRule.FONT_FACE_RULE) continue;
          let cssText = rule.cssText;
          const urlMatches = Array.from(cssText.matchAll(/url\((['"]?)([^'")]+)\1\)/g));
          let replaced = cssText;

          for (const match of urlMatches) {
            const rawUrl = match[2];
            if (!rawUrl || rawUrl.startsWith("data:")) continue;
            let resolvedUrl: URL;
            try {
              resolvedUrl = new URL(rawUrl, baseHref);
            } catch {
              continue;
            }
            if (resolvedUrl.origin !== origin) continue;

            const href = resolvedUrl.href;
            let dataUrl = dataUrlCache.get(href);
            if (!dataUrl) {
              try {
                const res = await fetch(href);
                if (!res.ok) continue;
                const buf = await res.arrayBuffer();
                const mime = inferFontMime(href);
                dataUrl = `data:${mime};base64,${arrayBufferToBase64(buf)}`;
                dataUrlCache.set(href, dataUrl);
              } catch {
                continue;
              }
            }
            replaced = replaced.replace(match[0], `url("${dataUrl}")`);
          }
          cssText = replaced;
          rulesOut.push(cssText);
        }
      }
      return rulesOut.join("\n");
    } catch {
      return "";
    }
  })();

  return cachedFontCssPromise;
}

function syncCloneStyles(liveNode: Element, cloneNode: Element, isRoot: boolean, depth = 0) {
  const liveChildren = Array.from(liveNode.children);
  const cloneChildren = Array.from(cloneNode.children);

  for (let i = liveChildren.length - 1; i >= 0; i--) {
    const liveChild = liveChildren[i];
    const cloneChild = cloneChildren[i];
    if (!liveChild || !cloneChild) continue;

    const tag = liveChild.tagName.toUpperCase();
    if (
      liveChild.hasAttribute("data-liquid-ignore") ||
      tag === "CANVAS" ||
      tag === "SCRIPT" ||
      (tag === "IMG" && !(liveChild.getAttribute("src") ?? "").startsWith("data:"))
    ) {
      cloneChild.remove();
      continue;
    }

    syncCloneStyles(liveChild, cloneChild, false, depth + 1);
  }

  // Un clon no conserva scrollTop/scrollLeft: se replica desplazando sus hijos.
  if (!isRoot && (liveNode.scrollTop > 0 || liveNode.scrollLeft > 0)) {
    for (const child of Array.from(cloneNode.children)) {
      if (child instanceof HTMLElement || child instanceof SVGElement) {
        child.style.setProperty("translate", `${-liveNode.scrollLeft}px ${-liveNode.scrollTop}px`);
      }
    }
  }

  const cs = window.getComputedStyle(liveNode);
  if (cloneNode instanceof SVGElement) {
    if (cloneNode.tagName.toLowerCase() === "svg") {
      cloneNode.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    }
    for (const prop of CURATED_SVG_PROPS) {
      const val = cs.getPropertyValue(prop);
      if (val) cloneNode.style.setProperty(prop, val);
    }
  } else if (cloneNode instanceof HTMLElement) {
    cloneNode.removeAttribute("class");
    for (const prop of CURATED_HTML_PROPS) {
      const val = cs.getPropertyValue(prop);
      if (val) cloneNode.style.setProperty(prop, val);
    }
    if (isRoot) {
      cloneNode.style.margin = "0";
      cloneNode.style.transform = "none";
      cloneNode.style.transition = "none";
      cloneNode.style.animation = "none";
      cloneNode.style.position = "relative";
      cloneNode.style.left = "0";
      cloneNode.style.top = "0";
      cloneNode.style.boxSizing = "border-box";
      cloneNode.style.backgroundColor = "rgba(0, 0, 0, 0)";
      cloneNode.style.backgroundImage = "none";
    } else if (depth === 1 && cloneNode.tagName === "DIV") {
      cloneNode.style.backgroundColor = "rgba(0, 0, 0, 0)";
      cloneNode.style.backgroundImage = "none";
    }
  }
}

function escapeCssForSvg(css: string): string {
  return css.replace(/<\/style>/gi, "<\\/style>");
}

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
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
  gl.bindAttribLocation(prog, 0, "aPos");
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

function createFlowFBO(
  gl: WebGL2RenderingContext,
  width: number,
  height: number,
  useFloat: boolean,
  clearRgba: [number, number, number, number] = [0.5, 0.5, 0.0, 1.0],
): FlowFBO | null {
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

  if (useFloat) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null);
  } else {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  }

  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  gl.viewport(0, 0, width, height);
  gl.clearColor(clearRgba[0], clearRgba[1], clearRgba[2], clearRgba[3]);
  gl.clear(gl.COLOR_BUFFER_BIT);

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, null);
  return { texture, framebuffer, width, height };
}

function createDoubleFlowFBO(
  gl: WebGL2RenderingContext,
  width: number,
  height: number,
  useFloat: boolean,
  clearRgba: [number, number, number, number] = [0.5, 0.5, 0.0, 1.0],
): DoubleFlowFBO | null {
  const fbo1 = createFlowFBO(gl, width, height, useFloat, clearRgba);
  const fbo2 = createFlowFBO(gl, width, height, useFloat, clearRgba);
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

export default function LiquidGlassSurfaceCanvas({
  containerRef,
  params,
  resolvedTheme,
  captureKey,
  settleDelays,
}: LiquidGlassSurfaceCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scheduleCaptureRef = useRef<((delayMs?: number) => void) | null>(null);
  const paramsRef = useRef<LiquidGlassParams>(params);
  const settleDelaysRef = useRef(settleDelays);
  settleDelaysRef.current = settleDelays;

  useEffect(() => {
    paramsRef.current = params;
  }, [params]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (coarse || reduced) return;

    const mountContainer = containerRef.current;
    const mountCanvas = canvasRef.current;
    if (!mountContainer || !mountCanvas) return;

    // Pre-warm: context + shaders + FBOs are created ONCE at page load (staggered
    // slot in the first ~300ms), never on scroll. Visibility only pauses the loop.
    let teardown: (() => void) | undefined;
    const cancelInit = scheduleGLInit(() => {
      teardown = setup(mountContainer, mountCanvas);
    });
    return () => {
      cancelInit();
      teardown?.();
    };

    function setup(container: HTMLElement, canvas: HTMLCanvasElement): (() => void) | undefined {
    const gl = canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
    });
    if (!gl) return;

    const progCopy = createProgram(gl, VERT_SRC, COPY_FRAG);
    const progBlur = createProgram(gl, VERT_SRC, BLUR_FRAG);
    const progPaint = createProgram(gl, VERT_SRC, PAINT_FRAG);
    const progDisp = createProgram(gl, VERT_SRC, DISPLAY_FRAG);
    if (!progCopy || !progBlur || !progPaint || !progDisp) {
      if (progCopy) gl.deleteProgram(progCopy);
      if (progBlur) gl.deleteProgram(progBlur);
      if (progPaint) gl.deleteProgram(progPaint);
      if (progDisp) gl.deleteProgram(progDisp);
      return;
    }

    const vao = gl.createVertexArray();
    const quadBuf = gl.createBuffer();
    const sceneTex = gl.createTexture();
    if (!vao || !quadBuf || !sceneTex) {
      if (vao) gl.deleteVertexArray(vao);
      if (quadBuf) gl.deleteBuffer(quadBuf);
      if (sceneTex) gl.deleteTexture(sceneTex);
      gl.deleteProgram(progCopy);
      gl.deleteProgram(progBlur);
      gl.deleteProgram(progPaint);
      gl.deleteProgram(progDisp);
      return;
    }

    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    gl.bindTexture(gl.TEXTURE_2D, sceneTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, null);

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
      uFlowMap: gl.getUniformLocation(progDisp, "uFlowMap"),
      uSceneTex: gl.getUniformLocation(progDisp, "uSceneTex"),
      uHasScene: gl.getUniformLocation(progDisp, "uHasScene"),
      uRefractStrength: gl.getUniformLocation(progDisp, "uRefractStrength"),
      uViewportToCard: gl.getUniformLocation(progDisp, "uViewportToCard"),
    };

    const offscreenCanvas = document.createElement("canvas");
    const offscreenCtx = offscreenCanvas.getContext("2d");

    // Cached rects: measured only outside rAF/scroll; read arithmetically per frame.
    const canvasLayout = trackLayout(canvas);
    const containerLayout = trackLayout(container);
    const canvasRect: ViewportRect = { left: 0, top: 0, width: 0, height: 0 };
    const pointerRect: ViewportRect = { left: 0, top: 0, width: 0, height: 0 };
    let cancelIdleCapture: (() => void) | null = null;

    let disposed = false;
    let hasSceneTex = false;
    let curr: FlowFBO | null = null;
    let prevT: FlowFBO | null = null;
    let lowFBO: DoubleFlowFBO | null = null;

    let rafTask: FrameTask | null = null;
    let lastTime = performance.now();
    let energy = 0;
    let hasSampled = false;
    let lastSampleX = 0;
    let lastSampleY = 0;
    let prevRadius = 0;
    let prevWeight = 0;

    let captureGen = 0;
    let captureDebounceId: number | null = null;

    const destroyFlowFBO = () => {
      for (const f of [curr, prevT, lowFBO?.read, lowFBO?.write]) {
        if (!f) continue;
        gl.deleteTexture(f.texture);
        gl.deleteFramebuffer(f.framebuffer);
      }
      curr = null;
      prevT = null;
      lowFBO = null;
    };

    const clearFlowFBO = () => {
      gl.disable(gl.BLEND);
      for (const fbo of [curr, prevT, lowFBO?.read, lowFBO?.write]) {
        if (!fbo) continue;
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.framebuffer);
        gl.viewport(0, 0, fbo.width, fbo.height);
        gl.clearColor(0.5, 0.5, 0.0, 0.0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    };

    const clearDisplayCanvas = () => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    };

    const resizeSurfaces = () => {
      const cardW = Math.round(container.offsetWidth);
      const cardH = Math.round(container.offsetHeight);
      if (cardW < 2 || cardH < 2) return;

      const cwCss = Math.round(canvas.offsetWidth) || cardW + BLEED_PX * 2;
      const chCss = Math.round(canvas.offsetHeight) || cardH + BLEED_PX * 2;

      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const cw = Math.max(1, Math.round(cwCss * dpr));
      const ch = Math.max(1, Math.round(chCss * dpr));
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }

      const pw = Math.max(1, Math.round(cw / 4));
      const ph = Math.max(1, Math.round(ch / 4));
      const lw = Math.max(16, Math.round(pw / 4));
      const lh = Math.max(16, Math.round(ph / 4));
      if (!curr || curr.width !== pw || curr.height !== ph) {
        destroyFlowFBO();
        curr = createFlowFBO(gl, pw, ph, false, [0.5, 0.5, 0.0, 0.0]);
        prevT = createFlowFBO(gl, pw, ph, false, [0.5, 0.5, 0.0, 0.0]);
        lowFBO = createDoubleFlowFBO(gl, lw, lh, false, [0.5, 0.5, 0.0, 0.0]);
        energy = 0;
        prevRadius = 0;
        prevWeight = 0;
        clearDisplayCanvas();
      }
    };

    const runCapture = async () => {
      if (disposed || !offscreenCtx) return;
      const cardW = Math.round(container.offsetWidth);
      const cardH = Math.round(container.offsetHeight);
      if (cardW < 2 || cardH < 2) return;

      const myGen = ++captureGen;
      const fontCss = await getEmbeddedFontCss();
      if (disposed || myGen !== captureGen) return;

      const cs = window.getComputedStyle(container);
      const borderL = parseFloat(cs.borderLeftWidth) || 0;
      const borderT = parseFloat(cs.borderTopWidth) || 0;
      const canvasCssW = Math.round(canvas.offsetWidth) || cardW + BLEED_PX * 2;
      const canvasCssH = Math.round(canvas.offsetHeight) || cardH + BLEED_PX * 2;
      const offsetX = Math.max(0, BLEED_PX - borderL);
      const offsetY = Math.max(0, BLEED_PX - borderT);

      const clone = container.cloneNode(true) as HTMLElement;
      syncCloneStyles(container, clone, true);
      clone.style.backgroundColor = "rgba(0, 0, 0, 0)";
      clone.style.backgroundImage = "none";
      clone.style.overflow = "hidden";
      clone.style.boxShadow = "none";
      clone.style.width = `${cardW}px`;
      clone.style.height = `${cardH}px`;
      clone.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");

      const serialized = new XMLSerializer().serializeToString(clone);
      const styleTag = fontCss ? `<style>${escapeCssForSvg(fontCss)}</style>` : "";
      const svgMarkup =
        `<svg xmlns="http://www.w3.org/2000/svg" width="${canvasCssW}" height="${canvasCssH}" viewBox="0 0 ${canvasCssW} ${canvasCssH}">` +
        styleTag +
        `<foreignObject x="${offsetX}" y="${offsetY}" width="${cardW}" height="${cardH}">${serialized}</foreignObject>` +
        `</svg>`;

      const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
      const img = new Image();

      img.decoding = "async";
      const upload = () => {
        if (disposed || myGen !== captureGen) return;
        const texScale = Math.min(window.devicePixelRatio || 1, 1.5);
        const tw = Math.max(2, Math.round(canvasCssW * texScale));
        const th = Math.max(2, Math.round(canvasCssH * texScale));
        offscreenCanvas.width = tw;
        offscreenCanvas.height = th;

        offscreenCtx.clearRect(0, 0, tw, th);
        offscreenCtx.drawImage(img, 0, 0, tw, th);

        gl.bindTexture(gl.TEXTURE_2D, sceneTex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, offscreenCanvas);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
        gl.bindTexture(gl.TEXTURE_2D, null);
        hasSceneTex = true;
      };

      img.src = dataUrl;
      img.decode().then(upload, () => {
        if (img.complete && img.naturalWidth > 0) upload();
      });
    };

    // Heavy DOM->SVG capture (clone + computed styles) is gated to scroll-idle +
    // requestIdleCallback so it never lands inside a scroll frame.
    const requestIdleCapture = () => {
      cancelIdleCapture?.();
      cancelIdleCapture = whenScrollIdle(() => {
        cancelIdleCapture = null;
        void runCapture();
      });
    };

    const scheduleCapture = (delayMs = 0) => {
      if (captureDebounceId !== null) {
        window.clearTimeout(captureDebounceId);
        captureDebounceId = null;
      }
      if (delayMs <= 0) {
        requestIdleCapture();
        return;
      }
      captureDebounceId = window.setTimeout(() => {
        captureDebounceId = null;
        requestIdleCapture();
      }, delayMs);
    };
    scheduleCaptureRef.current = scheduleCapture;

    const renderFrame = (now: number) => {
      if (disposed || !curr || !prevT || !lowFBO) return false;

      const dt = Math.min(0.033, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;
      const dt60 = dt * 60;
      const p = paramsRef.current;
      const fp = sceneState.fluidPointer;
      if (!canvasLayout.read(canvasRect) || canvasRect.width < 2 || canvasRect.height < 2) {
        return false;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      const W = Math.max(1, Math.floor(vw * dpr));
      const H = Math.max(1, Math.floor(vh * dpr));

      const pw = curr.width;
      const ph = curr.height;
      const lw = lowFBO.read.width;
      const lh = lowFBO.read.height;

      let prevFx = 0;
      let prevFy = 0;
      let currFx = 0;
      let currFy = 0;
      let dx = 0;
      let dy = 0;
      let moved = 0;
      let outDist = Infinity;

      const wakeMargin = Math.max(p.borderMargin, 220);

      if (fp.active) {
        if (!hasSampled) {
          hasSampled = true;
          lastSampleX = fp.smoothX;
          lastSampleY = fp.smoothY;
          prevRadius = 0;
          prevWeight = 0;
        }

        dx = (fp.smoothX - lastSampleX) * dpr;
        dy = -(fp.smoothY - lastSampleY) * dpr;
        moved = Math.hypot(dx, dy);

        prevFx = ((lastSampleX - canvasRect.left) / canvasRect.width) * pw;
        prevFy = (1.0 - (lastSampleY - canvasRect.top) / canvasRect.height) * ph;
        currFx = ((fp.smoothX - canvasRect.left) / canvasRect.width) * pw;
        currFy = (1.0 - (fp.smoothY - canvasRect.top) / canvasRect.height) * ph;
        lastSampleX = fp.smoothX;
        lastSampleY = fp.smoothY;

        const dxOut = Math.max(canvasRect.left - fp.smoothX, 0, fp.smoothX - (canvasRect.left + canvasRect.width));
        const dyOut = Math.max(canvasRect.top - fp.smoothY, 0, fp.smoothY - (canvasRect.top + canvasRect.height));
        outDist = Math.hypot(dxOut, dyOut);
      }

      const decayStep = dt60 / Math.max(0.3, p.linger);
      const velFade = Math.pow(p.velocityDissipation, decayStep);
      const slowFade = Math.pow(p.densityDissipation, decayStep);
      const fastFade = Math.pow(0.932, decayStep);

      const hasActiveSplat = moved > 0.05 && outDist <= wakeMargin;
      if (hasActiveSplat) {
        energy = Math.max(energy, Math.min(1.0, 0.4 + Math.min(moved / 95, 1) * 0.6) * Math.max(fp.activation, 0.05));
      } else {
        energy *= slowFade;
      }

      if (energy < 0.002 && (!fp.active || fp.speed <= 0.12 || outDist > wakeMargin)) {
        energy = 0;
        prevRadius = 0;
        prevWeight = 0;
        clearFlowFBO();
        clearDisplayCanvas();
        return false;
      }

      gl.disable(gl.BLEND);
      gl.bindVertexArray(vao);

      // 1. PAINT pass (exact mirror of LiquidGlassCursor quarter-res screen-pixel fluid)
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
      if (hasActiveSplat) {
        // Activación gradual compartida con LiquidGlassCursor (sceneState).
        const act = fp.activation;
        const radius = 48 * Math.min(moved / 95, 1) * act;
        const weight = Math.min(1.0, 0.6 + Math.min(moved / 95, 1) * 0.4) * act;
        const velX = Math.max(-0.48, Math.min(0.48, (dx / W) * 14.0)) * act;
        const velY = Math.max(-0.48, Math.min(0.48, (dy / H) * 14.0)) * act;

        gl.uniform4f(paintLoc.uFrom, prevFx, prevFy, prevRadius, prevWeight);
        gl.uniform4f(paintLoc.uTo, currFx, currFy, radius, weight);
        gl.uniform2f(paintLoc.uVel, velX, velY);

        prevRadius = radius;
        prevWeight = weight;
      } else {
        gl.uniform4f(paintLoc.uFrom, 0, 0, 0, 0);
        gl.uniform4f(paintLoc.uTo, 0, 0, 0, 0);
        gl.uniform2f(paintLoc.uVel, 0, 0);

        prevRadius = 0;
        prevWeight = 0;
      }
      gl.uniform1f(paintLoc.uPush, p.swirl * 16.0);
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

      // 4. Display Pure Liquid Distortion Pass (zero second colored trail)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);

      gl.useProgram(progDisp);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, curr.texture);
      gl.uniform1i(dispLoc.uFlowMap, 0);

      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, sceneTex);
      gl.uniform1i(dispLoc.uSceneTex, 1);

      gl.uniform1f(dispLoc.uHasScene, hasSceneTex ? 1.0 : 0.0);
      gl.uniform1f(dispLoc.uRefractStrength, p.refractStrength);
      gl.uniform2f(dispLoc.uViewportToCard, vw / canvasRect.width, vh / canvasRect.height);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      const tmp = prevT;
      prevT = curr;
      curr = tmp;
    };

    const ensureLoop = () => {
      if (disposed || !rafTask) return;
      lastTime = performance.now();
      rafTask.wake();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || disposed) return;
      if (rafTask && !rafTask.inView) return;
      const rect = pointerRect;
      if (!containerLayout.read(rect) || rect.width < 2 || rect.height < 2) return;

      const fp = sceneState.fluidPointer;
      if (!fp.active) {
        fp.active = true;
        fp.clientX = e.clientX;
        fp.clientY = e.clientY;
        fp.smoothX = e.clientX;
        fp.smoothY = e.clientY;
        fp.prevSmoothX = e.clientX;
        fp.prevSmoothY = e.clientY;
        fp.lastMoveTime = performance.now();
      }

      const wakeMargin = Math.max(paramsRef.current.borderMargin, 180);
      const dxOut = Math.max(rect.left - e.clientX, 0, e.clientX - (rect.left + rect.width));
      const dyOut = Math.max(rect.top - e.clientY, 0, e.clientY - (rect.top + rect.height));
      const outDist = Math.hypot(dxOut, dyOut);

      if (outDist <= wakeMargin) {
        energy = Math.max(energy, 0.12);
        ensureLoop();
      }
    };

    resizeSurfaces();
    // Force lazy driver compilation now (load time) instead of on the first scroll-in frame.
    warmPrograms(gl, vao, [progCopy, progBlur, progPaint, progDisp], null);
    clearFlowFBO();
    clearDisplayCanvas();
    scheduleCapture(40);
    // Recaptura cuando terminan las animaciones de entrada (opacidad/posición de los hijos).
    const mountTimers = (settleDelaysRef.current ?? []).map((d) => window.setTimeout(() => scheduleCapture(0), d));

    // Scroll interno (p. ej. la lista de servicios) → la captura quedó desfasada.
    const onInnerScroll = () => scheduleCapture(180);
    container.addEventListener("scroll", onInnerScroll, { capture: true, passive: true });

    // IntersectionObserver only pauses/resumes the rAF subscription; nothing is recreated.
    rafTask = getRafManager().subscribe(renderFrame, {
      target: container,
      rootMargin: "350px 0px",
      awake: false,
    });

    const ro = new ResizeObserver(() => {
      canvasLayout.measure();
      containerLayout.measure();
      resizeSurfaces();
      scheduleCapture(200);
    });
    ro.observe(container);

    window.addEventListener("pointermove", onPointerMove, { passive: true });

    return () => {
      disposed = true;
      scheduleCaptureRef.current = null;
      for (const id of mountTimers) window.clearTimeout(id);
      container.removeEventListener("scroll", onInnerScroll, { capture: true });
      if (captureDebounceId !== null) window.clearTimeout(captureDebounceId);
      cancelIdleCapture?.();
      canvasLayout.dispose();
      containerLayout.dispose();
      rafTask?.dispose();
      rafTask = null;
      ro.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      gl.bindVertexArray(null);
      destroyFlowFBO();
      gl.deleteTexture(sceneTex);
      gl.deleteVertexArray(vao);
      gl.deleteBuffer(quadBuf);
      gl.deleteProgram(progCopy);
      gl.deleteProgram(progBlur);
      gl.deleteProgram(progPaint);
      gl.deleteProgram(progDisp);
      offscreenCanvas.width = 0;
      offscreenCanvas.height = 0;
    };
    }
  }, [containerRef]);

  // Recapture on theme change (immediate + after 0.35s CSS transition)
  const prevThemeRef = useRef(resolvedTheme);
  useEffect(() => {
    if (prevThemeRef.current === resolvedTheme) return;
    prevThemeRef.current = resolvedTheme;
    const t1 = window.setTimeout(() => scheduleCaptureRef.current?.(0), 60);
    const t2 = window.setTimeout(() => scheduleCaptureRef.current?.(0), 420);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [resolvedTheme]);

  // Recapture on internal state change (e.g., accordion item / tmux tab / settle delays)
  const prevStateRef = useRef({ captureKey });
  const settleKey = settleDelays?.join(",") ?? "";
  useEffect(() => {
    if (prevStateRef.current.captureKey === captureKey) {
      return;
    }
    prevStateRef.current = { captureKey };
    const timers: number[] = [];
    timers.push(window.setTimeout(() => scheduleCaptureRef.current?.(0), 60));
    if (settleDelays && settleDelays.length > 0) {
      for (const delay of settleDelays) {
        timers.push(window.setTimeout(() => scheduleCaptureRef.current?.(0), delay));
      }
    }
    return () => {
      for (const id of timers) window.clearTimeout(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- settleKey tracks settleDelays cleanly
  }, [captureKey, settleKey]);

  return (
    <canvas
      ref={canvasRef}
      data-liquid-ignore="true"
      aria-hidden="true"
      className="pointer-events-none absolute -inset-12 z-20"
      style={{
        width: `calc(100% + ${BLEED_PX * 2}px)`,
        height: `calc(100% + ${BLEED_PX * 2}px)`,
        transform: "translateZ(0)",
        willChange: "transform",
      }}
    />
  );
}

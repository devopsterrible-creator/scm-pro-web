import {
  FULLSCREEN_VS,
  IMAGE_FS,
  IMAGE_VS,
  PARTICLE_FS,
  PARTICLE_VS,
  SIM_FS,
  TRAIL_FS,
} from "./shaders";
import { negativeLine } from "@/lib/negativeZone";
import { DOF_LOWRES_OFF, DOF_LOWRES_ON, dofState } from "@/lib/dofState";

/**
 * LiquidEngine — motor WebGL2 GPGPU de partículas líquidas con sistema orbital.
 *
 * Núcleo: el isotipo se dibuja nítido (image pass) y se disuelve en partículas
 * donde pasa el cursor. Anillos: dos órbitas 3D de partículas que giran en X, Y
 * y Z con perspectiva; su mitad trasera se dibuja antes del núcleo y la
 * delantera después, así pasan realmente por detrás y por delante. Por cada
 * anillo viaja una chispa con estela luminosa; micro-arcos azul eléctrico
 * aparecen de forma intermitente y un pulso recorre el rayo central. Núcleo, anillos y chispas
 * comparten la misma simulación: el cursor los dispersa juntos (la chispa
 * estalla) y al retirarse todo se recompone por resorte.
 */

export type LiquidTheme = "light" | "dark";

export type LiquidEngineOptions = {
  src: string;
  /** Margen interior relativo al lado menor del contenedor. */
  padding?: number;
  /** Número máximo aproximado de celdas muestreadas del isotipo. */
  maxCells?: number;
  theme?: LiquidTheme;
  /**
   * Selector CSS de elementos que tapan el escenario (p. ej. la galería al subir
   * por encima): con el puntero sobre ellos no hay desintegración.
   */
  occluders?: string;
  onReady?: () => void;
  /** Se invoca si no hay WebGL2 / render a float, o si se pierde el contexto. */
  onFallback?: (reason: string) => void;
};

type Program = { prog: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };
type Target = { tex: WebGLTexture; fbo: WebGLFramebuffer };

type Palette = {
  ink: [number, number, number];
  recolor: number;
  line: [number, number, number, number];
  spark: [number, number, number];
  arc: [number, number, number];
  pulse: [number, number, number];
  /** Sombra (tema claro) o halo (tema oscuro) detrás del núcleo: rgb + alfa. */
  shadow: [number, number, number, number];
  shadowOffset: number;
  additive: number;
};

const PALETTES: Record<LiquidTheme, Palette> = {
  light: {
    ink: [17 / 255, 17 / 255, 17 / 255],
    recolor: 1,
    line: [17 / 255, 17 / 255, 17 / 255, 0.15],
    spark: [0.0, 0.6, 1.0], // azul eléctrico = uArcCol
    arc: [0.0, 0.6, 1.0],
    pulse: [0.2, 0.75, 1.0],
    shadow: [0.05, 0.05, 0.08, 0.26],
    shadowOffset: 0.03,
    additive: 0.15,
  },
  dark: {
    ink: [244 / 255, 244 / 255, 242 / 255],
    recolor: 0,
    line: [244 / 255, 244 / 255, 242 / 255, 0.15],
    spark: [0.35, 0.85, 1.0], // azul eléctrico = uArcCol
    arc: [0.35, 0.85, 1.0],
    pulse: [0.45, 0.85, 1.0],
    shadow: [0.77, 0.14, 0.18, 0.42],
    shadowOffset: 0,
    additive: 1,
  },
};

/**
 * Configuración orbital: radios en alturas del núcleo, velocidades en rad/s.
 * Radios = valores previos / CORE_SCALE: el núcleo crece +5 % y las órbitas
 * conservan su tamaño absoluto (siguen cabiendo en el contenedor).
 */
const CORE_SCALE = 1.05;
const RINGS = [
  { radius: 0.7 / CORE_SCALE, base: [1.1, 0.3, 0.0], speed: [0.21, 0.15, 0.09], spark: 1.5 },
  { radius: 0.76 / CORE_SCALE, base: [-0.6, 1.4, 0.8], speed: [-0.16, 0.19, -0.12], spark: -1.9 },
  { radius: 0.66 / CORE_SCALE, base: [0.4, -1.1, 1.9], speed: [0.13, -0.17, 0.2], spark: 1.7 },
] as const;
/**
 * Respuesta al scroll: la velocidad vertical (px/s) se convierte en un
 * multiplicador del flujo de energía, amortiguado para que no se dispare ni
 * quede trabado. Bajar acelera; subir frena e invierte suavemente el flujo.
 */
const FLOW_GAIN = 1 / 320; // (px/s) → unidades de flujo
const FLOW_MIN = -4;
const FLOW_MAX = 8;
const FLOW_ATTACK = 6; // respuesta al empezar a hacer scroll (1/s)
const FLOW_RELEASE = 1.3; // vuelta suave a la velocidad base (1/s)
const RING_PARTICLES = 1500;
/** Micro-arcos eléctricos (azul/cian) alrededor del núcleo y sobre los anillos. */
const ARCS = 10;
const ARC_POINTS = 40;
/** Pulso del rayo central: cada PULSE_PERIOD s recorre el rayo en PULSE_TRAVEL s. */
const PULSE_PERIOD = 3.4;
const PULSE_TRAVEL = 0.95;
const BRAND: [number, number, number] = [196 / 255, 35 / 255, 45 / 255];
const SHADOW_SCALE = 1.35;
const PERSPECTIVE = 4.2;

const TRAIL_SIZE = 128;
const INTRO_SECONDS = 1.8;

/** Matriz de rotación Rz·Ry·Rx en orden column-major (para uniformMatrix3fv). */
function rotation(ax: number, ay: number, az: number, out: Float32Array, o: number) {
  const cx = Math.cos(ax), sx = Math.sin(ax);
  const cy = Math.cos(ay), sy = Math.sin(ay);
  const cz = Math.cos(az), sz = Math.sin(az);
  // Filas de R = Rz * Ry * Rx
  const m00 = cz * cy, m01 = cz * sy * sx - sz * cx, m02 = cz * sy * cx + sz * sx;
  const m10 = sz * cy, m11 = sz * sy * sx + cz * cx, m12 = sz * sy * cx - cz * sx;
  const m20 = -sy, m21 = cy * sx, m22 = cy * cx;
  out.set([m00, m10, m20, m01, m11, m21, m02, m12, m22], o);
}

export class LiquidEngine {
  private canvas: HTMLCanvasElement;
  private host: HTMLElement;
  private opts: Required<Omit<LiquidEngineOptions, "onReady" | "onFallback">> &
    Pick<LiquidEngineOptions, "onReady" | "onFallback">;
  private gl: WebGL2RenderingContext | null = null;
  private vao: WebGLVertexArrayObject | null = null;

  private simProg: Program | null = null;
  private trailProg: Program | null = null;
  private imageProg: Program | null = null;
  private particleProg: Program | null = null;

  private logoTex: WebGLTexture | null = null;
  private homeTex: WebGLTexture | null = null;
  private state: [Target, Target] | null = null;
  private trail: [Target, Target] | null = null;
  private stateFormat: { internal: number; type: number } | null = null;

  private cols = 0;
  private rows = 0;
  private count = 0;
  private gridCols = 0;
  private logoAspect = 1;

  private width = 0;
  private height = 0;
  private rect = [0, 0, 1, 1];
  private dpr = 1;
  /** Hero compacto desenfocado (ver lib/dofState): dibuja a 1×, el blur oculta el detalle. */
  private lowRes = false;

  private neg: [number, number] = [-1e6, 1];
  private ringMats = new Float32Array(9 * RINGS.length);
  private sparks = new Float32Array(RINGS.length);
  /** Ángulo acumulado de cada chispa y "tiempo orbital" (ambos integrados con el flujo). */
  private sparkPhase = RINGS.map(() => Math.random() * Math.PI * 2);
  private orbitTime = 0;
  private flow = 1;
  private scrollV = 0;
  private lastScrollY = typeof window === "undefined" ? 0 : window.scrollY;
  private pulse = -10;

  private pointer = { x: 0.5, y: 0.5, px: 0.5, py: 0.5, vx: 0, vy: 0, inside: false };
  private pointerTarget = { x: 0.5, y: 0.5 };
  private lastClient: { x: number; y: number } | null = null;

  private raf = 0;
  private running = false;
  private visible = true;
  private ready = false;
  private destroyed = false;
  private time = 0;
  private last = 0;
  private intro = 0;

  private ro: ResizeObserver | null = null;
  private io: IntersectionObserver | null = null;

  constructor(canvas: HTMLCanvasElement, host: HTMLElement, options: LiquidEngineOptions) {
    this.canvas = canvas;
    this.host = host;
    this.opts = { padding: 0.02, maxCells: 150 * 150, theme: "light", occluders: "", ...options };
    void this.init();
  }

  // ───────────────────────────── API pública ─────────────────────────────

  setTheme(theme: LiquidTheme) {
    this.opts.theme = theme;
    if (!this.running) this.draw();
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    cancelAnimationFrame(this.raf);
    this.running = false;
    this.ro?.disconnect();
    this.io?.disconnect();
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerdown", this.onPointerMove);
    document.documentElement.removeEventListener("pointerleave", this.onPointerLeave);
    window.removeEventListener("blur", this.onPointerLeave);
    window.removeEventListener("scroll", this.onScroll);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.canvas.removeEventListener("webglcontextlost", this.onContextLost);

    const gl = this.gl;
    if (!gl) return;
    // Sin loseContext(): en React StrictMode el mismo <canvas> se reutiliza.
    for (const p of [this.simProg, this.trailProg, this.imageProg, this.particleProg]) {
      if (p) gl.deleteProgram(p.prog);
    }
    for (const t of [this.logoTex, this.homeTex]) if (t) gl.deleteTexture(t);
    for (const pair of [this.state, this.trail]) {
      pair?.forEach((t) => {
        gl.deleteTexture(t.tex);
        gl.deleteFramebuffer(t.fbo);
      });
    }
    if (this.vao) gl.deleteVertexArray(this.vao);
    this.gl = null;
  }

  // ───────────────────────────── Inicialización ─────────────────────────────

  private fail(reason: string) {
    if (this.destroyed) return;
    this.opts.onFallback?.(reason);
    this.destroy();
  }

  private async init() {
    const gl = this.canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
    });
    if (!gl) return this.fail("webgl2-unavailable");
    this.gl = gl;

    if (gl.getExtension("EXT_color_buffer_float")) {
      this.stateFormat = { internal: gl.RGBA32F, type: gl.FLOAT };
    } else if (gl.getExtension("EXT_color_buffer_half_float")) {
      this.stateFormat = { internal: gl.RGBA16F, type: gl.FLOAT };
    } else {
      return this.fail("float-render-unsupported");
    }

    try {
      this.simProg = this.program(FULLSCREEN_VS, SIM_FS);
      this.trailProg = this.program(FULLSCREEN_VS, TRAIL_FS);
      this.imageProg = this.program(IMAGE_VS, IMAGE_FS);
      this.particleProg = this.program(PARTICLE_VS, PARTICLE_FS);
    } catch (e) {
      return this.fail(e instanceof Error ? e.message : "shader-error");
    }
    this.vao = gl.createVertexArray();

    let img: HTMLImageElement;
    try {
      img = await this.loadImage(this.opts.src);
    } catch {
      return this.fail("image-load-error");
    }
    if (this.destroyed) return;

    this.logoAspect = img.naturalWidth / img.naturalHeight;
    this.uploadLogo(img);
    if (!this.buildParticles(img)) return this.fail("framebuffer-incomplete");
    this.trail = [
      this.target(TRAIL_SIZE, TRAIL_SIZE, gl.RGBA16F, gl.FLOAT, null, true),
      this.target(TRAIL_SIZE, TRAIL_SIZE, gl.RGBA16F, gl.FLOAT, null, true),
    ];
    if (!this.checkTarget(this.trail[0])) return this.fail("framebuffer-incomplete");
    for (const t of this.trail) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    // El canvas no captura eventos (pointer-events: none): se escucha en window.
    this.canvas.addEventListener("webglcontextlost", this.onContextLost);
    window.addEventListener("pointermove", this.onPointerMove, { passive: true });
    window.addEventListener("pointerdown", this.onPointerMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", this.onPointerLeave);
    window.addEventListener("blur", this.onPointerLeave);
    window.addEventListener("scroll", this.onScroll, { passive: true });
    document.addEventListener("visibilitychange", this.onVisibility);

    this.ro = new ResizeObserver(() => {
      this.resize();
      if (!this.running) this.draw();
    });
    this.ro.observe(this.host);
    this.io = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      if (this.visible) this.start();
    });
    this.io.observe(this.host);

    this.resize();
    this.ready = true;
    this.opts.onReady?.();
    this.start();
  }

  private loadImage(src: string) {
    return new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.decoding = "async";
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  private compile(type: number, source: string) {
    const gl = this.gl!;
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, source);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error(`shader-compile: ${log}`);
    }
    return sh;
  }

  private program(vs: string, fs: string): Program {
    const gl = this.gl!;
    const prog = gl.createProgram()!;
    const v = this.compile(gl.VERTEX_SHADER, vs);
    const f = this.compile(gl.FRAGMENT_SHADER, fs);
    gl.attachShader(prog, v);
    gl.attachShader(prog, f);
    gl.linkProgram(prog);
    gl.deleteShader(v);
    gl.deleteShader(f);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(`program-link: ${gl.getProgramInfoLog(prog)}`);
    }
    const u: Program["u"] = {};
    const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(prog, i);
      if (info) u[info.name] = gl.getUniformLocation(prog, info.name);
    }
    return { prog, u };
  }

  private texture(w: number, h: number, internal: number, type: number, data: ArrayBufferView | null, linear: boolean) {
    const gl = this.gl!;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const filter = linear ? gl.LINEAR : gl.NEAREST;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, gl.RGBA, type, data);
    return tex;
  }

  private target(w: number, h: number, internal: number, type: number, data: ArrayBufferView | null, linear = false): Target {
    const gl = this.gl!;
    const tex = this.texture(w, h, internal, type, data, linear);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { tex, fbo };
  }

  private checkTarget(t: Target) {
    const gl = this.gl!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return ok;
  }

  private uploadLogo(img: HTMLImageElement) {
    const gl = this.gl!;
    this.logoTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.logoTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    // Premultiplicado: los píxeles transparentes del PNG son negros y mancharían los bordes.
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  }

  /** Partículas del núcleo (muestreo del alfa del isotipo) + partículas de los anillos. */
  private buildParticles(img: HTMLImageElement) {
    const gl = this.gl!;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const cells = coarse ? this.opts.maxCells * 0.55 : this.opts.maxCells;
    const gc = Math.max(16, Math.round(Math.sqrt(cells * this.logoAspect)));
    const gr = Math.max(16, Math.round(gc / this.logoAspect));
    this.gridCols = gc;

    const c = document.createElement("canvas");
    c.width = gc;
    c.height = gr;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return false;
    ctx.drawImage(img, 0, 0, gc, gr);
    const px = ctx.getImageData(0, 0, gc, gr).data;

    const homes: number[] = [];
    for (let y = 0; y < gr; y++) {
      for (let x = 0; x < gc; x++) {
        if (px[(y * gc + x) * 4 + 3] > 110) homes.push((x + 0.5) / gc, (y + 0.5) / gr, 1);
      }
    }
    const ringCount = coarse ? Math.round(RING_PARTICLES * 0.7) : RING_PARTICLES;
    for (let r = 0; r < RINGS.length; r++) {
      for (let i = 0; i < ringCount; i++) homes.push(((i + Math.random() * 0.3) / ringCount) * Math.PI * 2, r, 2);
    }
    for (let k = 0; k < ARCS; k++) {
      for (let i = 0; i < ARC_POINTS; i++) homes.push(i / (ARC_POINTS - 1), k, 3);
    }

    const n = homes.length / 3;
    this.cols = Math.ceil(Math.sqrt(n));
    this.rows = Math.ceil(n / this.cols);
    this.count = this.cols * this.rows;

    const home = new Float32Array(this.count * 4);
    const state = new Float32Array(this.count * 4);
    for (let i = 0; i < n; i++) {
      const kind = homes[i * 3 + 2];
      home.set([homes[i * 3], homes[i * 3 + 1], Math.random(), kind], i * 4);
      // Estado inicial disperso: la intro forma núcleo y anillos.
      const a = Math.random() * Math.PI * 2;
      const r = (kind === 1 ? 0.08 : 0.15) + Math.random() * 0.35;
      state.set([(Math.cos(a) * r) / this.logoAspect, Math.sin(a) * r, 0, 0], i * 4);
    }

    this.homeTex = this.texture(this.cols, this.rows, gl.RGBA32F, gl.FLOAT, home, false);
    const { internal, type } = this.stateFormat!;
    this.state = [
      this.target(this.cols, this.rows, internal, type, state),
      this.target(this.cols, this.rows, internal, type, state),
    ];
    return this.checkTarget(this.state[0]);
  }

  // ───────────────────────────── Eventos ─────────────────────────────

  private resize() {
    if (!this.gl) return;
    this.dpr = this.lowRes ? 1 : Math.min(window.devicePixelRatio || 1, 2.5);
    const w = Math.max(1, Math.round(this.host.clientWidth * this.dpr));
    const h = Math.max(1, Math.round(this.host.clientHeight * this.dpr));
    if (w !== this.width || h !== this.height) {
      this.width = w;
      this.height = h;
      this.canvas.width = w;
      this.canvas.height = h;
    }
    // El núcleo se dimensiona para que la órbita mayor (con perspectiva) quepa.
    const maxR = Math.max(...RINGS.map((r) => r.radius));
    const extent = 2 * maxR * (PERSPECTIVE / (PERSPECTIVE - maxR)) * 1.04;
    const avail = Math.min(w, h) * (1 - 2 * this.opts.padding);
    let rh = avail / extent;
    let rw = rh * this.logoAspect;
    if (rw > avail) {
      rw = avail;
      rh = rw / this.logoAspect;
    }
    this.rect = [(w - rw) / 2, (h - rh) / 2, rw, rh];
  }

  private toLogo(clientX: number, clientY: number) {
    const b = this.host.getBoundingClientRect();
    const x = (clientX - b.left) * this.dpr;
    const y = (clientY - b.top) * this.dpr;
    const [rx, ry, rw, rh] = this.rect;
    return { x: (x - rx) / rw, y: (y - ry) / rh };
  }

  /** Actualiza el objetivo del puntero; activo solo cerca del sistema orbital. */
  private isOccluded(clientX: number, clientY: number) {
    if (!this.opts.occluders) return false;
    // El canvas tiene pointer-events: none, así que elementFromPoint devuelve lo que está encima.
    const el = document.elementFromPoint(clientX, clientY);
    return !!el?.closest(this.opts.occluders);
  }

  private track(clientX: number, clientY: number) {
    const p = this.toLogo(clientX, clientY);
    const dx = (p.x - 0.5) * this.logoAspect;
    const dy = p.y - 0.5;
    const near = Math.hypot(dx, dy) < 1.05 && !this.isOccluded(clientX, clientY);
    this.pointerTarget = p;
    if (near && !this.pointer.inside) {
      this.pointer.x = this.pointer.px = p.x;
      this.pointer.y = this.pointer.py = p.y;
    }
    this.pointer.inside = near;
  }

  /**
   * Rendimiento: el ratón puede emitir 120–1000 eventos/s. Aquí solo se guarda la
   * posición; el cálculo (que incluye `elementFromPoint`, una prueba de impacto
   * costosa) se hace como máximo una vez por frame, dentro de `frame()`.
   */
  private trackPending = false;

  private onPointerMove = (e: PointerEvent) => {
    this.lastClient = { x: e.clientX, y: e.clientY };
    this.trackPending = true;
  };

  private onScroll = () => {
    if (this.lastClient) this.trackPending = true;
  };

  private onPointerLeave = () => {
    this.trackPending = false;
    this.pointer.inside = false;
  };

  private onVisibility = () => {
    if (document.hidden) this.stop();
    else this.start();
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.fail("context-lost");
  };

  // ───────────────────────────── Bucle ─────────────────────────────

  private start() {
    if (!this.ready || this.running || this.destroyed || !this.visible || document.hidden) return;
    this.running = true;
    this.last = performance.now();
    this.lastScrollY = window.scrollY; // sin pico de "velocidad" tras una pausa
    this.raf = requestAnimationFrame(this.frame);
  }

  private stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  private frame = (now: number) => {
    if (this.destroyed || !this.gl) return;
    if (!this.visible) {
      this.running = false;
      return;
    }
    const dt = Math.min(Math.max((now - this.last) / 1000, 0), 1 / 30);
    this.last = now;
    this.time += dt;
    this.intro = Math.min(1, this.intro + dt / INTRO_SECONDS);

    if (this.trackPending && this.lastClient) {
      this.trackPending = false;
      this.track(this.lastClient.x, this.lastClient.y);
    }

    // Cursor suavizado + velocidad en logo-uv/seg.
    const p = this.pointer;
    p.px = p.x;
    p.py = p.y;
    const k = 1 - Math.exp(-dt * 22);
    p.x += (this.pointerTarget.x - p.x) * k;
    p.y += (this.pointerTarget.y - p.y) * k;
    const kv = 1 - Math.exp(-dt * 10);
    p.vx += ((dt > 0 ? (p.x - p.px) / dt : 0) - p.vx) * kv;
    p.vy += ((dt > 0 ? (p.y - p.py) / dt : 0) - p.vy) * kv;
    const vl = Math.hypot(p.vx, p.vy);
    if (vl > 3) {
      p.vx *= 3 / vl;
      p.vy *= 3 / vl;
    }

    // Profundidad de campo: con el fondo desenfocado basta resolución 1× (histéresis: sin parpadeo).
    const lowRes = this.lowRes ? dofState.amount > DOF_LOWRES_OFF : dofState.amount > DOF_LOWRES_ON;
    if (lowRes !== this.lowRes) {
      this.lowRes = lowRes;
      this.resize();
    }

    this.updateFlow(dt);
    this.updateOrbits(dt);
    this.step(dt);
    this.draw();
    this.raf = requestAnimationFrame(this.frame);
  };

  /** Velocidad de scroll (leída por frame: cubre rueda, trackpad y táctil) → flujo amortiguado. */
  private updateFlow(dt: number) {
    if (dt <= 0) return;
    const y = window.scrollY;
    const v = (y - this.lastScrollY) / dt;
    this.lastScrollY = y;
    // Suaviza la lectura cruda (la rueda llega a saltos).
    this.scrollV += (v - this.scrollV) * (1 - Math.exp(-dt * 12));
    const target = Math.min(FLOW_MAX, Math.max(FLOW_MIN, 1 + this.scrollV * FLOW_GAIN));
    const rate = Math.abs(target - 1) > Math.abs(this.flow - 1) ? FLOW_ATTACK : FLOW_RELEASE;
    this.flow += (target - this.flow) * (1 - Math.exp(-dt * rate));
  }

  /** Rotación 3D continua y chispas, integradas con el flujo del scroll. */
  private updateOrbits(dt: number) {
    // Con el scroll se multiplican el giro 360° de los anillos (hasta ~8×) y el flujo de energía (hasta 8×).
    this.orbitTime += dt * (1 + Math.abs(this.flow - 1));
    const ot = this.orbitTime;
    RINGS.forEach((r, i) => {
      rotation(r.base[0] + r.speed[0] * ot, r.base[1] + r.speed[1] * ot, r.base[2] + r.speed[2] * ot, this.ringMats, i * 9);
      this.sparkPhase[i] += r.spark * this.flow * dt;
      this.sparks[i] = this.sparkPhase[i]; // una sola chispa por anillo
    });
    const t = this.time;
    const phase = (t % PULSE_PERIOD) / PULSE_TRAVEL;
    this.pulse = phase <= 1 ? -0.25 + phase * 1.5 : -10;
  }

  private setOrbitUniforms(pr: Program) {
    const gl = this.gl!;
    gl.uniformMatrix3fv(pr.u["uRing[0]"] ?? null, false, this.ringMats);
    gl.uniform3f(pr.u.uRingR ?? null, RINGS[0].radius, RINGS[1].radius, RINGS[2].radius);
    gl.uniform1f(pr.u.uPersp ?? null, PERSPECTIVE);
    gl.uniform1f(pr.u.uAspect ?? null, this.logoAspect);
    gl.uniform3fv(pr.u.uSpark ?? null, this.sparks);
    gl.uniform1f(pr.u.uFlow ?? null, this.flow);
    gl.uniform1f(pr.u.uTime ?? null, this.time);
  }

  /** Pases de simulación: rastro y luego partículas (ambos ping-pong). */
  private step(dt: number) {
    const gl = this.gl!;
    const trail = this.trail!;
    const state = this.state!;
    const p = this.pointer;
    gl.bindVertexArray(this.vao);
    gl.disable(gl.BLEND);

    const tp = this.trailProg!;
    gl.useProgram(tp.prog);
    gl.bindFramebuffer(gl.FRAMEBUFFER, trail[1].fbo);
    gl.viewport(0, 0, TRAIL_SIZE, TRAIL_SIZE);
    this.bindTex(0, trail[0].tex, tp.u.uPrev);
    gl.uniform2f(tp.u.uRes ?? null, TRAIL_SIZE, TRAIL_SIZE);
    gl.uniform2f(tp.u.uA ?? null, p.px, p.py);
    gl.uniform2f(tp.u.uB ?? null, p.x, p.y);
    gl.uniform1f(tp.u.uDecay ?? null, Math.exp(-dt * 1.6));
    gl.uniform1f(tp.u.uRadius ?? null, 0.089);
    const speed = Math.hypot(p.vx, p.vy);
    gl.uniform1f(tp.u.uStrength ?? null, p.inside ? (0.06 + Math.min(speed * 0.35, 0.5)) * dt * 60 : 0);
    gl.uniform1f(tp.u.uAspect ?? null, this.logoAspect);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.trail = [trail[1], trail[0]];

    const sp = this.simProg!;
    gl.useProgram(sp.prog);
    gl.bindFramebuffer(gl.FRAMEBUFFER, state[1].fbo);
    gl.viewport(0, 0, this.cols, this.rows);
    this.bindTex(0, state[0].tex, sp.u.uState);
    this.bindTex(1, this.homeTex!, sp.u.uHome);
    this.bindTex(2, this.trail[0].tex, sp.u.uTrail);
    gl.uniform1f(sp.u.uDt ?? null, dt);
    gl.uniform2f(sp.u.uMouse ?? null, p.x, p.y);
    gl.uniform2f(sp.u.uMouseVel ?? null, p.vx, p.vy);
    gl.uniform1f(sp.u.uPointer ?? null, p.inside ? 1 : 0);
    this.setOrbitUniforms(sp);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.state = [state[1], state[0]];

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /**
   * Composición final: sombra/halo → anillos y arcos (mitad trasera) → núcleo
   * nítido con pulso del rayo (image pass) → partículas del núcleo + anillos y
   * arcos (mitad delantera). Alfa premultiplicado.
   */
  draw() {
    const gl = this.gl;
    if (!gl || !this.ready) return;
    const pal = PALETTES[this.opts.theme];
    const [rx, ry, rw, rh] = this.rect;

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.width, this.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindVertexArray(this.vao);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    // Zona negativa (detrás de la galería): se mide una vez por frame.
    this.neg = negativeLine(this.canvas);

    // 1. Sombra / halo detrás del núcleo (le da profundidad y lo separa del fondo).
    const ip = this.imageProg!;
    gl.useProgram(ip.prog);
    this.setNegativeUniforms(ip);
    this.bindTex(0, this.logoTex!, ip.u.uLogo);
    this.bindTex(1, this.trail![0].tex, ip.u.uTrail);
    gl.uniform2f(ip.u.uRes ?? null, this.width, this.height);
    gl.uniform1f(ip.u.uIntro ?? null, this.intro);
    gl.uniform1f(ip.u.uTime ?? null, this.time);
    gl.uniform3f(ip.u.uInk ?? null, pal.ink[0], pal.ink[1], pal.ink[2]);
    gl.uniform1f(ip.u.uRecolor ?? null, pal.recolor);
    gl.uniform3f(ip.u.uBrand ?? null, BRAND[0], BRAND[1], BRAND[2]);
    gl.uniform1i(ip.u.uMode ?? null, 0);
    gl.uniform1f(ip.u.uShadowScale ?? null, SHADOW_SCALE);
    gl.uniform2f(ip.u.uShadowOff ?? null, 0, -pal.shadowOffset);
    gl.uniform4f(ip.u.uShadow ?? null, pal.shadow[0], pal.shadow[1], pal.shadow[2], pal.shadow[3]);
    const sw = rw * SHADOW_SCALE;
    const sh = rh * SHADOW_SCALE;
    gl.uniform4f(ip.u.uRect ?? null, rx - (sw - rw) / 2, ry - (sh - rh) / 2, sw, sh);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // 2. Mitad trasera de anillos y arcos.
    this.particlesPass(0, pal);

    // 3. Núcleo nítido + pulso del rayo.
    gl.useProgram(ip.prog);
    this.bindTex(0, this.logoTex!, ip.u.uLogo);
    this.bindTex(1, this.trail![0].tex, ip.u.uTrail);
    gl.uniform1i(ip.u.uMode ?? null, 1);
    gl.uniform4f(ip.u.uRect ?? null, rx, ry, rw, rh);
    gl.uniform1f(ip.u.uPulse ?? null, this.pulse);
    gl.uniform3f(ip.u.uPulseCol ?? null, pal.pulse[0], pal.pulse[1], pal.pulse[2]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // 4. Partículas del núcleo + mitad delantera de anillos y arcos.
    this.particlesPass(1, pal);
    gl.disable(gl.BLEND);
  }

  private particlesPass(layer: 0 | 1, pal: Palette) {
    const gl = this.gl!;
    const [rx, ry, rw, rh] = this.rect;
    const pp = this.particleProg!;
    gl.useProgram(pp.prog);
    this.bindTex(0, this.state![0].tex, pp.u.uState);
    this.bindTex(1, this.homeTex!, pp.u.uHome);
    this.bindTex(2, this.trail![0].tex, pp.u.uTrail);
    this.bindTex(3, this.logoTex!, pp.u.uLogo);
    gl.uniform1i(pp.u.uCols ?? null, this.cols);
    gl.uniform1i(pp.u.uLayer ?? null, layer);
    gl.uniform4f(pp.u.uRect ?? null, rx, ry, rw, rh);
    gl.uniform2f(pp.u.uRes ?? null, this.width, this.height);
    gl.uniform1f(pp.u.uPointSize ?? null, Math.max(1.5, (rw / this.gridCols) * 1.35));
    gl.uniform1f(pp.u.uRingPoint ?? null, Math.max(1.4, 1.35 * this.dpr));
    gl.uniform1f(pp.u.uIntro ?? null, this.intro);
    gl.uniform3f(pp.u.uInk ?? null, pal.ink[0], pal.ink[1], pal.ink[2]);
    gl.uniform1f(pp.u.uRecolor ?? null, pal.recolor);
    gl.uniform4f(pp.u.uLine ?? null, pal.line[0], pal.line[1], pal.line[2], pal.line[3]);
    gl.uniform3f(pp.u.uSparkCol ?? null, pal.spark[0], pal.spark[1], pal.spark[2]);
    gl.uniform3f(pp.u.uArcCol ?? null, pal.arc[0], pal.arc[1], pal.arc[2]);
    gl.uniform1f(pp.u.uAdditive ?? null, pal.additive);
    this.setOrbitUniforms(pp);
    this.setNegativeUniforms(pp);
    gl.drawArrays(gl.POINTS, 0, this.count);
  }

  private setNegativeUniforms(pr: Program) {
    const gl = this.gl!;
    gl.uniform1f(pr.u.uNegLine ?? null, this.neg[0]);
    gl.uniform1f(pr.u.uNegRamp ?? null, this.neg[1]);
  }

  private bindTex(unit: number, tex: WebGLTexture, loc: WebGLUniformLocation | null | undefined) {
    const gl = this.gl!;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (loc) gl.uniform1i(loc, unit);
  }
}

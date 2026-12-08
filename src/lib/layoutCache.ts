/**
 * Medición de rectángulos para los bucles WebGL.
 *
 * En SCM PRO las columnas del Hero se mueven con parallax ligado al scroll, así
 * que un rect cacheado + desfase de scroll quedaría desalineado: `read()` mide en
 * vivo, pero como máximo una vez por frame por elemento.
 */
export type ViewportRect = { left: number; top: number; width: number; height: number };

export interface TrackedLayout {
  read(out: ViewportRect): boolean;
  measure(): void;
  dispose(): void;
}

export function trackLayout(el: Element): TrackedLayout {
  const cache: ViewportRect = { left: 0, top: 0, width: 0, height: 0 };
  let stamp = -1;
  let disposed = false;

  const measure = () => {
    const r = el.getBoundingClientRect();
    cache.left = r.left;
    cache.top = r.top;
    cache.width = r.width;
    cache.height = r.height;
    stamp = frameStamp();
  };

  return {
    read(out) {
      if (disposed || !el.isConnected) return false;
      if (stamp !== frameStamp()) measure();
      out.left = cache.left;
      out.top = cache.top;
      out.width = cache.width;
      out.height = cache.height;
      return true;
    },
    measure,
    dispose() {
      disposed = true;
    },
  };
}

/** Marca de frame: cambia en cada frame de animación (y en cada tarea fuera de rAF). */
let currentStamp = 0;
let stampScheduled = false;
function frameStamp() {
  if (!stampScheduled && typeof window !== "undefined") {
    stampScheduled = true;
    requestAnimationFrame(() => {
      stampScheduled = false;
      currentStamp++;
    });
  }
  return currentStamp;
}

/**
 * Ejecuta `cb` cuando el scroll lleva `quietMs` quieto y el navegador está ocioso.
 * Devuelve la función de cancelación.
 */
export function whenScrollIdle(cb: () => void, quietMs = 160): () => void {
  let timer: number | null = null;
  let idleId: number | null = null;
  let done = false;

  const fire = () => {
    window.removeEventListener("scroll", onScroll);
    if ("requestIdleCallback" in window) {
      idleId = window.requestIdleCallback(() => {
        done = true;
        cb();
      }, { timeout: 500 });
    } else {
      done = true;
      cb();
    }
  };
  const arm = () => {
    if (timer !== null) window.clearTimeout(timer);
    timer = window.setTimeout(fire, quietMs);
  };
  const onScroll = () => arm();

  window.addEventListener("scroll", onScroll, { passive: true });
  arm();

  return () => {
    if (done) return;
    window.removeEventListener("scroll", onScroll);
    if (timer !== null) window.clearTimeout(timer);
    if (idleId !== null) window.cancelIdleCallback(idleId);
  };
}

/**
 * Inicialización WebGL escalonada: cada capa obtiene su propio hueco en los
 * primeros ~300 ms tras la carga (en tiempo ocioso), nunca durante el scroll.
 */
const SLOT_MS = 60;
let nextSlot = 0;

export function scheduleGLInit(cb: () => void): () => void {
  const delay = Math.min(nextSlot * SLOT_MS, 300);
  nextSlot++;
  let idleId: number | null = null;
  const timer = window.setTimeout(() => {
    if ("requestIdleCallback" in window) {
      idleId = window.requestIdleCallback(() => cb(), { timeout: 400 });
    } else {
      cb();
    }
  }, delay);
  return () => {
    window.clearTimeout(timer);
    if (idleId !== null) window.cancelIdleCallback(idleId);
  };
}

/**
 * Fuerza la compilación perezosa del driver dibujando cada programa una vez en un
 * píxel recortado; luego limpia el destino para no dejar rastro.
 */
export function warmPrograms(
  gl: WebGL2RenderingContext,
  vao: WebGLVertexArrayObject,
  programs: WebGLProgram[],
  framebuffer: WebGLFramebuffer | null,
) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.bindVertexArray(vao);
  gl.enable(gl.SCISSOR_TEST);
  gl.scissor(0, 0, 1, 1);
  for (const p of programs) {
    gl.useProgram(p);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.disable(gl.SCISSOR_TEST);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}

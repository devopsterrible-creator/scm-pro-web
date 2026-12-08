/**
 * Un único requestAnimationFrame compartido por todas las capas WebGL.
 *
 * Cada tarea devuelve `false` para dormirse; `wake()` la reactiva. Con `target`,
 * un IntersectionObserver la pausa mientras el elemento está fuera de pantalla
 * (nada se recrea: solo se deja de llamar al callback).
 */
export type FrameCallback = (now: number) => boolean | void;

export interface FrameTask {
  wake(): void;
  dispose(): void;
  readonly inView: boolean;
  readonly awake: boolean;
}

type SubscribeOptions = {
  target?: Element | null;
  rootMargin?: string;
  awake?: boolean;
};

class Task implements FrameTask {
  awake: boolean;
  inView = true;
  disposed = false;
  private io: IntersectionObserver | null = null;

  constructor(
    private manager: RafManager,
    readonly cb: FrameCallback,
    opts: SubscribeOptions,
  ) {
    this.awake = opts.awake ?? true;
    if (opts.target && typeof IntersectionObserver !== "undefined") {
      this.inView = false;
      this.io = new IntersectionObserver(
        ([entry]) => {
          this.inView = entry.isIntersecting;
          if (this.inView && this.awake) this.manager.kick();
        },
        { rootMargin: opts.rootMargin ?? "0px" },
      );
      this.io.observe(opts.target);
    }
  }

  wake() {
    if (this.disposed) return;
    this.awake = true;
    this.manager.kick();
  }

  dispose() {
    this.disposed = true;
    this.io?.disconnect();
    this.io = null;
    this.manager.remove(this);
  }
}

class RafManager {
  private tasks = new Set<Task>();
  private raf: number | null = null;

  subscribe(cb: FrameCallback, opts: SubscribeOptions = {}): FrameTask {
    const task = new Task(this, cb, opts);
    this.tasks.add(task);
    if (task.awake) this.kick();
    return task;
  }

  remove(task: Task) {
    this.tasks.delete(task);
  }

  kick() {
    if (this.raf === null && typeof window !== "undefined") {
      this.raf = requestAnimationFrame(this.tick);
    }
  }

  private tick = (now: number) => {
    this.raf = null;
    let anyAwake = false;
    for (const task of this.tasks) {
      if (!task.awake || !task.inView || task.disposed) continue;
      if (task.cb(now) === false) task.awake = false;
      else anyAwake = true;
    }
    if (anyAwake) this.kick();
  };
}

let manager: RafManager | null = null;

export function getRafManager(): RafManager {
  manager ??= new RafManager();
  return manager;
}

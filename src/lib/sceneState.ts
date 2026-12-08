/**
 * Estado mutable compartido (sin React) entre el cursor de cristal líquido y las
 * superficies que refractan: el cursor escribe el puntero suavizado y la
 * activación gradual; cada `LiquidGlassSurfaceCanvas` lo lee en su frame.
 */
export type FluidPointer = {
  active: boolean;
  clientX: number;
  clientY: number;
  smoothX: number;
  smoothY: number;
  prevSmoothX: number;
  prevSmoothY: number;
  vx: number;
  vy: number;
  speed: number;
  radiusPx: number;
  energy: number;
  lastMoveTime: number;
  /** 0 → 1: crece con movimiento sostenido y se disipa al detenerse. */
  activation: number;
};

export type WakePoint = { x: number; y: number; nx: number; ny: number; strength: number };

export const sceneState = {
  fluidPointer: {
    active: false,
    clientX: 0,
    clientY: 0,
    smoothX: 0,
    smoothY: 0,
    prevSmoothX: 0,
    prevSmoothY: 0,
    vx: 0,
    vy: 0,
    speed: 0,
    radiusPx: 0,
    energy: 0,
    lastMoveTime: 0,
    activation: 0,
  } as FluidPointer,
  fluidWake: Array.from({ length: 8 }, (): WakePoint => ({ x: 0, y: 0, nx: 0, ny: 0, strength: 0 })),
  fluidEnergy: 0,
  pointerSpeed: 0,
};

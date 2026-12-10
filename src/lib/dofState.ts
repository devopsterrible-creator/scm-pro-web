/**
 * Profundidad de campo del Hero compacto (móvil/tablet), compartida sin React.
 *
 * StageLayer escribe el desenfoque del isotipo (0 = enfocado, 1 = máximo) según
 * el scroll; LiquidEngine lo lee en su frame para bajar su resolución cuando el
 * isotipo está desenfocado (el blur oculta el detalle y así el filtro procesa
 * muchos menos píxeles). Las partículas (RedParticleField) no lo usan.
 * En escritorio siempre vale 0.
 */
export const dofState = {
  amount: 0,
};

/** Desde este desenfoque el motor del isotipo dibuja a 1× (con histéresis). */
export const DOF_LOWRES_ON = 0.35;
export const DOF_LOWRES_OFF = 0.2;

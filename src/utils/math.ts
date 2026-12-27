/** Pure numeric helpers shared by the timeline, camera and effect code. */

export const clamp = (value: number, min = 0, max = 1): number =>
  value < min ? min : value > max ? max : value;

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Normalised position of `value` between `a` and `b`, clamped to 0..1. */
export const range = (a: number, b: number, value: number): number =>
  a === b ? (value < a ? 0 : 1) : clamp((value - a) / (b - a));

export const smoothstep = (a: number, b: number, value: number): number => {
  const t = range(a, b, value);
  return t * t * (3 - 2 * t);
};

export const smootherstep = (a: number, b: number, value: number): number => {
  const t = range(a, b, value);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

/** Smooth 0 -> 1 -> 0 envelope across [a, b], peaking at the midpoint. */
export const bump = (a: number, b: number, value: number): number => {
  const s = Math.sin(range(a, b, value) * Math.PI);
  return s * s;
};

/** Frame-rate independent exponential approach. */
export const damp = (current: number, target: number, lambda: number, delta: number): number =>
  lerp(current, target, 1 - Math.exp(-lambda * Math.max(0, delta)));

export const isFiniteTuple = (tuple: readonly number[]): boolean => tuple.every(Number.isFinite);

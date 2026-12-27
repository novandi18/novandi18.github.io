import { bump, clamp, lerp, smootherstep, smoothstep } from '../../utils/math';

/** Dramatic state of Chapter I. A pure function of scroll, so the shot is fully reversible. */
export interface HeroState {
  progress: number;
  /** Luminous output of the seam: 0.55 at rest, ~1.6 at the pulse. */
  seamPower: number;
  /** How far Disruption's crust has been pulled apart, 0..1. */
  fracture: number;
  /** Single controlled pulse, 0 -> 1 -> 0. */
  pulse: number;
  /** Expanding shockwave front, 0..1. */
  shock: number;
  /** Arcane gate draw-on, 0..1. */
  gate: number;
  /** How far the gate has dilated around the camera path, 0..1. */
  gateOpen: number;
  /** Radius of the clear tunnel opened through the seam, world units. */
  aperture: number;
}

export function evaluateHero(progress: number): HeroState {
  const p = clamp(Number.isFinite(progress) ? progress : 0);
  const approach = smoothstep(0.2, 0.7, p);
  const ignition = smootherstep(0.68, 0.84, p);
  const pulse = bump(0.72, 0.92, p);
  return {
    progress: p,
    seamPower: lerp(0.62, 0.85, approach) + ignition * 0.25 + pulse * 0.65,
    fracture: lerp(0.3, 0.62, approach) + ignition * 0.38,
    pulse,
    shock: clamp((p - 0.77) / 0.19),
    gate: smoothstep(0.58, 0.8, p),
    gateOpen: smootherstep(0.7, 0.9, p),
    aperture: 0.4 * smootherstep(0.74, 0.95, p),
  };
}

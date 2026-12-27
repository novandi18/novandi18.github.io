import { Vector3 } from 'three';
import type { Vec3Tuple } from '../../../engine/contracts';

/**
 * Where things are in the deep sky. Nebula, stars and dust all read this one map, so star
 * clusters sit inside their glowing cavities and the star band follows the gas.
 *
 * Positions are in "nebula space": the viewer is at the origin and the clouds live 2 to 6 units
 * away. Only direction survives into the frame, so distance is purely a sculpting tool.
 */
interface NebulaLight {
  position: Vec3Tuple;
  /** Softening radius of the inverse-square falloff. */
  radius: number;
  /** Radius of the hollow it has blown in the dust; 0 leaves it buried, seen only through gaps. */
  cavity: number;
  color: Vec3Tuple;
}

/** Pole of the galactic band. The band climbs through -z (the hero view) leaning to the right. */
export const BAND_NORMAL: Vec3Tuple = new Vector3(0.905, -0.4, 0.14).normalize().toArray() as Vec3Tuple;

/**
 * Embedded light sources. Most sit behind or inside dust, so what the viewer sees is lit rims
 * and glowing pockets rather than the lamps themselves.
 */
export const NEBULA_LIGHTS: readonly NebulaLight[] = [
  // The Rise, seen behind the seam: a violet cavity over an indigo root, one dusty-rose shoulder.
  { position: [0.5, 0.74, -3.3], radius: 0.5, cavity: 0.5, color: [0.235, 0.18, 0.7] },
  { position: [0.1, 0.02, -3.5], radius: 0.55, cavity: 0.55, color: [0.1, 0.12, 0.5] },
  { position: [-0.1, -1.4, -3.05], radius: 0.5, cavity: 0.5, color: [0.09, 0.09, 0.42] },
  { position: [1.3, 1.72, -2.75], radius: 0.42, cavity: 0.42, color: [0.15, 0.075, 0.27] },
  { position: [1.05, 0.55, -3.45], radius: 0.4, cavity: 0.4, color: [0.1, 0.1, 0.44] },
  // +x: cool blue curtains. The near lamp gives Chapter II its mass, left of the copy; the far
  // one burns below the star, so the sky between them stays quiet behind the text.
  { position: [2.15, -0.35, -2.95], radius: 0.6, cavity: 0.4, color: [0.04, 0.13, 0.46] },
  { position: [3.6, 0.7, 0.35], radius: 0.8, cavity: 0.35, color: [0.06, 0.18, 0.5] },
  // -x: red-violet embers burning behind a broken crust, strongest right of the copy.
  { position: [-2.45, -0.3, -2.75], radius: 0.6, cavity: 0, color: [0.6, 0.07, 0.17] },
  { position: [-2.95, 0.75, -2.35], radius: 0.7, cavity: 0, color: [0.3, 0.05, 0.36] },
  { position: [-3.9, 0.3, 0.55], radius: 0.85, cavity: 0, color: [0.32, 0.06, 0.3] },
  // +z: sparse gold.
  { position: [0.75, -0.1, 3.7], radius: 0.8, cavity: 0.3, color: [0.56, 0.33, 0.1] },
];

export const LIGHT_COUNT = NEBULA_LIGHTS.length;

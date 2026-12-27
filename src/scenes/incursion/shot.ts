import { Vector3 } from 'three';
import type { CameraPose, Vec3Tuple } from '../../engine/contracts';

/**
 * Blocking for Chapter I. World units: one planet radius = 1.
 * The camera looks down -z; Creation is camera-left, Disruption camera-right.
 */
export const CREATION: { center: Vec3Tuple; radius: number } = { center: [-1.36, -0.3, 0], radius: 1 };
export const DISRUPTION: { center: Vec3Tuple; radius: number } = { center: [1.02, 0.36, -0.55], radius: 1 };

/** Distant star: high, right and slightly behind the worlds, so both read as lit crescents. */
export const SUN_DIRECTION: Vec3Tuple = [0.8, 0.42, -0.3];

/** Distance of the arcane gate from the seam along its b axis: ahead of both worlds, so it never clips them. */
export const GATE_DEPTH = 1.32;

const a = new Vector3(...CREATION.center);
const b = new Vector3(...DISRUPTION.center);
const across = new Vector3().subVectors(b, a).normalize();
// Midpoint of the empty gap between the two surfaces (not between the centres).
const mid = new Vector3()
  .addScaledVector(a, 0.5)
  .addScaledVector(b, 0.5)
  .addScaledVector(across, (CREATION.radius - DISRUPTION.radius) * 0.5);
const along = new Vector3(0, 1, 0).addScaledVector(across, -across.y).normalize();
const depth = new Vector3().crossVectors(across, along).normalize();

/** Orthonormal seam frame: n across the gap, t along the seam (up), b toward the camera. */
export const SEAM = {
  mid: mid.toArray() as Vec3Tuple,
  n: across.toArray() as Vec3Tuple,
  t: along.toArray() as Vec3Tuple,
  b: depth.toArray() as Vec3Tuple,
  halfLength: 1.7,
  /** Clear distance between the two surfaces at their closest approach. */
  gap: a.distanceTo(b) - CREATION.radius - DISRUPTION.radius,
} as const;

/** Camera keys over the chapter's local progress. */
export const HERO_CAMERA: ReadonlyArray<{ at: number; pose: CameraPose }> = [
  { at: 0, pose: { position: [-0.36, -0.3, 2.66], target: [-0.2, 0.05, 0], fov: 42 } },
  { at: 0.25, pose: { position: [-0.33, -0.26, 2.5], target: [-0.19, 0.05, 0], fov: 42 } },
  { at: 0.7, pose: { position: [-0.2, -0.06, 2.02], target: [-0.14, 0.04, -0.3], fov: 43 } },
  { at: 0.86, pose: { position: [-0.17, 0.02, 1.2], target: [-0.17, 0.03, -1.4], fov: 45 } },
  { at: 1, pose: { position: [-0.17, 0.03, -2.4], target: [-0.17, 0.03, -6], fov: 46 } },
];

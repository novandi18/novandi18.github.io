import { Vector3 } from 'three';
import type { CameraPose, Vec3Tuple } from '../../engine/contracts';
import { compose } from '../../engine/timeline/compose';

/**
 * Blocking for Chapter III. World units: one planet radius = 1, as in Chapter I.
 * Seen from the camera's path the world covers the star itself, so its limb burns and its body stays
 * black. The star keeps its place in the sky; only the camera and the world are arranged around it.
 */
export const DISRUPTOR: { center: Vec3Tuple } = { center: [3.1, 1.0, -9.0] };

const up = new Vector3(0, 1, 0);
/** Normal of the plane the world broke along: the fissure leans away from the star, whose limb stays whole. */
const across = new Vector3(0.68, 0.3, 0.67).normalize();
/** Where it gapes widest: between the reading positions and the top, where the camera crosses it. */
const opening = new Vector3(-0.62, 0.22, 0.75).projectOnPlane(across).normalize();

export const FISSURE = {
  across,
  opening,
  /** Along the fissure at its widest point, climbing. */
  along: new Vector3().crossVectors(across, opening).normalize(),
  angle: 0.085,
  slide: 0.02,
  gorge: 0.26,
};
if (FISSURE.along.dot(up) < 0) FISSURE.along.negate();

/** From above the fissure at `degrees`, looking down its length to a point `ahead` on the melt. */
function lookAlong(radii: number, degrees: number, ahead: number): Pick<CameraPose, 'position' | 'target'> {
  return { position: besideFissure(radii, degrees), target: besideFissure(0.86, degrees + ahead) };
}

/** World position `radii` from the centre, `degrees` along the fissure from its widest point, `off` beside it. */
export function besideFissure(radii: number, degrees: number, off = 0): Vec3Tuple {
  const angle = (degrees * Math.PI) / 180;
  const at = new Vector3(...DISRUPTOR.center)
    .addScaledVector(FISSURE.opening, radii * Math.cos(angle))
    .addScaledVector(FISSURE.along, radii * Math.sin(angle))
    .addScaledVector(FISSURE.across, off);
  return [at.x, at.y, at.z];
}

/**
 * Camera keys in story units. The world holds the right while the copy scrolls on the left, then
 * trades sides with it; afterwards the camera drops toward the fissure and leaves along it.
 */
export const DISRUPTOR_CAMERA: ReadonlyArray<{ at: number; pose: CameraPose }> = [
  { at: 2.13, pose: compose([0.12, -0.1, -6.98], DISRUPTOR.center, [0.4, -0.03], 42) },
  { at: 2.5, pose: compose([0.6, 0.09, -7.05], DISRUPTOR.center, [0.4, -0.04], 42) },
  { at: 2.8, pose: compose(besideFissure(2.55, 5), DISRUPTOR.center, [-0.55, -0.05], 41) },
  { at: 2.97, pose: compose(besideFissure(2.3, 14), DISRUPTOR.center, [-0.55, -0.12], 42) },
  { at: 3.12, pose: { ...lookAlong(1.42, 44, 46), fov: 50 } },
  { at: 3.22, pose: { ...lookAlong(1.19, 78, 42), fov: 56 } },
  { at: 3.33, pose: { position: [2.95, 2.3, -10.35], target: [4.5, 3.0, -14.4], fov: 50 } },
];

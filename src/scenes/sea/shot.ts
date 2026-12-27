import { Matrix4, Vector3 } from 'three';
import type { CameraPose } from '../../engine/contracts';
import { fromReader, tuple } from '../constellation';
import { CHRONICLES_CAMERA } from '../chronicles/shot';

/**
 * Blocking for Chapters VI and VII, which share one place: a black sea without wind, at the far side
 * of the doorway. The pictures travel over it on a great ring. When the last has gone the ring draws
 * itself together, stands up on the water, and the way back to the two worlds opens in it.
 */
const arrival = CHRONICLES_CAMERA[CHRONICLES_CAMERA.length - 1]!.pose;
const UP = new Vector3(0, 1, 0);
const AHEAD = new Vector3(...arrival.target).sub(new Vector3(...arrival.position)).setY(0).normalize();
const ASIDE = new Vector3().crossVectors(AHEAD, UP);
const ORIGIN = fromReader(1.16, 0, 3.7);
/** The visitor's eyes are this far above the water. */
const EYE = 0.8;
export const LEVEL = ORIGIN.y - EYE;

/** Across, above the water, and out from where the visitor steps through the door. */
export const atSea = (across: number, height: number, out: number): Vector3 =>
  ORIGIN.clone().addScaledVector(ASIDE, across).addScaledVector(AHEAD, out).setY(LEVEL + height);

/** Camera at a point, aimed `up` degrees over the horizon and `turned` degrees to the right. */
const stand = (across: number, height: number, out: number, up: number, turned: number, fov: number, lower = 0): CameraPose => {
  const [rise, side] = [Math.tan((up * Math.PI) / 180) * 10, Math.tan((turned * Math.PI) / 180) * 10];
  return { position: tuple(atSea(across, height, out)), target: tuple(atSea(across + side, height + rise, out + 10)), fov, lower };
};

export const SEA_CAMERA: ReadonlyArray<{ at: number; pose: CameraPose }> = [
  { at: 5.32, pose: stand(0, EYE, 0.3, 4.4, 0, 46) },
  { at: 5.76, pose: stand(0.05, EYE, 0.7, 4.4, 0, 46) },
  { at: 6.1, pose: stand(0.12, 0.74, 1.1, 5.0, 0, 46, 14) },
  { at: 6.45, pose: stand(0.3, 0.66, 1.6, 5.4, 0, 45, 26) },
  { at: 7, pose: stand(0.45, 0.62, 2.2, 5.4, 0, 44, 26) },
];

/** Orthonormal frame of a disc facing `normal`, with its own up as near to the world's as it can be. */
const facing = (normal: Vector3): Matrix4 => {
  const side = new Vector3().crossVectors(UP, normal).normalize();
  return new Matrix4().makeBasis(side, new Vector3().crossVectors(normal, side), normal.clone().normalize());
};

/** The ring while it carries the pictures: its middle, its radius, its height over the water. */
export const CAROUSEL = { middle: atSea(2.65, 0.05, 11.6), radius: 6.4 } as const;
/** Lying flat, with its zero toward the visitor. */
export const FLAT = new Matrix4().makeBasis(ASIDE, AHEAD, UP);

/** The ring once it stands. It dips into the water, and its mirror image completes the figure. */
export const STANDING = { radius: 1.17, middle: atSea(2.06, 1.02, 7.6) } as const;
/** In a narrow frame it stands in the middle, over the copy. */
export const STANDING_NARROW = atSea(0.44, 1.02, 11.8);
export const UPRIGHT = facing(new Vector3().subVectors(atSea(0.9, 1.02, 1.8), STANDING.middle).setY(0).normalize());

/** What is seen through it: the two worlds of Chapter I and the seam between them, before the gate appears. */
export const FIRST_SIGHT = { story: 0.5, pose: { position: [-0.42, 0.0, 4.5], target: [-0.42, 0.0, 0], fov: 46 } } as const;
export { AHEAD, ASIDE };

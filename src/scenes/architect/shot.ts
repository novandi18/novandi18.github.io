import { Vector3 } from 'three';
import type { CameraPose, Vec3Tuple } from '../../engine/contracts';
import { compose } from '../../engine/timeline/compose';

/**
 * Blocking for Chapter II. World units: one planet radius = 1, as in Chapter I.
 * Until the camera clears the breach, this world hides behind the limb of Creation.
 */
export const ARCHITECT: { center: Vec3Tuple } = { center: [-2.9, -0.1, -7.15] };

/** Turns the star toward the camera's side, so this world shows its day. */
export const KEY_SHIFT = new Vector3(0.05, 0.05, 0.4);

/** The molten side of the next world, whose light falls on the wreckage. Follows DISRUPTOR and FISSURE. */
export const NEXT_LIGHT: Vec3Tuple = [2.6, 1.2, -8.3];

/** Horizontal direction from this world to the reader, halfway through the chapter. */
export const VIEW: Vec3Tuple = [2.75, 0, 2.4];

/** The instrument breaks as the chapter ends; the pieces are carried ahead to the next world. */
export const BREAK: { from: number; length: number; gone: number; stream: Vec3Tuple } = {
  from: 1.78,
  length: 0.24,
  /** The last piece has crumbled away by here. */
  gone: 2.42,
  stream: [2.9, 0.15, -1.0],
};

/**
 * Where Chapter I hands over the camera. The curve looks one key ahead, so this position also shapes
 * the end of the approved flight: y and z continue it at 0.14 and -3.6 per unit of story, and must.
 */
const HANDOVER: Vec3Tuple = [0.15, 0.0552, -3.048];

/**
 * Camera keys in story units. The planet keeps to the left third while the copy scrolls on the
 * right; between arrival and departure the camera travels about 18 degrees around it.
 */
export const ARCHITECT_CAMERA: ReadonlyArray<{ at: number; pose: CameraPose }> = [
  { at: 1.18, pose: compose(HANDOVER, ARCHITECT.center, [-0.54, 0.02], 41) },
  { at: 1.42, pose: compose([0.2, 0.42, -4.35], ARCHITECT.center, [-0.78, 0.0], 42) },
  { at: 1.8, pose: compose([0.38, 0.42, -4.9], ARCHITECT.center, [-0.8, -0.02], 42) },
];

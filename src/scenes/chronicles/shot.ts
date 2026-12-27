import { Vector3 } from 'three';
import type { CameraPose } from '../../engine/contracts';
import { fromReader, READER_POSE, tuple } from '../constellation';

/**
 * Blocking for Chapter V. All copy keeps to the left, so the chart keeps the right from the first role
 * to the last credential. The camera hardly moves until the chart has become a doorway; then it goes through.
 */
const stand = (x: number, y: number, away: number, aim: readonly [number, number, number], fov: number): CameraPose => ({
  position: tuple(fromReader(x, y, away)),
  target: tuple(fromReader(...aim)),
  fov,
});

/** The whole chart, seen from further off: its own middle, where that stands, its scale in height and in width, and how far it turns. */
export const OVERVIEW = { pivot: new Vector3(0.05, -2.08, -1.45), middle: fromReader(1.17, -0.09, 3.25), scale: 0.425, spread: 0.60, turn: [0.42, 1.06] as const };

/** Middle of the doorway the chart folds into, its half height, and how far it is turned to let the reader look in. */
export const DOORWAY = { middle: fromReader(1.0, 0.05, 2.6), size: 0.68, turn: 0.24 };

export const CHRONICLES_CAMERA: ReadonlyArray<{ at: number; pose: CameraPose }> = [
  { at: 4.14, pose: READER_POSE },
  { at: 4.6, pose: stand(0.06, 0.02, 0.04, [0.05, 0.02, 4], 48) },
  { at: 4.97, pose: stand(0.10, 0.0, 0.10, [0.07, 0.0, 4], 48) },
  { at: 5.1, pose: stand(1.0, 0.03, 2.84, [1.13, 0.0, 7], 50) },
  { at: 5.18, pose: stand(1.14, 0.02, 3.55, [0.80, -0.06, 8.6], 50) },
];

/** Soft light on the instruments, from the reader's side. */
export const READER_LIGHT = new Vector3().subVectors(fromReader(-0.55, 0.5, -0.7), fromReader(0, 0, 0)).normalize();

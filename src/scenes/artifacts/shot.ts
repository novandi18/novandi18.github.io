import { Matrix4, Vector3 } from 'three';
import type { CameraPose, Vec3Tuple } from '../../engine/contracts';
import { MonotoneCurve } from '../../utils/curve';
import { smootherstep } from '../../utils/math';
import { fromReader, starAt } from '../constellation';

/**
 * Blocking for Chapter IV. The camera comes up out of the fissure and all but stops; the relics stand
 * on a wide orbit in the left half of the frame, and it is the orbit that turns.
 */
export const ARRIVAL: CameraPose = { position: [2.95, 2.3, -10.35], target: [4.5, 3.0, -14.4], fov: 50 };

const eye = new Vector3(...ARRIVAL.position);
const [right, up, back] = [new Vector3(), new Vector3(), new Vector3()];
new Matrix4().lookAt(eye, new Vector3(...ARRIVAL.target), new Vector3(0, 1, 0)).extractBasis(right, up, back);

/** A place given as the camera sees it on arrival: right, up and away, in world units. */
const seen = (x: number, y: number, away: number): Vector3 =>
  eye.clone().addScaledVector(right, x).addScaledVector(up, y).addScaledVector(back, -away);

const TILT = (18 * Math.PI) / 180;
export const ORBIT = {
  /** World units per relic unit. */
  scale: 0.285,
  radius: 1.3,
  /** Toward the reader, along the orbit, and its axis. */
  front: back.clone().multiplyScalar(Math.cos(TILT)).addScaledVector(up, -Math.sin(TILT)),
  side: right.clone(),
  axis: up.clone().multiplyScalar(Math.cos(TILT)).addScaledVector(back, Math.sin(TILT)),
  /** Where the relic being read stands. */
  reading: seen(-0.60, -0.03, 1.25),
};
/** Turns a relic's front from the orbit toward the camera. */
export const FACING = Math.atan2(0.60, 1.25);
export const ORBIT_CENTER = ORBIT.reading.clone().addScaledVector(ORBIT.front, -ORBIT.radius);

const pose = (x: number, y: number, away: number, aim: Vec3Tuple, fov: number): CameraPose => ({
  position: seen(x, y, away).toArray() as Vec3Tuple,
  target: seen(...aim).toArray() as Vec3Tuple,
  fov,
});

/**
 * While the camera is still climbing out of the fissure the orbit hangs far off, above the crest, and
 * comes to meet it. Each row places it by its picture: over the rock, a little left of the middle.
 */
const APPROACH = [
  [3.03, 3.38, -0.95, -5.29],
  [3.1, 2.46, -1.04, -2.32],
  [3.15, 2.27, -1.45, -1.60],
  [3.2, 2.29, -2.71, -0.54],
  [3.24, 1.84, -2.33, -0.09],
  [3.28, 0.84, -0.78, -0.26],
  [3.33, 0, 0, 0],
] as const;
const path = ([1, 2, 3] as const).map((axis) => new MonotoneCurve(APPROACH.map(([at]) => at), APPROACH.map((row) => row[axis])));

/** Moves the middle of the orbit from its final place to where it is at `story`. */
export function approach(story: number, out: Vector3): Vector3 {
  return out.set(path[0]!.at(story), path[1]!.at(story), path[2]!.at(story)).add(ORBIT_CENTER);
}

/**
 * The relics leave to become the first stars of Chapter V, each on a way of its own: when it goes, how
 * long it takes, and the two places that bend its path. The ways were laid out on the screen, so that
 * no two relics cross and none passes behind the title coming up on the left.
 */
const RELEASE = [
  { leaves: 3.866, takes: 0.150, by: seen(0.95, 0.05, 1.9), over: fromReader(1.25, 0.03, 2.1) },
  { leaves: 3.948, takes: 0.130, by: seen(0.55, 0.45, 2.6), over: fromReader(1.40, -0.05, 2.7) },
  { leaves: 3.940, takes: 0.140, by: seen(-2.0, -0.40, 2.0), over: fromReader(0.42, -0.75, 1.9) },
  { leaves: 3.908, takes: 0.140, by: seen(-0.05, -0.25, 1.5), over: fromReader(0.75, -0.80, 1.9) },
  { leaves: 3.866, takes: 0.140, by: seen(0.55, -0.35, 1.45), over: fromReader(0.95, -0.90, 1.9) },
] as const;
const star = new Vector3();

/** Carries relic `i` from its place on the orbit toward its star. Returns how far it has come, 0..1. */
export function release(i: number, story: number, place: Vector3): number {
  const { leaves, takes, by, over } = RELEASE[i]!;
  const gone = smootherstep(leaves, leaves + takes, story), left = 1 - gone;
  place.multiplyScalar(left ** 3).addScaledVector(by, 3 * gone * left * left)
    .addScaledVector(over, 3 * gone * gone * left).addScaledVector(starAt(i, star), gone ** 3);
  return gone;
}

/** Soft light from behind the reader's left shoulder. */
export const READER = right.clone().multiplyScalar(-0.50).addScaledVector(up, 0.46).addScaledVector(back, 0.73).normalize();

export const ARTIFACTS_CAMERA: ReadonlyArray<{ at: number; pose: CameraPose }> = [
  { at: 3.86, pose: pose(-0.035, 0.012, 0.05, [-0.01, 0.0, 4.4], 49) },
];

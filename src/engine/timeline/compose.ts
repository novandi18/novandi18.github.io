import { Matrix4, Quaternion, Vector3 } from 'three';
import type { CameraPose, Vec3Tuple } from '../contracts';

const UP = new Vector3(0, 1, 0);
const REFERENCE_ASPECT = 16 / 9;

/**
 * Authors a pose by its picture instead of by its aim: the camera stands at `from` and turns, without
 * rolling, until `subject` sits at `at` in the frame. `at` is in normalised device coordinates at the
 * reference aspect: -1..1 from left to right and from bottom to top.
 */
export function compose(from: Vec3Tuple, subject: Vec3Tuple, at: readonly [number, number], fov: number): CameraPose {
  const eye = new Vector3(...from);
  const wanted = new Vector3(...subject).sub(eye).normalize();
  const half = Math.tan((fov * Math.PI) / 360);
  const inFrame = new Vector3(at[0] * half * REFERENCE_ASPECT, at[1] * half, -1).normalize();
  const forward = wanted.clone();
  const matrix = new Matrix4();
  const correction = new Quaternion();
  const seen = new Vector3();
  // Turning the camera also tilts its frame a little, so the exact aim is found in a few rounds.
  for (let round = 0; round < 12; round++) {
    matrix.lookAt(eye, seen.copy(eye).add(forward), UP);
    seen.copy(inFrame).transformDirection(matrix);
    forward.applyQuaternion(correction.setFromUnitVectors(seen, wanted)).normalize();
  }
  const target = eye.clone().addScaledVector(forward, 4);
  return { position: from, target: [target.x, target.y, target.z], fov };
}

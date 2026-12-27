import { Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { MonotoneCurve } from '../../utils/curve';
import { clamp, isFiniteTuple, lerp, smoothstep } from '../../utils/math';
import type { CameraPose } from '../contracts';

export interface CameraKey {
  at: number;
  pose: CameraPose;
}

export interface EvaluatedPose {
  position: Vector3;
  quaternion: Quaternion;
  fov: number;
  /** See CameraPose.lower. */
  lower: number;
}

const UP = new Vector3(0, 1, 0);

export function assertPose(pose: CameraPose): void {
  if (!isFiniteTuple(pose.position) || !isFiniteTuple(pose.target) || !Number.isFinite(pose.fov)) {
    throw new Error('Camera pose contains a non-finite value');
  }
  if (pose.fov <= 1 || pose.fov >= 170) throw new Error(`Camera fov out of range: ${pose.fov}`);
}

export function poseQuaternion(pose: CameraPose): Quaternion {
  const matrix = new Matrix4().lookAt(new Vector3(...pose.position), new Vector3(...pose.target), UP);
  return new Quaternion().setFromRotationMatrix(matrix);
}

/**
 * Evaluates keyed poses. Position and fov use a monotone cubic (no overshoot, continuous
 * velocity across keys); orientation uses slerp between neighbouring keys.
 */
export class CameraTrack {
  private readonly times: number[];
  /** x, y, z, field of view, and how much lower a narrow frame looks. */
  private readonly channels: MonotoneCurve[];
  private readonly quaternions: Quaternion[];

  constructor(keys: readonly CameraKey[]) {
    if (keys.length < 2) throw new Error('CameraTrack needs at least two keys');
    keys.forEach((key, index) => {
      assertPose(key.pose);
      if (index > 0 && key.at <= keys[index - 1]!.at) throw new Error('Camera keys must be increasing');
    });
    this.times = keys.map((key) => key.at);
    this.channels = [0, 1, 2]
      .map((axis) => keys.map((key) => key.pose.position[axis]!))
      .concat([keys.map((key) => key.pose.fov), keys.map((key) => key.pose.lower ?? 0)])
      .map((values) => new MonotoneCurve(this.times, values));
    this.quaternions = keys.map((key) => poseQuaternion(key.pose));
  }

  evaluate(time: number, out: EvaluatedPose): EvaluatedPose {
    const { times } = this;
    const last = times.length - 1;
    const t = clamp(Number.isFinite(time) ? time : 0, times[0]!, times[last]!);
    let i = 0;
    while (i < last - 1 && t > times[i + 1]!) i++;
    const s = (t - times[i]!) / (times[i + 1]! - times[i]!);
    const [x, y, z, fov, lower] = this.channels as [MonotoneCurve, MonotoneCurve, MonotoneCurve, MonotoneCurve, MonotoneCurve];
    out.position.set(x.at(t), y.at(t), z.at(t));
    out.fov = fov.at(t);
    out.lower = lower.at(t);
    out.quaternion.slerpQuaternions(this.quaternions[i]!, this.quaternions[i + 1]!, s * s * (3 - 2 * s));
    return out;
  }
}

export const createPose = (): EvaluatedPose => ({
  position: new Vector3(),
  quaternion: new Quaternion(),
  fov: 40,
  lower: 0,
});

/**
 * Widens the shot on narrow viewports so both worlds and the seam stay in frame.
 * Below the reference aspect the horizontal coverage is held up to a sane vertical limit.
 */
export function framingFov(fov: number, aspect: number, referenceAspect = 16 / 9): number {
  if (aspect >= referenceAspect) return fov;
  const half = Math.tan((fov * Math.PI) / 360);
  const held = (Math.atan((half * referenceAspect) / Math.max(aspect, 0.3)) * 360) / Math.PI;
  return Math.min(lerp(fov, held, 0.62), 74);
}

const ACROSS = new Vector3(1, 0, 0);
const tilt = new Quaternion();

export function applyPose(camera: PerspectiveCamera, pose: EvaluatedPose, aspect: number): void {
  camera.position.copy(pose.position);
  camera.quaternion.copy(pose.quaternion);
  if (pose.lower !== 0) {
    const angle = (pose.lower * (1 - smoothstep(0.75, 1.35, aspect)) * Math.PI) / 180;
    camera.quaternion.multiply(tilt.setFromAxisAngle(ACROSS, -angle));
  }
  const fov = framingFov(pose.fov, aspect);
  if (camera.fov !== fov || camera.aspect !== aspect) {
    camera.fov = fov;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  }
  camera.updateMatrixWorld();
}

import { Vector3, type PerspectiveCamera } from 'three';
import { FRAME_WIDTH } from '../../effects/gallery/HungPicture';
import type { Gallery } from '../../engine/contracts';
import { clamp } from '../../utils/math';
import { LEVEL } from './shot';

/** Width of a frame's moulding relative to the shorter half side of its picture. */
const MOULDING = 0.036;
/** Clear height between a hung frame and the water. */
export const CLEARANCE = 0.07;
/** A picture may hang at this distance from the camera, at least and at most. */
const [NEAR, FAR] = [2.2, 8];

/** Where a picture hangs while the page shows it, parallel to the image plane. World units. */
export interface Dock {
  readonly position: Vector3;
  halfWidth: number;
  halfHeight: number;
  /** Width of the moulding. */
  unit: number;
}

export const createDock = (): Dock => ({ position: new Vector3(), halfWidth: 0, halfHeight: 0, unit: 0 });

const ray = new Vector3();

/**
 * Finds the place in space that covers exactly the picture's box on the page. Of all distances it
 * takes the one that puts the lower edge of the frame just over the water.
 */
export function dockPicture(box: Gallery['places'][number], camera: PerspectiveCamera, out: Dock): Dock {
  const tall = Math.tan((camera.fov * Math.PI) / 360);
  const wide = tall * camera.aspect;
  const unit = MOULDING * Math.min(box.halfWidth * wide, box.halfHeight * tall);
  ray.set(box.x * wide, (box.y - box.halfHeight) * tall - unit * FRAME_WIDTH, -1).applyQuaternion(camera.quaternion);
  const depth = ray.y < -1e-3 ? clamp((LEVEL + CLEARANCE - camera.position.y) / ray.y, NEAR, FAR) : FAR;
  out.position.set(box.x * wide, box.y * tall, -1).multiplyScalar(depth).applyQuaternion(camera.quaternion).add(camera.position);
  out.halfWidth = box.halfWidth * wide * depth;
  out.halfHeight = box.halfHeight * tall * depth;
  out.unit = unit * depth;
  return out;
}

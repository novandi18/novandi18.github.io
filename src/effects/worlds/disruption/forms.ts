import { Quaternion, Vector3 } from 'three';
import { clamp, lerp, smoothstep } from '../../../utils/math';
import type { CrustFrame } from './crust';

/** Distance of the hinge behind the planet's centre, in radii. Must match cleft.glsl. */
export const HINGE_DEPTH = 0.9;

/** A world broken in two along a great circle, its halves swung open like a cracked geode. */
export interface Cleft {
  /** Unit normal of the plane the world broke along. */
  across: Vector3;
  /** Unit direction, square to `across`, in which the fissure gapes widest. The hinge lies opposite. */
  opening: Vector3;
  /** How far each half swings, in radians, and how far it also slides straight away. */
  angle: number;
  slide: number;
  /** Extra depth of the rock beside the fissure, in planet radii. */
  gorge: number;
  /** Camera positions relative to the centre that must stay free of rock, and the room they need. */
  flight: readonly Vector3[];
  clearance: number;
}

/** How the damage is spread over the globe. Everything the cutter does differs only through this. */
export interface CrustForm {
  /** Unit direction handed to the shaders as the place where the damage peaks. */
  readonly wound: Vector3;
  /** 0 untouched .. 1 fully broken. */
  proximity(dir: Vector3): number;
  /** Nearest point of the wound; plates lean and drift away from it. */
  woundNear(dir: Vector3): Vector3;
  siteSpacing(dir: Vector3): number;
  slabSpacing(dir: Vector3): number;
  /** Which half of the world this belongs to, or 0 if it is still one piece. */
  side(dir: Vector3): number;
  /** Blown to rubble. `ragged` is noise of about -1..1 that frays the outline. */
  torn(dir: Vector3, ragged: number): boolean;
  /** Extra thickness of the crust. */
  gorge(dir: Vector3): number;
  /** Chance that a slab has let go, and how far it then stands off. */
  readonly loose: readonly [chance: number, low: number, high: number];
  /** Scale of the slabs' own tilt and lift. */
  readonly unrest: number;
}

export function impactForm({ pole, view }: CrustFrame): CrustForm {
  // The impact: crust here has been blown clean off, and the core lies open to the seam.
  const wound = pole.clone().addScaledVector(view, 0.3).add(new Vector3(0, 0.16, 0)).normalize();
  return {
    wound,
    proximity: (dir) => smoothstep(-0.12, 0.93, dir.dot(pole)),
    woundNear: () => wound,
    // Fragments grow with distance from the impact: gravel, then blocks, then whole continents.
    siteSpacing: (dir) => lerp(0.088, 0.45, smoothstep(0.1, 1.35, dir.distanceTo(wound))),
    slabSpacing: (dir) => lerp(0.27, 0.8, smoothstep(0.15, 1.3, dir.distanceTo(wound))),
    side: () => 0,
    torn: (dir, ragged) => dir.distanceTo(wound) + 0.07 * ragged < 0.3,
    gorge: () => 0,
    loose: [0.3, 0.1, 0.36],
    unrest: 1,
  };
}

export function cleftForm({ across, opening, gorge }: Cleft): CrustForm {
  const near = new Vector3();
  const off = (dir: Vector3): number => Math.abs(dir.dot(across));
  /** The world is torn at the front and merely cracked where the hinge still holds. */
  const front = (dir: Vector3): number => smoothstep(-0.75, 0.25, dir.dot(opening));
  /** Distance to the fissure, stretched toward the hinge so the damage fades along its length. */
  const reach = (dir: Vector3): number => off(dir) + 0.45 * (1 - front(dir));
  return {
    wound: opening,
    proximity: (dir) => (1 - smoothstep(0.02, 0.36, off(dir))) * front(dir),
    woundNear: (dir) => near.copy(dir).addScaledVector(across, -dir.dot(across)).normalize(),
    siteSpacing: (dir) => lerp(0.105, 0.46, smoothstep(0.1, 0.62, reach(dir))),
    slabSpacing: (dir) => lerp(0.34, 0.95, smoothstep(0.08, 0.7, reach(dir))),
    side: (dir) => (dir.dot(across) < 0 ? -1 : 1),
    torn: (dir, ragged) => reach(dir) + 0.05 * ragged < 0.008,
    gorge: (dir) => gorge * (1 - smoothstep(0.1, 0.26, off(dir))) * front(dir),
    loose: [0.12, 0.02, 0.09],
    unrest: 0.22,
  };
}

/** Moves a point the way cleft.glsl does once the world is fully open. `part` runs -1..1 across the fissure. */
export function swingOpen({ across, opening, angle, slide }: Cleft, point: Vector3, part: number): Vector3 {
  const axis = new Vector3().crossVectors(opening, across).normalize();
  return point
    .addScaledVector(opening, HINGE_DEPTH)
    .applyQuaternion(new Quaternion().setFromAxisAngle(axis, part * angle))
    .addScaledVector(opening, -HINGE_DEPTH)
    .addScaledVector(across, part * slide);
}

/** Shards near the middle of the gorge belong to neither half and hang between them. */
export const shardPart = ({ across }: Cleft, pivot: Vector3): number => clamp(pivot.dot(across) / 0.15, -1, 1);

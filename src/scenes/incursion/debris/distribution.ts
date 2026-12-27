import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import type { Vec3Tuple } from '../../../engine/contracts';
import { applyPose, CameraTrack, createPose } from '../../../engine/timeline/camera';
import { clamp, lerp, smoothstep } from '../../../utils/math';
import { createRng, type Rng } from '../../../utils/rng';
import { CREATION, DISRUPTION, HERO_CAMERA, SEAM } from '../shot';

/** One rock. Everything here is static; motion is derived from it in the vertex shader. */
export interface Fragment {
  position: Vector3;
  radius: number;
  rotation: Quaternion;
  axis: Vec3Tuple;
  /** Radians per second. */
  spin: number;
  /** Direction and amplitude of the slow wander, world units. */
  drift: Vector3;
  phase: number;
  /** 0 for cold rock, otherwise brightness of the ember vein. */
  ember: number;
  shade: number;
  /** Response to the seam's pull and to the shockwave. */
  mobility: number;
  shape: number;
  lod: 0 | 1 | 2 | 3;
}

/** Camera flight line and the radius around it that stays empty. */
export const FLIGHT = { x: SEAM.mid[0], y: SEAM.mid[1], radius: 0.22, near: 2.8, far: -2.6 } as const;

/** Fraction of the frame, from the left, reserved for the title. */
const TEXT_ZONE = 0.435;

const creation = new Vector3(...CREATION.center);
const disruption = new Vector3(...DISRUPTION.center);

interface Vantage {
  camera: PerspectiveCamera;
  position: Vector3;
}

function createVantages(): Vantage[] {
  const track = new CameraTrack(HERO_CAMERA);
  return [0, 0.12, 0.25, 0.4, 0.55, 0.7].map((progress) => {
    const camera = new PerspectiveCamera(40, 16 / 9, 0.01, 100);
    applyPose(camera, track.evaluate(progress, createPose()), 16 / 9);
    return { camera, position: camera.position };
  });
}

/** Rejects anything that would cross the title, the flight path or a planet. */
class Clearance {
  private readonly vantages = createVantages();
  private readonly v = new Vector3();
  private readonly ray = new Vector3();

  allows(p: Vector3, radius: number): boolean {
    if (p.distanceTo(creation) < CREATION.radius + 0.035 + radius) return false;
    if (p.distanceTo(disruption) < DISRUPTION.radius + 0.03 + radius) return false;
    if (p.z < FLIGHT.near && p.z > FLIGHT.far) {
      if (Math.hypot(p.x - FLIGHT.x, p.y - FLIGHT.y) < FLIGHT.radius + radius * 1.4 + 0.02) return false;
    }
    return this.vantages.every(({ camera, position }) => {
      const distance = p.distanceTo(position);
      if (distance < 0.22 + radius * 2.2) return false;
      this.v.copy(p).project(camera);
      if (this.v.z > 1 || Math.abs(this.v.y) > 1.3 || this.v.x < -1.4) return true;
      const reach = (radius * camera.projectionMatrix.elements[0]!) / distance;
      if ((this.v.x - reach) * 0.5 + 0.5 > TEXT_ZONE) return true;
      return this.hidden(position, p);
    });
  }

  private hidden(from: Vector3, to: Vector3): boolean {
    this.ray.copy(to).sub(from);
    const length = this.ray.length();
    this.ray.divideScalar(length);
    const toCentre = creation.clone().sub(from);
    const along = toCentre.dot(this.ray);
    const miss = Math.sqrt(Math.max(0, toCentre.lengthSq() - along * along));
    return miss < CREATION.radius * 0.985 && along < length;
  }
}

/** Uniform Catmull-Rom through the points, t in 0..1. */
function alongCurve(points: readonly Vec3Tuple[], t: number, out: Vector3): Vector3 {
  const segments = points.length - 1;
  const x = clamp(t) * segments;
  const i = Math.min(Math.floor(x), segments - 1);
  const f = x - i;
  const at = (k: number): Vec3Tuple => points[clamp(k, 0, segments)]!;
  const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
  const axis = (n: 0 | 1 | 2): number =>
    0.5 *
    (2 * b[n] +
      (c[n] - a[n]) * f +
      (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * f * f +
      (3 * b[n] - a[n] - 3 * c[n] + d[n]) * f * f * f);
  return out.set(axis(0), axis(1), axis(2));
}

/** Truncated power law: most results sit near `min`, a handful approach `max`. */
const powerLaw = (rng: Rng, min: number, max: number, exponent = 1.75): number => {
  const k = -exponent;
  return (min ** k + rng.next() * (max ** k - min ** k)) ** (1 / k);
};

/** Torn from the lower limb, over the front of the seam, then curling away behind it. */
const UPPER_ARM: readonly Vec3Tuple[] = [
  [0.2, 0.08, 0.1],
  [0.1, 0.42, 0.2],
  [-0.12, 0.66, 0.2],
  [-0.34, 0.83, -0.1],
  [-0.32, 0.8, -0.55],
  [-0.1, 0.56, -0.95],
  [0.16, 0.42, -1.35],
];

const LOWER_ARM: readonly Vec3Tuple[] = [
  [0.52, -0.34, 0.36],
  [0.3, -0.42, 0.42],
  [0.08, -0.5, 0.34],
  [-0.1, -0.66, 0.02],
  [-0.02, -0.82, -0.5],
  [0.3, -0.85, -1.0],
];

/** Broken orbit: O + A cos + B sin. The arcs that exist avoid the flight line and both worlds. */
const RING = {
  centre: new Vector3(0.45, 0.2, -0.7),
  a: new Vector3(0.52, -0.72, 1.3),
  b: new Vector3(-1.95, 0.52, -0.45),
};

interface HeroPlacement {
  /** Screen position at `at`, in normalised device coordinates. */
  ndc: readonly [number, number];
  at: number;
  distance: number;
  radius: number;
  shape: number;
  turn: Vec3Tuple;
}

const HEROES: readonly HeroPlacement[] = [
  // The anchor: mostly out of frame, so its real size stays ambiguous.
  { ndc: [0.92, -1.08], at: 0.1, distance: 1.0, radius: 0.215, shape: 0, turn: [0.5, 0.9, -0.3] },
  { ndc: [1.0, 1.1], at: 0.1, distance: 1.25, radius: 0.13, shape: 1, turn: [-0.3, 0.5, 0.9] },
  { ndc: [0.56, -0.86], at: 0.1, distance: 1.3, radius: 0.044, shape: 3, turn: [1.9, 0.4, 0.7] },
  { ndc: [1.03, 0.1], at: 0.1, distance: 1.5, radius: 0.06, shape: 3, turn: [0.7, -0.5, 1.3] },
  // These only slide into view during the approach.
  { ndc: [0.98, -0.95], at: 0.5, distance: 1.05, radius: 0.085, shape: 1, turn: [-0.6, 1.2, 0.2] },
  { ndc: [0.62, 1.12], at: 0.62, distance: 1.1, radius: 0.04, shape: 0, turn: [1.0, -1.2, 0.4] },
];

export function distributeDebris(seed: number, shapes: number): Fragment[] {
  const rng = createRng(seed * 7919 + 13);
  const clearance = new Clearance();
  const fragments: Fragment[] = [];

  const add = (position: Vector3, radius: number, options: Partial<Fragment> = {}): void => {
    fragments.push({
      position,
      radius,
      rotation: new Quaternion(...rng.unitVector(), rng.range(-1, 1)).normalize(),
      axis: rng.unitVector(),
      // Mass reads through inertia: large pieces barely turn.
      spin: (rng.next() < 0.5 ? -1 : 1) * rng.range(0.5, 1) * clamp(0.0011 / radius, 0.012, 0.2),
      drift: new Vector3(...rng.unitVector()).multiplyScalar(rng.range(0.004, 0.016)),
      phase: rng.range(0, Math.PI * 2),
      ember: 0,
      shade: rng.next(),
      mobility: rng.range(0.6, 1.2) * clamp(1.15 - radius * 9, 0.25, 1),
      shape: Math.floor(rng.next() * shapes),
      lod: radius > 0.024 ? 1 : radius > 0.0085 ? 2 : 3,
      ...options,
    });
  };

  /** Draws candidates until `count` are accepted, within a bounded number of attempts. */
  const fill = (count: number, draw: (p: Vector3) => { radius: number; ember?: number; keep?: boolean }): void => {
    for (let accepted = 0, tries = 0; accepted < count && tries < count * 40; tries++) {
      const p = new Vector3();
      const { radius, ember = 0, keep = true } = draw(p);
      if (!keep || !clearance.allows(p, radius) || overlaps(p, radius)) continue;
      add(p, radius, { ember });
      accepted++;
    }
  };

  const emberChance = (radius: number, chance: number): number =>
    radius > 0.012 && rng.next() < chance ? rng.range(0.4, 1) : 0;

  /** Interpenetrating rocks break the illusion; only pieces large enough to show it are tested. */
  const overlaps = (p: Vector3, radius: number): boolean =>
    radius > 0.007 && fragments.some((f) => f.radius > 0.007 && f.position.distanceTo(p) < (f.radius + radius) * 0.92);

  // Crust lifting off the limb that faces the seam.
  const outward = new Vector3(-0.86, -0.12, 0.5).normalize();
  fill(240, (p) => {
    p.set(...rng.unitVector()).multiplyScalar(0.62 * Math.abs(rng.gaussian())).add(outward).normalize();
    const lift = 0.02 + 0.16 * rng.next() ** 2.2;
    const radius = powerLaw(rng, 0.0042, lerp(0.05, 0.02, smoothstep(0.02, 0.18, lift)), 1.15);
    p.multiplyScalar(DISRUPTION.radius + 0.03 + radius + lift).add(disruption);
    return { radius, ember: emberChance(radius, 0.3) };
  });

  const arm = (points: readonly Vec3Tuple[], blocks: number, loose: number, width: Vec3Tuple, largest: number): void => {
    const tangent = new Vector3();
    const sizeAt = (s: number): number => largest * lerp(1, 0.26, smoothstep(0, 0.8, s));
    const spreadAt = (s: number): number =>
      s < 0.5 ? lerp(width[0], width[1], s * 2) : lerp(width[1], width[2], s * 2 - 1);
    // Every block drags the rubble it shed, so the stream clumps the way real break-up does.
    for (let k = 0; k < blocks; k++) {
      const s = ((k + rng.next()) / blocks) ** 1.3;
      const parent = alongCurve(points, s, new Vector3());
      const spread = spreadAt(s) * 0.6;
      parent.add(new Vector3(rng.gaussian() * spread, rng.gaussian() * spread, rng.gaussian() * spread));
      const radius = powerLaw(rng, 0.011, Math.max(sizeAt(s), 0.013), 0.7);
      if (!clearance.allows(parent, radius) || overlaps(parent, radius)) continue;
      add(parent, radius, { ember: emberChance(radius, 0.3 * (1 - s)) });
      alongCurve(points, Math.min(1, s + 0.02), tangent).sub(alongCurve(points, Math.max(0, s - 0.02), new Vector3()));
      tangent.normalize();
      fill(3 + Math.floor(rng.next() * 8), (p) => {
        const away = radius * (1.25 + 5.5 * rng.next() ** 1.8);
        p.set(...rng.unitVector());
        p.addScaledVector(tangent, rng.gaussian() * 0.9).multiplyScalar(away).add(parent);
        return { radius: powerLaw(rng, 0.0026, Math.max(radius * 0.5, 0.004), 1.05) };
      });
    }
    fill(loose, (p) => {
      const s = rng.next() ** 1.15;
      alongCurve(points, s, p);
      const spread = spreadAt(s);
      p.add(tangent.set(rng.gaussian(), rng.gaussian() * 0.8, rng.gaussian()).multiplyScalar(spread));
      return { radius: powerLaw(rng, 0.0024, sizeAt(s) * 0.45, 1.5) };
    });
  };
  arm(UPPER_ARM, 58, 130, [0.045, 0.06, 0.11], 0.05);
  arm(LOWER_ARM, 46, 100, [0.055, 0.06, 0.12], 0.05);

  const ring = (count: number, from: number, to: number, largest: number): void => {
    fill(count, (p) => {
      const angle = rng.range(from, to);
      const gap = Math.sin(angle * 9 + 0.8) + 0.6 * Math.sin(angle * 23 + 2);
      const lane = rng.gaussian() * 0.035 + (rng.next() < 0.3 ? 0.085 : 0);
      p.copy(RING.a).multiplyScalar(Math.cos(angle) * (1 + lane));
      p.addScaledVector(RING.b, Math.sin(angle) * (1 + lane)).add(RING.centre);
      p.y += rng.gaussian() * 0.012;
      return { radius: powerLaw(rng, 0.0024, largest, 1.45), keep: gap > -0.75 };
    });
  };
  ring(200, -0.75, 0.42, 0.03);
  ring(190, 1.75, 4.3, 0.024);

  // Distant grains: nearly sub-pixel, they set the scale of everything else.
  fill(110, (p) => {
    p.set(rng.range(-0.6, 2.4), rng.gaussian() * 0.75 + 0.1, rng.range(-3.6, 0.9));
    return { radius: powerLaw(rng, 0.0018, 0.008, 2.2) };
  });

  const track = new CameraTrack(HERO_CAMERA);
  const camera = new PerspectiveCamera(40, 16 / 9, 0.01, 100);
  const up = new Vector3();
  for (const hero of HEROES) {
    applyPose(camera, track.evaluate(hero.at, createPose()), 16 / 9);
    const direction = up.set(hero.ndc[0], hero.ndc[1], 0.5).unproject(camera).sub(camera.position).normalize();
    const position = direction.clone().multiplyScalar(hero.distance).add(camera.position);
    add(position, hero.radius, {
      shape: hero.shape,
      lod: 0,
      rotation: new Quaternion(Math.sin(hero.turn[0]), Math.sin(hero.turn[1]), Math.sin(hero.turn[2]), 1).normalize(),
      drift: new Vector3(0.006, 0.011, 0.004),
      spin: 0.014,
      mobility: 0.25,
    });
    fill(12, (p) => {
      p.set(...rng.unitVector()).multiplyScalar(hero.radius * (1.3 + 2.4 * rng.next() ** 1.5)).add(position);
      return { radius: powerLaw(rng, 0.0022, hero.radius * 0.16, 1.6) };
    });
  }
  return fragments;
}

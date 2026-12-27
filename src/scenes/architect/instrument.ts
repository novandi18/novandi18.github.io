import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { FracturedRingOptions } from '../../effects/arcane/FracturedRing';
import type { ArcanePreset } from '../../effects/arcane/preset';
import { VIEW } from './shot';

/**
 * The Architect's instrument, in planet radii: a dial whose signs turn to face the reader, a great
 * ring around it, and fine circles that carry the motion outward.
 */
const GOLD = [1.0, 0.535, 0.15] as const;
const VIOLET = [0.5, 0.35, 1.0] as const;

type Plate = Omit<FracturedRingOptions, 'sunDirection' | 'sunColor' | 'world' | 'worldFrom' | 'lamp' | 'stations'>;

const COLORS: Plate['colors'] = {
  primary: GOLD,
  accent: VIOLET,
  ember: [0.72, 0.085, 0.10],
  sky: [[0.018, 0.014, 0.038], [0.05, 0.036, 0.13]],
  world: [0.10, 0.24, 0.62],
};

const DIAL_RADIUS = 1.235;
export const SIGN_HEIGHT = 0.15;

export const DIAL: Plate & { signRadius: number } = {
  name: 'dial',
  signRadius: DIAL_RADIUS,
  shape: {
    form: 'hoop', inner: DIAL_RADIUS - 0.12, outer: DIAL_RADIUS + 0.12, thickness: 0.032, bevel: 0.007,
    pieces: [44, 2], seed: 9176, origin: 0.04,
  },
  colors: COLORS,
  sunGain: 1,
  face: [
    { kind: 'circle', tone: 'primary', gain: 0.9, draw: [0, 0.4], radius: DIAL_RADIUS + 0.104, halfWidth: 0.0036 },
    { kind: 'circle', tone: 'primary', gain: 0.9, draw: [0.05, 0.45], radius: DIAL_RADIUS - 0.104, halfWidth: 0.0036, start: 0.5, direction: -1 },
    { kind: 'circle', tone: 'primary', gain: 0.5, draw: [0.15, 0.6], radius: DIAL_RADIUS + 0.094, halfWidth: 0.001, start: 0.25 },
    { kind: 'ticks', tone: 'primary', gain: 0.62, draw: [0.2, 0.7], inner: DIAL_RADIUS - 0.098, outer: DIAL_RADIUS - 0.086, count: 360, halfWidth: 0.0011, major: { every: 10, reach: DIAL_RADIUS - 0.072 } },
    // Rails running from sign to sign, open where a sign stands.
    { kind: 'circle', tone: 'primary', gain: 0.55, draw: [0.25, 0.75], radius: DIAL_RADIUS + 0.03, halfWidth: 0.0011, arcs: { count: 4, fill: 0.78, phase: 0.5 } },
    { kind: 'circle', tone: 'primary', gain: 0.55, draw: [0.25, 0.75], radius: DIAL_RADIUS - 0.03, halfWidth: 0.0011, arcs: { count: 4, fill: 0.78, phase: 0.5 } },
    { kind: 'ticks', tone: 'primary', gain: 0.4, draw: [0.3, 0.8], inner: DIAL_RADIUS + 0.03, outer: DIAL_RADIUS + 0.04, count: 240, halfWidth: 0.0009, major: { every: 5, reach: DIAL_RADIUS + 0.048 }, within: { count: 4, fill: 0.78, phase: 0.5 } },
    // Pointers between the stations.
    { kind: 'nodes', tone: 'primary', gain: 0.95, draw: [0.4, 0.8], radius: DIAL_RADIUS, count: 4, size: 0.034, shape: 'lozenge', phase: 0 },
    { kind: 'nodes', tone: 'primary', gain: 0.8, draw: [0.5, 0.9], radius: DIAL_RADIUS, count: 16, size: 0.012, shape: 'lozenge', phase: 0.5 },
  ],
  back: [
    { kind: 'circle', tone: 'primary', gain: 0.7, draw: [0, 0.4], radius: DIAL_RADIUS + 0.1, halfWidth: 0.0026 },
    { kind: 'circle', tone: 'primary', gain: 0.7, draw: [0, 0.4], radius: DIAL_RADIUS - 0.1, halfWidth: 0.0026 },
    { kind: 'ticks', tone: 'primary', gain: 0.5, draw: [0.1, 0.6], inner: DIAL_RADIUS - 0.03, outer: DIAL_RADIUS + 0.03, count: 180, halfWidth: 0.0012, major: { every: 15, reach: DIAL_RADIUS + 0.07 } },
  ],
};

export const GREAT_RING: Plate = {
  name: 'great-ring',
  shape: {
    form: 'flat', inner: 1.47, outer: 1.655, thickness: 0.034, bevel: 0.007,
    pieces: [58, 2], seed: 5113, origin: 0.08,
  },
  colors: COLORS,
  sunGain: 1,
  face: [
    { kind: 'circle', tone: 'primary', gain: 0.95, draw: [0, 0.36], radius: 1.642, halfWidth: 0.0048 },
    { kind: 'circle', tone: 'primary', gain: 0.8, draw: [0.08, 0.44], radius: 1.483, halfWidth: 0.0034, start: 0.5, direction: -1 },
    { kind: 'circle', tone: 'primary', gain: 0.45, draw: [0.14, 0.5], radius: 1.612, halfWidth: 0.001, start: 0.25 },
    { kind: 'ticks', tone: 'primary', gain: 0.62, draw: [0.16, 0.6], inner: 1.634, outer: 1.622, count: 720, halfWidth: 0.0011, major: { every: 10, reach: 1.614 } },
    { kind: 'glyphs', tone: 'primary', gain: 0.95, draw: [0.3, 1], radius: 1.55, height: 0.088, count: 56, weight: 0.075 },
  ],
  back: [
    { kind: 'circle', tone: 'primary', gain: 0.7, draw: [0, 0.4], radius: 1.64, halfWidth: 0.0034 },
    { kind: 'circle', tone: 'primary', gain: 0.7, draw: [0, 0.4], radius: 1.485, halfWidth: 0.0034 },
    { kind: 'circle', tone: 'primary', gain: 0.4, draw: [0.1, 0.5], radius: 1.56, halfWidth: 0.012, arcs: { count: 24, fill: 0.5 } },
  ],
};

/** Hairline circles: no plates, only light drawn on the dark. */
export const CIRCLES: ArcanePreset = {
  name: 'architect-circles',
  seed: 3301,
  colors: { primary: GOLD, accent: [0.32, 0.5, 1.0], flanks: [[0.012, 0.007, 0.014], [0.05, 0.036, 0.13]] },
  layers: [
    {
      depth: 0, spin: 0.012, gearing: 0.1, tilt: { angle: 0.5, hinge: 0.1, rest: 0.0 }, draw: [0.1, 0.8],
      bands: [
        { kind: 'circle', tone: 'primary', gain: 0.6, draw: [0.1, 0.7], radius: 1.74, halfWidth: 0.0016, arcs: { count: 3, fill: 0.9 } },
        { kind: 'ticks', tone: 'primary', gain: 0.4, draw: [0.3, 0.9], inner: 1.75, outer: 1.765, count: 180, halfWidth: 0.0012, major: { every: 15, reach: 1.785 } },
      ],
    },
    {
      depth: 0, spin: -0.02, gearing: -0.2, tilt: { angle: 0.8, hinge: 0.35, rest: 0.42 }, draw: [0.2, 0.9],
      bands: [
        { kind: 'orbit', tone: 'accent', gain: 0.6, draw: [0.2, 0.9], centre: [0.0, 0.0], radius: 1.405, halfWidth: 0.0034, size: 0.016, phase: 0.3, speed: 0.016, gap: 0.2 },
      ],
    },
    {
      depth: 0, spin: 0.016, gearing: 0.3, tilt: { angle: -0.7, hinge: 0.7, rest: -0.35 }, draw: [0.3, 1],
      bands: [
        { kind: 'circle', tone: 'primary', gain: 0.5, draw: [0.3, 0.95], radius: 1.83, halfWidth: 0.0012, arcs: { count: 2, fill: 0.62 } },
        { kind: 'nodes', tone: 'primary', gain: 0.9, draw: [0.6, 1], radius: 1.83, count: 2, size: 0.02, shape: 'lozenge', phase: 0.5 },
      ],
    },
  ],
};

/** How the instrument stands: its own frame faces the reader, and each ring is mounted inside it. */
export function mounts(): {
  frame: Quaternion;
  dial: Quaternion;
  ring: Quaternion;
  dialAxis: Vector3;
  ringNormal: Vector3;
} {
  const front = new Vector3(...VIEW).normalize();
  const right = new Vector3(0, 1, 0).cross(front).normalize();
  const frame = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(right, front.clone().cross(right), front));
  const dial = new Quaternion().setFromEuler(new Euler(Math.PI / 2 + 0.2, 0, -0.2, 'ZXY'));
  const ring = new Quaternion().setFromEuler(new Euler(0.6, -0.93, 0, 'YXZ'));
  const axis = (mount: Quaternion): Vector3 => new Vector3(0, 0, 1).applyQuaternion(mount).applyQuaternion(frame);
  return { frame, dial, ring, dialAxis: axis(dial), ringNormal: axis(ring) };
}

/** Declarative description of an arcane instrument. All lengths are fractions of its radius. */
export type Tone = 'primary' | 'accent';

interface Band {
  tone: Tone;
  /** Linear emission. Around 0.4 is engraving, above 1 blooms. */
  gain: number;
  /** Portion of the formation, 0..1, during which the band draws itself. */
  draw: readonly [number, number];
}

export type ArcaneBand =
  | (Band & {
      kind: 'circle';
      radius: number;
      halfWidth: number;
      /** Breaks the circle into arcs that each fill a share of their slot. */
      arcs?: { count: number; fill: number; phase?: number };
      /** Where the sweep starts, in turns, and which way it runs. */
      start?: number;
      direction?: 1 | -1;
    })
  | (Band & {
      kind: 'ticks';
      inner: number;
      outer: number;
      count: number;
      halfWidth: number;
      /** Every nth tick is heavier and extends to `reach`. */
      major: { every: number; reach: number };
      direction?: 1 | -1;
      /** Leaves room for something else: only the middle `fill` of each of `count` slots is graduated. */
      within?: { count: number; fill: number; phase?: number };
    })
  | (Band & {
      kind: 'nodes';
      radius: number;
      count: number;
      size: number;
      shape: 'lozenge' | 'hand';
      /** Offset in slots. */
      phase?: number;
    })
  | (Band & {
      /** Eccentric track with one body travelling along it. */
      kind: 'orbit';
      centre: readonly [number, number];
      radius: number;
      /** Where the wake is heaviest, just behind the body. */
      halfWidth: number;
      /** Half length of the body. */
      size: number;
      /** Position at rest and speed, in turns and turns per second. The sign sets the direction. */
      phase: number;
      speed: number;
      /** Share of the turn left open ahead of the body. */
      gap: number;
    })
  | (Band & {
      kind: 'glyphs';
      radius: number;
      height: number;
      count: number;
      /** Half-width of a heavy stroke relative to half the glyph height. */
      weight: number;
      /** First glyph of the alphabet to use. */
      offset?: number;
    });

/** Solid metal annulus carrying the engraving of its layer. */
export interface ArcanePlate {
  inner: number;
  outer: number;
  thickness: number;
  draw: readonly [number, number];
}

export interface ArcaneLayer {
  /** Offset along the axis; positive is toward the viewer. */
  depth: number;
  /** Radians per second. */
  spin: number;
  /** Turns made while the ring opens, so scrolling visibly drives the mechanism. */
  gearing: number;
  /** Starting inclination in radians, the one it settles at, and the hinge's direction in turns. */
  tilt: { angle: number; hinge: number; rest?: number };
  draw: readonly [number, number];
  plate?: ArcanePlate;
  bands: readonly ArcaneBand[];
}

type Rgb = readonly [number, number, number];

export interface ArcanePreset {
  name: string;
  seed: number;
  /** Linear-light colours. */
  colors: {
    primary: Rgb;
    accent: Rgb;
    /** Light reaching the metal from the left and right of the key: whatever flanks the ring. */
    flanks: readonly [Rgb, Rgb];
  };
  layers: readonly ArcaneLayer[];
}

/** Gate of the Incursion: an orrery of counter-rotating elements around a clear aperture. */
export const INCURSION_GATE: ArcanePreset = {
  name: 'incursion-gate',
  seed: 4127,
  colors: {
    primary: [1.0, 0.535, 0.15],
    accent: [0.5, 0.35, 1.0],
    flanks: [[0.016, 0.038, 0.095], [0.09, 0.012, 0.016]],
  },
  layers: [
    // Horizon: an open outer orbit, the only element beyond the main limb.
    {
      depth: -0.2,
      spin: 0.02,
      gearing: 0.05,
      tilt: { angle: 0.62, hinge: 0.08 },
      draw: [0.42, 0.95],
      bands: [
        { kind: 'circle', tone: 'primary', gain: 0.4, draw: [0.42, 0.85], radius: 1.17, halfWidth: 0.0011, arcs: { count: 3, fill: 0.88 } },
        { kind: 'circle', tone: 'primary', gain: 0.85, draw: [0.55, 0.95], radius: 1.17, halfWidth: 0.0048, arcs: { count: 3, fill: 0.15, phase: 0.2 }, start: 0.4, direction: -1 },
        { kind: 'ticks', tone: 'primary', gain: 0.42, draw: [0.55, 0.95], inner: 1.182, outer: 1.196, count: 144, halfWidth: 0.0009, major: { every: 12, reach: 1.216 } },
        { kind: 'nodes', tone: 'accent', gain: 0.93, draw: [0.7, 1], radius: 1.17, count: 3, size: 0.0115, shape: 'lozenge', phase: 0 },
      ],
    },
    // Orrery: three inclined tracks, each with its own body, weight and pace.
    {
      depth: -0.1,
      spin: -0.008,
      gearing: -0.06,
      tilt: { angle: -0.5, hinge: 0.31, rest: 0.1 },
      draw: [0.3, 0.82],
      bands: [
        { kind: 'orbit', tone: 'accent', gain: 0.59, draw: [0.3, 0.82], centre: [0.012, -0.018], radius: 0.7, halfWidth: 0.0034, size: 0.0135, phase: 0.36, speed: 0.012, gap: 0.09 },
      ],
    },
    {
      depth: -0.1,
      spin: 0.01,
      gearing: -0.1,
      tilt: { angle: 0.46, hinge: 0.62, rest: -0.2 },
      draw: [0.38, 0.9],
      bands: [
        { kind: 'orbit', tone: 'accent', gain: 0.5, draw: [0.38, 0.9], centre: [-0.034, 0.022], radius: 0.638, halfWidth: 0.0019, size: 0.0095, phase: 0.83, speed: -0.019, gap: 0.24 },
      ],
    },
    {
      depth: -0.1,
      spin: -0.012,
      gearing: 0.08,
      tilt: { angle: -0.4, hinge: 0.92, rest: 0.3 },
      draw: [0.46, 0.96],
      bands: [
        { kind: 'orbit', tone: 'primary', gain: 0.75, draw: [0.46, 0.96], centre: [0.03, 0.03], radius: 0.606, halfWidth: 0.0013, size: 0.007, phase: 0.1, speed: 0.027, gap: 0.42 },
      ],
    },
    // Limb: the structural ring with its graduated scale.
    {
      depth: 0,
      spin: 0.012,
      gearing: 0.03,
      tilt: { angle: 0.34, hinge: 0.2 },
      draw: [0, 0.6],
      plate: { inner: 0.93, outer: 1.012, thickness: 0.11, draw: [0.04, 0.42] },
      bands: [
        { kind: 'circle', tone: 'primary', gain: 0.95, draw: [0, 0.36], radius: 1.0065, halfWidth: 0.0052 },
        { kind: 'circle', tone: 'primary', gain: 0.7, draw: [0.08, 0.44], radius: 0.934, halfWidth: 0.0026, start: 0.5, direction: -1 },
        { kind: 'circle', tone: 'primary', gain: 0.42, draw: [0.14, 0.5], radius: 0.992, halfWidth: 0.0009, start: 0.25 },
        { kind: 'ticks', tone: 'primary', gain: 0.62, draw: [0.16, 0.6], inner: 0.992, outer: 0.979, count: 360, halfWidth: 0.0009, major: { every: 10, reach: 0.956 } },
        { kind: 'nodes', tone: 'primary', gain: 0.8, draw: [0.3, 0.62], radius: 0.948, count: 36, size: 0.0046, shape: 'lozenge', phase: 0 },
        { kind: 'nodes', tone: 'accent', gain: 1.05, draw: [0.4, 0.7], radius: 0.952, count: 4, size: 0.0105, shape: 'lozenge', phase: 0.125 },
      ],
    },
    // Script: the glyph band.
    {
      depth: 0.09,
      spin: -0.022,
      gearing: -0.06,
      tilt: { angle: -0.42, hinge: 0.7 },
      draw: [0.18, 0.92],
      plate: { inner: 0.778, outer: 0.908, thickness: 0.1, draw: [0.18, 0.5] },
      bands: [
        { kind: 'circle', tone: 'primary', gain: 0.72, draw: [0.18, 0.5], radius: 0.9035, halfWidth: 0.0021 },
        { kind: 'circle', tone: 'primary', gain: 0.72, draw: [0.22, 0.54], radius: 0.7825, halfWidth: 0.0021, start: 0.5, direction: -1 },
        { kind: 'circle', tone: 'primary', gain: 0.32, draw: [0.28, 0.6], radius: 0.893, halfWidth: 0.0008, arcs: { count: 32, fill: 0.7 } },
        { kind: 'glyphs', tone: 'primary', gain: 0.95, draw: [0.34, 0.92], radius: 0.8385, height: 0.079, count: 32, weight: 0.066 },
      ],
    },
    // Alidade: the lightest, nearest element, with its index hands. It rides just clear of the script
    // plate: any higher and the oblique view of the passage slides its rim across the glyphs.
    {
      depth: 0.115,
      spin: 0.045,
      gearing: 0.14,
      tilt: { angle: 0.7, hinge: 0.55 },
      draw: [0.5, 1],
      bands: [
        { kind: 'circle', tone: 'primary', gain: 0.8, draw: [0.5, 0.88], radius: 0.728, halfWidth: 0.0028, arcs: { count: 5, fill: 0.93, phase: 0.5 } },
        { kind: 'circle', tone: 'accent', gain: 0.31, draw: [0.56, 0.94], radius: 0.715, halfWidth: 0.0009, start: 0.3, direction: -1 },
        { kind: 'ticks', tone: 'primary', gain: 0.45, draw: [0.6, 0.96], inner: 0.735, outer: 0.744, count: 180, halfWidth: 0.0008, major: { every: 6, reach: 0.752 } },
        { kind: 'nodes', tone: 'primary', gain: 0.9, draw: [0.7, 1], radius: 0.738, count: 5, size: 0.13, shape: 'hand', phase: 0.5 },
        { kind: 'nodes', tone: 'accent', gain: 0.99, draw: [0.66, 0.98], radius: 0.728, count: 5, size: 0.012, shape: 'lozenge', phase: 0 },
      ],
    },
  ],
};
/**
 * The ring of the last two chapters. Lying on the water it is a bare graduated track; once it stands,
 * the second half of its formation writes the script around it. Its inside stays empty for the portal.
 */
export const GENESIS_RING: ArcanePreset = {
  name: 'genesis-ring',
  seed: 7703,
  colors: {
    primary: [1.0, 0.535, 0.15],
    accent: [0.5, 0.35, 1.0],
    flanks: [[0.020, 0.020, 0.052], [0.026, 0.020, 0.040]],
  },
  layers: [
    {
      depth: 0,
      spin: 0.006,
      gearing: 0,
      tilt: { angle: 0, hinge: 0 },
      draw: [0, 0.3],
      plate: { inner: 0.968, outer: 1.012, thickness: 0.05, draw: [0, 0.2] },
      bands: [
        { kind: 'circle', tone: 'primary', gain: 0.8, draw: [0, 0.3], radius: 1.0085, halfWidth: 0.0028 },
        { kind: 'circle', tone: 'primary', gain: 0.6, draw: [0.02, 0.32], radius: 0.9705, halfWidth: 0.0018, start: 0.5, direction: -1 },
        { kind: 'ticks', tone: 'primary', gain: 0.55, draw: [0.1, 0.4], inner: 1.002, outer: 0.994, count: 288, halfWidth: 0.0009, major: { every: 12, reach: 0.980 } },
        { kind: 'nodes', tone: 'accent', gain: 0.95, draw: [0.2, 0.45], radius: 0.986, count: 6, size: 0.0085, shape: 'lozenge', phase: 0.25 },
      ],
    },
    {
      depth: -0.05,
      spin: -0.014,
      gearing: -0.12,
      tilt: { angle: 0.3, hinge: 0.35 },
      draw: [0.5, 0.95],
      plate: { inner: 1.055, outer: 1.158, thickness: 0.04, draw: [0.5, 0.75] },
      bands: [
        { kind: 'circle', tone: 'primary', gain: 0.62, draw: [0.5, 0.78], radius: 1.1535, halfWidth: 0.0022 },
        { kind: 'circle', tone: 'primary', gain: 0.5, draw: [0.52, 0.8], radius: 1.0595, halfWidth: 0.0016, start: 0.5, direction: -1 },
        { kind: 'glyphs', tone: 'primary', gain: 0.85, draw: [0.6, 1], radius: 1.106, height: 0.066, count: 44, weight: 0.066, offset: 5 },
      ],
    },
    {
      depth: -0.16,
      spin: 0.018,
      gearing: 0.2,
      tilt: { angle: -0.4, hinge: 0.8 },
      draw: [0.6, 1],
      bands: [
        { kind: 'circle', tone: 'primary', gain: 0.45, draw: [0.6, 0.95], radius: 1.26, halfWidth: 0.0012, arcs: { count: 3, fill: 0.86 } },
        { kind: 'circle', tone: 'primary', gain: 0.8, draw: [0.7, 1], radius: 1.26, halfWidth: 0.0046, arcs: { count: 3, fill: 0.14, phase: 0.45 }, start: 0.4, direction: -1 },
        { kind: 'nodes', tone: 'accent', gain: 0.95, draw: [0.75, 1], radius: 1.26, count: 3, size: 0.012, shape: 'lozenge', phase: 0 },
      ],
    },
  ],
};

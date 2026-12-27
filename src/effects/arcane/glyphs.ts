import { DataTexture, FloatType, NearestFilter, RGBAFormat } from 'three';
import { createRng, type Rng } from '../../utils/rng';
import { FINE, HEAVY, MEDIUM, type Point, type Stroke } from '../../utils/strokes';

/** Must match the loop bound in arcGlyphs(). */
const MAX_STROKES = 6;

/** Cell frame of one sign: `a` runs along its seam, `b` across it from the whole limb to the broken one. */
interface Frame {
  point(a: number, b: number): Point;
  segment(from: Point, to: Point, weight: number): Stroke;
  /** Arc about (a, b), centred on `facing` turns from the +a axis. */
  arc(a: number, b: number, radius: number, facing: number, sweep: number, weight: number): Stroke;
  lozenge(a: number, b: number, scale?: number): Stroke;
}

function createFrame(turn: number, mirror: 1 | -1): Frame {
  const angle = turn * Math.PI * 2;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const point = (a: number, b: number): Point => [a * cos - b * mirror * sin, a * sin + b * mirror * cos];
  return {
    point,
    segment: (from, to, weight) => ({
      kind: 'segment', from: point(from[0], from[1]), to: point(to[0], to[1]), weight,
    }),
    arc: (a, b, radius, facing, sweep, weight) => ({
      kind: 'arc', centre: point(a, b), radius, start: turn + facing * mirror - sweep / 2, sweep, weight,
    }),
    lozenge: (a, b, scale = 1) => ({ kind: 'lozenge', centre: point(a, b), radius: 0.17 * scale }),
  };
}

type Rule = (rng: Rng, frame: Frame) => Stroke[];

/**
 * Original notation for the arcane instruments. Each sign is a small survey of the collision: a
 * curved limb, a broken limb, the seam between them, and a lozenge marking where it was measured.
 *
 * Construction rules, chosen so no sign can drift toward an existing script or emblem: no closed or
 * nearly closed circles, no discs, no crosses, no stacked bars, no upright stems, and strokes that
 * face one another across a gap instead of joining into letters.
 */
const RULES: readonly Rule[] = [
  // Contact: the broken limb closing over the whole one, the seam caught between them.
  (rng, f) => {
    const peak = rng.range(-0.25, 0.05);
    return [
      f.arc(0.05, -1.32, 1.02, 0.25, 0.24, HEAVY),
      f.segment([-0.9, 0.0], [peak, 0.6], MEDIUM),
      f.segment([peak + 0.17, 0.56], [0.72, 0.24], HEAVY),
      f.segment([-0.4, -0.04], [0.42, 0.12], FINE),
      f.lozenge(0.86, -0.16),
    ];
  },
  // Slip: one limb sheared along the seam, its two parts no longer lining up.
  (rng, f) => {
    const slip = rng.range(0.16, 0.26);
    return [
      f.arc(-slip, -0.06, 0.74, 0.71, 0.26, HEAVY),
      f.arc(slip - 0.3, -0.52, 1.24, 0.17, 0.11, MEDIUM),
      f.segment([-0.95, 0.2], [-0.28, 0.06], FINE),
      f.segment([-0.02, 0.0], [0.86, -0.18], MEDIUM),
      f.lozenge(slip + 0.42, -0.62),
    ];
  },
  // Dispersion: rays leaving one point of the seam, each reaching a different front.
  (rng, f) => {
    const spread = rng.range(0.05, 0.062);
    const ray = (k: number, from: number, to: number, weight: number): Stroke => {
      const angle = (0.115 + k * spread) * Math.PI * 2;
      const at = (r: number): Point => [-0.72 + Math.cos(angle) * r, -0.74 + Math.sin(angle) * r];
      return f.segment(at(from), at(to), weight);
    };
    return [
      f.lozenge(-0.72, -0.74, 0.95),
      ray(-1, 0.42, 1.42, FINE),
      ray(0, 0.62, 1.2, MEDIUM),
      ray(1, 0.42, 0.98, HEAVY),
      f.arc(-0.72, -0.74, 1.62, 0.115 + spread * 0.25, 0.13, HEAVY),
    ];
  },
  // Fault: a crack stepping through the crust beneath an intact arc.
  (rng, f) => {
    const step = rng.range(-0.1, 0.1);
    return [
      f.arc(0, -0.72, 1.45, 0.245, 0.17, MEDIUM),
      f.segment([-0.86, 0.16], [-0.3 + step, -0.12], HEAVY),
      f.segment([-0.3 + step, -0.12], [-0.02 + step, 0.26], FINE),
      f.segment([-0.02 + step, 0.26], [0.82, -0.2], HEAVY),
      f.segment([-0.5, -0.5], [0.1, -0.74], FINE),
      f.lozenge(0.52, -0.66),
    ];
  },
  // Reading: one front recorded twice as it travelled, and the broken line it was sighted along.
  (rng, f) => {
    const lag = rng.range(0.1, 0.14);
    return [
      f.arc(-0.2, -0.9, 1.0, 0.27 + lag / 2, 0.16, FINE),
      f.arc(-0.2, -0.9, 1.42, 0.27 - lag / 2, 0.19, HEAVY),
      f.segment([0.2, 0.04], [0.56, -0.4], MEDIUM),
      f.segment([0.68, -0.55], [0.84, -0.76], FINE),
      f.lozenge(-0.28, -0.52),
    ];
  },
  // Shard: a plate of crust with one side lifted away from the rest.
  (rng, f) => {
    const lift = rng.range(0.2, 0.3);
    return [
      f.segment([-0.84, 0.02], [-0.6, 0.56], MEDIUM),
      f.segment([-0.6, 0.56], [0.74, 0.22], HEAVY),
      f.segment([-0.66, -0.36], [0.2, -0.46 - lift], HEAVY),
      f.arc(-0.1, 0.02, 0.88, 0.95, 0.13, FINE),
      f.segment([-0.3, 0.14], [0.26, -0.08], FINE),
      f.lozenge(0.4, -0.3, 0.95),
    ];
  },
];

/** Packs signs one per row, two texels per stroke, for texelFetch. */
export function packSigns(signs: ReadonlyArray<readonly Stroke[]>): DataTexture {
  const width = MAX_STROKES * 2;
  const data = new Float32Array(width * signs.length * 4);
  signs.forEach((strokes, row) => {
    strokes.forEach((stroke, k) => {
      const texels =
        stroke.kind === 'segment'
          ? [1, ...stroke.from, stroke.to[0], stroke.to[1], 0, stroke.weight, 0]
          : stroke.kind === 'arc'
            ? [2, ...stroke.centre, stroke.radius, ((stroke.start % 1) + 1) % 1, stroke.sweep, stroke.weight, 0]
            : [3, ...stroke.centre, stroke.radius, 0, 0, HEAVY, 0];
      data.set(texels, (row * width + k * 2) * 4);
    });
  });
  const texture = new DataTexture(data, width, signs.length, RGBAFormat, FloatType);
  texture.minFilter = NearestFilter;
  texture.magFilter = NearestFilter;
  texture.needsUpdate = true;
  return texture;
}

/** A generated alphabet for the running bands of the instruments. */
export function createGlyphAlphabet(seed: number, count = 42): DataTexture {
  const rng = createRng(seed);
  return packSigns(
    Array.from({ length: count }, (_, glyph) => {
      const round = Math.floor(glyph / RULES.length);
      // Oblique orientations only. Stepping between successive uses of a rule, and mirroring every
      // other round, keeps its reappearances from looking like copies.
      const turn = (((glyph * 5 + round * 3) % 8) + 0.5) / 8 + rng.range(-0.02, 0.02);
      return RULES[glyph % RULES.length]!(rng, createFrame(turn, round % 2 === 0 ? 1 : -1));
    }),
  );
}

import type { RelicForm } from '../../effects/relics/Relic';
import type { Bar, Part } from '../../effects/relics/parts';
import { lerp, smoothstep } from '../../utils/math';

type Emblem = readonly [Part, Part, Part];
const TAU = Math.PI * 2;
/** Places a part on the outer ring at `degrees`, its length pointing outward. */
const onRing = (degrees: number, radius: number): Pick<Bar, 'at' | 'turn'> => {
  const angle = (degrees / 360) * TAU;
  return { at: [Math.cos(angle) * radius, Math.sin(angle) * radius, 0], turn: [0, 0, degrees] };
};
/** The same three pieces of metal for every instrument, cast differently: that keeps them one shader program. */
const piece = (size: Bar['size'], degrees: number, radius: number, finish: Partial<Bar> = {}): Bar => ({
  kind: 'bar', size, bevel: Math.min(0.012, size[1] * 0.4, size[2] * 0.4), shadowless: true, ...onRing(degrees, radius), ...finish,
});

/** What each entry of the record wears on its outer ring. */
export const EMBLEMS: Readonly<Record<string, Emblem>> = {
  // Three sights closing in on one point.
  defendit360: [
    piece([0.26, 0.050, 0.022], 90, 1.06, { taper: [0.15, 1], substance: 'gold' }),
    piece([0.26, 0.050, 0.022], 210, 1.06, { taper: [0.15, 1], substance: 'gold' }),
    piece([0.26, 0.050, 0.022], 330, 1.06, { taper: [0.15, 1], substance: 'gold' }),
  ],
  // A balance: a beam across the top and a pan at either end.
  dicoding: [
    piece([0.030, 0.62, 0.020], 90, 1.13, { substance: 'gold' }),
    { kind: 'disc', radius: 0.17, thick: 0.022, bevel: 0.010, at: [-0.60, 0.99, 0], turn: [72, 0, 0], shadowless: true },
    { kind: 'disc', radius: 0.17, thick: 0.022, bevel: 0.010, at: [0.60, 0.99, 0], turn: [72, 0, 0], shadowless: true },
  ],
  // Blocks fitted one after another.
  bni: [
    piece([0.105, 0.105, 0.060], 62, 1.12),
    piece([0.105, 0.105, 0.060], 48, 1.12, { substance: 'gold' }),
    piece([0.105, 0.105, 0.060], 34, 1.12),
  ],
  // A slab of dark glass held between two rails.
  bangkit: [
    piece([0.20, 0.120, 0.018], 270, 1.17, { substance: 'glass' }),
    piece([0.23, 0.014, 0.030], 263.2, 1.178, { turn: [0, 0, 270], substance: 'gold' }),
    piece([0.23, 0.014, 0.030], 276.8, 1.178, { turn: [0, 0, 270], substance: 'gold' }),
  ],
  // The first instrument is the plainest: one pointer and two marks.
  'juhdi-sakti': [
    piece([0.16, 0.060, 0.024], 90, 1.10, { taper: [1, 0.12], substance: 'gold' }),
    piece([0.060, 0.022, 0.024], 70, 1.03),
    piece([0.060, 0.022, 0.024], 110, 1.03),
  ],
};
/** Schools: a pediment of three steps. */
const SCHOOL: Emblem = [
  piece([0.030, 0.40, 0.034], 90, 1.03),
  piece([0.030, 0.28, 0.034], 90, 1.11),
  piece([0.030, 0.15, 0.034], 90, 1.19, { substance: 'gold' }),
];

/** Three rings, each hung in the one around it, with a star in the middle. Outer radius 1. */
export const gimbal = (glow: RelicForm['glow'], star: number, emblem: Emblem = SCHOOL): RelicForm => ({
  parts: [
    { kind: 'arc', radius: [0.955, 0.955], sweep: 360, across: 0.045, thick: 0.020, bevel: 0.007, engraving: 'scale' },
    { kind: 'arc', radius: [0.785, 0.785], sweep: 360, across: 0.018, thick: 0.040, bevel: 0.007, substance: 'gold' },
    { kind: 'arc', radius: [0.600, 0.600], sweep: 360, across: 0.075, thick: 0.014, bevel: 0.006, engraving: 'text' },
    { kind: 'bar', size: [0.075, 0.020, 0.020], bevel: 0.006, substance: 'gold', at: [0.86, 0, 0] },
    { kind: 'bar', size: [0.075, 0.020, 0.020], bevel: 0.006, substance: 'gold', at: [-0.86, 0, 0] },
    ...emblem,
  ],
  heart: { at: [0, 0, 0], radius: 0.10 },
  glow,
  power: 0.42,
  halo: { size: 2.6, gain: 0.10, star },
  move(motions, awake, seconds) {
    // At rest the rings lie almost flat in one another; read, they swing open.
    motions[1]!.tip = lerp(0.35, 1.05, awake) + 0.10 * Math.sin(seconds * 0.21);
    motions[2]!.tip = lerp(-0.25, -0.62, awake) + 0.08 * Math.sin(seconds * 0.17 + 1);
    motions[2]!.turn = seconds * 0.07;
  },
});

const [WIDE, TALL] = [0.70, 1];
const rail = (x: number, y: number, half: number, upright: boolean, across: number, thick: number, z: number, finish: Partial<Bar>): Bar => ({
  kind: 'bar', size: [half, across, thick], bevel: 0.009, at: [x, y, z], turn: [0, 0, upright ? 90 : 0], ...finish,
});
const CORNERS = [[-WIDE, TALL], [WIDE, TALL], [WIDE, -TALL], [-WIDE, -TALL]] as const;
/** The inner rail stands this far inside the outer one, and its half thickness. */
const [INSET, FINE] = [0.095, 0.013];

/** What the chart folds into: the frame of a doorway, one rail inside the other, a boss on each corner. Half height 1. */
export const threshold: RelicForm = {
  parts: [
    rail(-WIDE, 0, TALL, true, 0.040, 0.070, 0, { engraving: 'text' }),
    rail(WIDE, 0, TALL, true, 0.040, 0.070, 0, { engraving: 'text' }),
    rail(0, TALL, WIDE, false, 0.040, 0.066, 0, { engraving: 'text' }),
    rail(0, -TALL, WIDE, false, 0.040, 0.066, 0, { engraving: 'text' }),
    rail(-WIDE + INSET, 0, TALL - INSET + FINE, true, FINE, 0.030, -0.03, { substance: 'gold', bevel: 0.006 }),
    rail(WIDE - INSET, 0, TALL - INSET + FINE, true, FINE, 0.030, -0.03, { substance: 'gold', bevel: 0.006 }),
    rail(0, TALL - INSET, WIDE - INSET, false, FINE, 0.028, -0.03, { substance: 'gold', bevel: 0.006 }),
    rail(0, -TALL + INSET, WIDE - INSET, false, FINE, 0.028, -0.03, { substance: 'gold', bevel: 0.006 }),
    ...CORNERS.map(([x, y]): Bar => ({ kind: 'bar', size: [0.066, 0.066, 0.092], bevel: 0.012, at: [x, y, 0], shadowless: true })),
    ...CORNERS.map(([x, y]): Bar => ({ kind: 'bar', size: [0.030, 0.030, 0.108], bevel: 0.010, at: [x, y, 0], turn: [0, 0, 45], substance: 'gold', shadowless: true })),
  ],
  heart: { at: [0, 0, -0.35], radius: 0.30, line: [0, 0.7, 0] },
  glow: [0.52, 0.50, 1.0],
  power: 0.34,
  grain: 2.6,
  // The corners are set first; the rails then run from the middle of each side to meet them.
  built: { bars: 8, share: (awake) => smoothstep(0.08, 1, awake) },
  move(motions, awake) {
    for (let i = 8; i < motions.length; i++) motions[i]!.scale = smoothstep(0, 0.22, awake) + 1e-4;
  },
};
/** What stands behind the door reaches this far, half width and half height: just into the inner rails, so that no wall lies in the plane of a rail. */
export const OPENING = [WIDE - INSET - FINE + 0.008, TALL - INSET - FINE + 0.008] as const;

/**
 * A point on the centre line of the door frame for each of `count` stars, down the left side and round
 * again. The first four sides get stars by their length, and a star always stands on every corner, so
 * straight lines from one to the next draw the whole rectangle.
 */
export function outline(count: number): Array<readonly [number, number]> {
  const sides = [[-WIDE, TALL], [-WIDE, -TALL], [WIDE, -TALL], [WIDE, TALL]] as const;
  const lengths = [TALL, WIDE, TALL, WIDE].map((half) => (half / (2 * (TALL + WIDE))) * count);
  const steps = lengths.map((length) => Math.max(1, Math.floor(length)));
  for (let left = count - steps.reduce((sum, n) => sum + n, 0); left > 0; left--) {
    const short = lengths.map((length, i) => length - steps[i]!);
    steps[short.indexOf(Math.max(...short))]!++;
  }
  return sides.flatMap(([x, y], i) => {
    const [tx, ty] = sides[(i + 1) % 4]!;
    return Array.from({ length: steps[i]! }, (_, k) => [x + ((tx - x) * k) / steps[i]!, y + ((ty - y) * k) / steps[i]!] as const);
  });
}

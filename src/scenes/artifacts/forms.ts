import type { RelicForm } from '../../effects/relics/Relic';
import type { Arc, Bar, Part } from '../../effects/relics/parts';
import { lerp, smoothstep } from '../../utils/math';

/**
 * One relic per project, keyed by project id. Each is the idea of the work turned into an object:
 * no logos, no devices, and no two with the same outline. Lengths in relic units.
 */
const TURN = 360;
const radians = Math.PI / 180;

/* Snap Share. Two halves that never touch, cut so that each fits the other, and blocks crossing the gap. */
const WARDS = [0.10, 0.20, 0.08, 0.16] as const;
const CHUNKS = 7;

function yoke(side: 1 | -1): Part[] {
  const at = [side * 0.13, 0, 0] as const;
  const lean = side * -24;
  const start = side === 1 ? -68 : 112;
  const wards = WARDS.map((_, i): Bar => {
    // What stands out on one half is missing from the other.
    const length = side === 1 ? WARDS[i]! : 0.28 - WARDS[i]!;
    const angle = start + 32 + i * 24;
    const middle = 0.70 - length / 2;
    const [x, y] = [Math.cos(angle * radians) * middle, Math.sin(angle * radians) * middle];
    const swung = lean * radians;
    return {
      kind: 'bar', size: [length / 2 + 0.03, 0.036, 0.05], bevel: 0.009, taper: [0.8, 1],
      at: [at[0] + x * Math.cos(swung), y, -x * Math.sin(swung)], turn: [0, lean, angle],
    };
  });
  const horn: Arc = {
    kind: 'arc', radius: [0.78, 0.78], sweep: 136, across: 0.105, thick: 0.12, bevel: 0.016,
    taper: [0.12, 0.12], belly: 1, engraving: 'text', at, turn: [0, lean, start],
  };
  const guard: Arc = {
    kind: 'arc', radius: [0.955, 0.955], sweep: 104, across: 0.018, thick: 0.055, bevel: 0.006,
    taper: [0.3, 0.3], belly: 0.9, substance: 'gold', at, turn: [0, lean, start + 16],
  };
  const mouth: Arc = {
    kind: 'arc', radius: [0.135, 0.135], sweep: TURN, across: 0.024, thick: 0.045, bevel: 0.008,
    substance: 'gold', at: [side * 0.50, 0, side * 0.16], turn: [0, 90 + lean, 0],
  };
  return [horn, guard, mouth, ...wards];
}

const handover: RelicForm = {
  parts: [
    ...yoke(-1),
    ...yoke(1),
    ...Array.from({ length: CHUNKS }, (): Bar => ({
      kind: 'bar', size: [0.052, 0.052, 0.052], bevel: 0.008, substance: 'glass', engraving: 'lines', luminous: true, shadowless: true,
    })),
  ],
  heart: { at: [0, 0, 0], radius: 0.10, line: [0.38, 0, 0.12] },
  glow: [0.40, 0.17, 1.0],
  power: 1.5,
  inlay: 2.6,
  halo: { size: 1.1, gain: 0.075 },
  move(motions, awake, seconds) {
    const first = motions.length - CHUNKS;
    for (let i = 0; i < CHUNKS; i++) {
      const motion = motions[first + i]!;
      const s = (i / CHUNKS + seconds * 0.035) % 1;
      const x = lerp(-0.60, 0.60, s);
      motion.offset.set(x, 0.05 * Math.sin(s * Math.PI * 2 + 0.6), x * 0.32);
      motion.turn = s * Math.PI;
      motion.scale = lerp(0.35, 1, awake) * smoothstep(0, 0.14, s) * (1 - smoothstep(0.86, 1, s));
    }
  },
};

/* Reflect. Ten days around a black mirror, each blade longer than the one before. */
const DAYS = 10;
const blade = (i: number): Arc => {
  const from = (112 - i * 33) * radians;
  const length = 0.20 + 0.052 * i;
  const bend = 0.62;
  const heading = from + 38 * radians;
  const turn = heading - Math.PI / 2;
  const root = 0.45;
  return {
    kind: 'arc', radius: [bend, bend], sweep: length / bend / radians, across: 0.062 + i * 0.004, thick: 0.017, bevel: 0.007,
    taper: [0.9, 0.05], belly: 0.32, engraving: 'lines',
    at: [Math.cos(from) * root - Math.cos(turn) * bend, Math.sin(from) * root - Math.sin(turn) * bend, -0.10 + i * 0.022],
    turn: [0, 0, turn / radians],
  };
};

const mirror: RelicForm = {
  parts: [
    { kind: 'disc', radius: 0.335, thick: 0.028, bevel: 0.010, dome: 0.085, substance: 'glass', at: [0, 0, 0.05] },
    { kind: 'arc', radius: [0.375, 0.375], sweep: TURN, across: 0.036, thick: 0.075, bevel: 0.012, substance: 'gold', at: [0, 0, 0.03] },
    ...Array.from({ length: DAYS }, (_, i) => blade(i)),
    { kind: 'arc', radius: [0.425, 0.425], sweep: TURN, across: 0.007, thick: 0.007, bevel: 0.003, substance: 'light', at: [0, 0, -0.03] },
    { kind: 'arc', radius: [0.985, 0.985], sweep: 300, across: 0.030, thick: 0.010, bevel: 0.004, engraving: 'scale', at: [0, 0, -0.16], turn: [0, 0, 130] },
  ],
  heart: { at: [0, 0, -0.03], radius: 0.05, ring: 0.425 },
  glow: [0.13, 0.27, 1.0],
  power: 0.85,
  halo: { size: 1.25, gain: 0.16 },
  move(motions, awake, seconds) {
    for (let i = 0; i < DAYS; i++) {
      // Kept closed in the dark; opened, the blades breathe one after another.
      const breath = 0.012 * Math.sin(seconds * 0.4 - i * 0.55) * awake;
      motions[2 + i]!.turn = lerp(-0.30 - 0.02 * i, 0, smoothstep(i * 0.05, 0.55 + i * 0.05, awake)) + breath;
    }
    motions[3 + DAYS]!.turn = seconds * 0.01;
  },
};

/* Family Agent. Five of different stature around one fire. */
const SEATS = [
  { angle: 90, height: 0.74, width: 0.150, thick: 0.060, top: 0.72 },
  { angle: 162, height: 0.64, width: 0.105, thick: 0.050, top: 0.55 },
  { angle: 234, height: 0.42, width: 0.170, thick: 0.070, top: 0.90 },
  { angle: 306, height: 0.30, width: 0.085, thick: 0.045, top: 0.50 },
  { angle: 18, height: 0.54, width: 0.120, thick: 0.050, top: 0.35 },
] as const;
const FLOOR = -0.62;

const council: RelicForm = {
  parts: [
    { kind: 'disc', radius: 0.80, thick: 0.045, bevel: 0.014, engraving: 'text', at: [0, FLOOR, 0], turn: [-90, 0, 0] },
    { kind: 'disc', radius: 0.30, thick: 0.05, bevel: 0.014, engraving: 'lines', at: [0, FLOOR + 0.07, 0], turn: [-90, 0, 0] },
    ...SEATS.map(({ angle, height, width, thick, top }): Bar => ({
      kind: 'bar', size: [height, width, thick], bevel: 0.012, taper: [1, top], engraving: 'text',
      at: [Math.cos(angle * radians) * 0.53, FLOOR + height + 0.03, -Math.sin(angle * radians) * 0.53],
      // Upright, facing the fire.
      turn: [0, angle + 90, 90],
    })),
    { kind: 'arc', radius: [0.53, 0.53], sweep: TURN, across: 0.012, thick: 0.012, bevel: 0.004, substance: 'gold', at: [0, FLOOR + 0.42, 0], turn: [-90, 0, 0] },
  ],
  heart: { at: [0, FLOOR + 0.40, 0], radius: 0.10 },
  glow: [1.0, 0.40, 0.10],
  power: 1.15,
  halo: { size: 1.2, gain: 0.16, star: 3.2 },
  move(motions, awake, seconds) {
    SEATS.forEach((_, i) => {
      motions[2 + i]!.offset.set(0.010 * Math.sin(seconds * 0.5 + i * 1.9) * awake, 0, lerp(0.10, 0, awake));
    });
  },
};

/* Apex. A spire taken apart along its axis, down to what glows inside it. */
const SLABS = [
  [0.02, 0.14], [0.16, 0.25], [0.27, 0.335], [0.335, 0.285], [0.28, 0.235], [0.23, 0.185], [0.18, 0.135], [0.13, 0.085], [0.08, 0.008],
] as const;
const SLAB = 0.074;
const PITCH = 0.212;

const spire: RelicForm = {
  parts: [
    ...SLABS.map(([below, above], i): Bar => {
      const full = Math.max(below, above);
      const last = i === SLABS.length - 1;
      return {
        kind: 'bar', size: [last ? SLAB * 2 : SLAB, full, full], bevel: 0.009, taper: [below / full, above / full],
        engraving: last || i === 0 ? undefined : 'lines',
        // Each piece is turned a little further than the one below it.
        at: [0, -0.90 + i * PITCH + (last ? SLAB : 0), 0], turn: [0, i * 5 - 20, 90],
      };
    }),
    { kind: 'bar', size: [0.86, 0.026, 0.026], bevel: 0.010, substance: 'light', at: [0, -0.04, 0], turn: [0, 45, 90] },
    { kind: 'arc', radius: [0.60, 0.60], sweep: 286, across: 0.040, thick: 0.012, bevel: 0.004, engraving: 'scale', at: [0, -0.10, 0], turn: [-76, 9, 200] },
  ],
  heart: { at: [0, -0.04, 0], radius: 0.06, line: [0, 0.80, 0] },
  glow: [1.0, 0.060, 0.120],
  power: 1.0,
  halo: { size: 1.2, gain: 0.10 },
  move(motions, awake, seconds) {
    SLABS.forEach((_, i) => {
      const from = i - 3;
      const motion = motions[i]!;
      // Along its own x, which stands upright: the pieces close up in the dark.
      motion.offset.set(lerp(-0.050 * from, 0.010 * from, awake), 0, 0);
      if (i === 5) motion.offset.set(motion.offset.x, 0.10 * awake, 0.13 * awake);
    });
    motions[motions.length - 1]!.turn = seconds * 0.05;
  },
};

/* Journey. A ramp without a single step, a rail beside it, and an open door at the top. */
const RISE = 1.20;
const ROUNDS = 2.25 * TURN;
const BASE = -0.80;
const TOP = BASE + RISE;
/** The last turn arrives beside the axis, walking away from the reader, straight through the door. */
const LANDING = 0.17;

const ascent: RelicForm = {
  parts: [
    { kind: 'disc', radius: 0.80, thick: 0.030, bevel: 0.012, engraving: 'text', at: [0, BASE - 0.05, 0], turn: [-90, 0, 0] },
    {
      kind: 'arc', radius: [0.63, LANDING], sweep: ROUNDS, across: 0.105, thick: 0.024, bevel: 0.008, rise: RISE, taper: [1, 0.75],
      engraving: 'lines', luminous: true, at: [0, BASE, 0], turn: [-90, 0, -90],
    },
    {
      kind: 'arc', radius: [0.745, 0.255], sweep: ROUNDS, across: 0.008, thick: 0.008, bevel: 0.003, rise: RISE,
      substance: 'gold', at: [0, BASE + 0.085, 0], turn: [-90, 0, -90],
    },
    { kind: 'bar', size: [RISE / 2 - 0.02, 0.040, 0.040], bevel: 0.010, taper: [1.4, 0.8], at: [0, BASE + RISE / 2 - 0.02, 0], turn: [0, 45, 90] },
    { kind: 'disc', radius: 0.235, thick: 0.018, bevel: 0.008, engraving: 'lines', at: [0.07, TOP - 0.03, -0.12], turn: [-90, 0, 0] },
    { kind: 'bar', size: [0.150, 0.026, 0.042], bevel: 0.008, at: [LANDING - 0.115, TOP + 0.135, -0.13], turn: [0, 0, 90] },
    { kind: 'bar', size: [0.150, 0.026, 0.042], bevel: 0.008, at: [LANDING + 0.115, TOP + 0.135, -0.13], turn: [0, 0, 90] },
    { kind: 'arc', radius: [0.115, 0.115], sweep: 180, across: 0.026, thick: 0.042, bevel: 0.008, at: [LANDING, TOP + 0.275, -0.13] },
  ],
  heart: { at: [LANDING, TOP + 0.20, -0.13], radius: 0.07 },
  glow: [1.0, 0.58, 0.24],
  power: 0.85,
  halo: { size: 0.95, gain: 0.20, star: 2.8 },
  flow: (awake) => awake * 1.02,
};

export const FORMS: Readonly<Record<string, RelicForm>> = {
  'snap-share': handover,
  reflect: mirror,
  'family-agent': council,
  apex: spire,
  journey: ascent,
};

/** The path the relics are carried along, in relic units about the middle of the orbit. */
export const trackForm = (radius: number): RelicForm => ({
  parts: [
    { kind: 'arc', radius: [radius, radius], sweep: TURN, across: 0.060, thick: 0.012, bevel: 0.005, engraving: 'scale', turn: [-90, 0, 0] },
    { kind: 'arc', radius: [radius + 0.13, radius + 0.13], sweep: TURN, across: 0.010, thick: 0.010, bevel: 0.004, substance: 'gold', turn: [-90, 0, 0] },
  ],
  heart: { at: [0, 0, 0], radius: 0.1 },
  glow: [0, 0, 0],
  power: 0,
  move(motions, _, seconds) {
    motions[0]!.turn = seconds * 0.004;
  },
});

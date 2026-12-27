import type { ArcaneBand, Tone } from './preset';

export const number = (value: number): string => {
  const text = String(value);
  return /[.e]/.test(text) ? text : `${text}.0`;
};
// Only accents answer to the pulse; gold stays metal.
const tone = (value: Tone): string => (value === 'primary' ? 'uPrimary' : 'uAccent * (1.0 + uEnergy)');
const NODE_SHAPES = { lozenge: 0, hand: 1 } as const;

/** Radial extent a band can touch, used both to skip work and to size the geometry. */
export function extent(band: ArcaneBand): [number, number] {
  switch (band.kind) {
    case 'circle':
      return [band.radius - band.halfWidth, band.radius + band.halfWidth];
    case 'ticks':
      return [Math.min(band.inner, band.outer, band.major.reach), Math.max(band.inner, band.outer, band.major.reach)];
    case 'nodes':
      return band.shape === 'hand'
        ? [band.radius, band.radius + band.size]
        : [band.radius - band.size * 1.2, band.radius + band.size * 1.2];
    case 'orbit': {
      const swing = Math.hypot(...band.centre) + band.size * 1.2;
      return [band.radius - swing, band.radius + swing];
    }
    case 'glyphs':
      return [band.radius - band.height * 0.65, band.radius + band.height * 0.65];
  }
}

/** Emits a specialised call per band, so a ring costs only what it actually draws. */
function emit(band: ArcaneBand): string {
  const stage = `arcStage(${number(band.draw[0])}, ${number(band.draw[1])})`;
  const ink = `${tone(band.tone)}, ${number(band.gain)}`;
  const args = (...values: number[]): string => values.map(number).join(', ');
  switch (band.kind) {
    case 'circle': {
      const { count = 0, fill = 1, phase = 0 } = band.arcs ?? {};
      return `arcCircle(${args(band.radius, band.halfWidth, count, fill, phase)}, arcEase(${stage}), ${args(band.start ?? 0, band.direction ?? 1)}, ${ink});`;
    }
    case 'ticks':
      return `arcTicks(${args(band.inner, band.outer, band.count, band.halfWidth, band.major.every, band.major.reach)}, ${stage}, ${number(band.direction ?? 1)}, ${ink});`;
    case 'nodes':
      return `arcNodes(${args(band.radius, band.count, band.phase ?? 0, band.size)}, ${NODE_SHAPES[band.shape]}, ${stage}, ${ink});`;
    case 'orbit':
      return `arcOrbit(vec2(${args(...band.centre)}), ${args(band.radius, band.halfWidth, band.size)}, ${number(band.phase)} + uClock * ${number(band.speed)}, ${args(Math.sign(band.speed), band.gap)}, arcEase(${stage}) * (1.0 - uRelease), ${ink});`;
    case 'glyphs':
      return `arcGlyphs(uAlphabet, ${args(band.radius, band.height, band.count, band.offset ?? 0, band.weight)}, ${stage}, ${tone(band.tone)}, uAccent, ${number(band.gain)});`;
  }
}

/** The GLSL that draws `bands` in the running kit frame, each only where it can be seen. */
export function emitBands(bands: readonly ArcaneBand[]): string {
  const margin = 0.03;
  return bands
    .map((band) => {
      const [lo, hi] = extent(band);
      let reach = `arcR > ${number(lo - margin)} && arcR < ${number(hi + margin)}`;
      if (band.kind === 'ticks' && band.within) {
        const { count, fill, phase = 0 } = band.within;
        reach += ` && abs(fract(arcA * ${number(count)} + ${number(phase)}) - 0.5) < ${number(fill / 2)}`;
      }
      return `  arcInlaid = ${band.tone === 'primary'};\n  if (${reach}) ${emit(band)}`;
    })
    .join('\n');
}

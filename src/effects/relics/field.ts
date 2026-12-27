import type { Part } from './parts';

const number = (value: number): string => value.toFixed(5);
const vector = (...values: number[]): string => `vec${values.length}(${values.map(number).join(', ')})`;

function distance(part: Part): string {
  if (part.kind === 'orb') return `length(q) - ${number(part.radius)}`;
  if (part.kind === 'disc') {
    return `partDisc(q, ${[part.radius, part.thick, part.bevel, part.dome ?? 0].map(number).join(', ')})`;
  }
  const taper = `${vector(...(part.taper ?? [1, 1]))}, ${number(part.belly ?? 0)}`;
  if (part.kind === 'bar') return `partBar(q, ${vector(...part.size)}, ${number(part.bevel)}, ${taper})`;
  const sweep = (part.sweep * Math.PI) / 180;
  const shape = `q, ${vector(...part.radius)}, ${number(sweep)}, ${vector(part.across, part.thick)}, ${number(part.bevel)}, ${number(part.rise ?? 0)}, ${taper}`;
  return part.sweep > 360
    ? `partArc(${shape}, ${Math.ceil(part.sweep / 360) + 1})`
    : `partArcShort(${shape}, ${vector(Math.cos(sweep / 2), Math.sin(sweep / 2))})`;
}

/** The parts that cast shadow, as one GLSL function over `uUnpose`, the inverse poses in part order. */
export function emitField(parts: readonly Part[]): string {
  const lines = parts.flatMap((part, i) =>
    part.shadowless || part.substance === 'light'
      ? []
      : [`  q = (uUnpose[${i}] * vec4(p, 1.0)).xyz; d = min(d, ${distance(part)});`],
  );
  return `float relicField(vec3 p) {\n  float d = 9.0;\n  vec3 q;\n${lines.join('\n')}\n  return d;\n}`;
}

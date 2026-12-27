/** Pen strokes of the project's own notation, in a cell from -1 to 1. Arc angles are in turns. */
export type Point = readonly [number, number];

export type Stroke =
  | { kind: 'segment'; from: Point; to: Point; weight: number }
  | { kind: 'arc'; centre: Point; radius: number; start: number; sweep: number; weight: number }
  | { kind: 'lozenge'; centre: Point; radius: number };

export const HEAVY = 1;
export const MEDIUM = 0.68;
export const FINE = 0.4;

const at = ([x, y]: Point): string => `${x.toFixed(3)} ${(-y).toFixed(3)}`;

/** The stroke as an SVG path in the same cell, y pointing down. A lozenge is a filled shape. */
export function strokePath(stroke: Stroke): string {
  if (stroke.kind === 'segment') return `M${at(stroke.from)}L${at(stroke.to)}`;
  const [cx, cy] = stroke.centre;
  const r = stroke.radius;
  if (stroke.kind === 'lozenge') return `M${at([cx - r / 1.5, cy])}L${at([cx, cy + r])}L${at([cx + r / 1.5, cy])}L${at([cx, cy - r])}Z`;
  const on = (turn: number): Point => [cx + r * Math.cos(turn * Math.PI * 2), cy + r * Math.sin(turn * Math.PI * 2)];
  return `M${at(on(stroke.start))}A${r} ${r} 0 ${stroke.sweep > 0.5 ? 1 : 0} 0 ${at(on(stroke.start + stroke.sweep))}`;
}

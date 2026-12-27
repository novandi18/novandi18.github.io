import { FINE, HEAVY, MEDIUM, type Point, type Stroke } from '../utils/strokes';

const line = (from: Point, to: Point, weight: number): Stroke => ({ kind: 'segment', from, to, weight });
const arc = (centre: Point, radius: number, start: number, sweep: number, weight: number): Stroke => ({
  kind: 'arc', centre, radius, start, sweep, weight,
});
const mark = (centre: Point, radius = 0.17): Stroke => ({ kind: 'lozenge', centre, radius });

/**
 * One original sign per capability, cut into the instrument of Chapter II and drawn beside the
 * matching entry. Same hand as the generated glyphs: open strokes, never a letter or a known emblem.
 */
export const SIGNS: Readonly<Record<string, readonly Stroke[]>> = {
  // Layers resting on one another, each shifted by what it adds.
  software: [
    line([-0.8, 0.46], [0.36, 0.74], MEDIUM),
    line([-0.5, 0.06], [0.76, 0.36], HEAVY),
    line([-0.82, -0.42], [0.3, -0.14], HEAVY),
    line([-0.26, -0.72], [0.34, -0.57], FINE),
    mark([0.66, -0.38]),
  ],
  // A pane held at an angle, and the reach of the hand around it.
  mobile: [
    line([-0.72, 0.36], [-0.36, -0.76], HEAVY),
    line([-0.18, 0.58], [0.06, -0.14], MEDIUM),
    arc([-0.42, -0.24], 1.2, -0.07, 0.2, HEAVY),
    line([0.22, -0.72], [0.56, -0.62], FINE),
    mark([0.12, -0.46]),
  ],
  // One observation, weighed along several paths.
  intelligence: [
    mark([-0.7, -0.48]),
    line([-0.46, -0.32], [0.08, 0.02], HEAVY),
    line([0.26, 0.2], [0.5, 0.76], MEDIUM),
    line([0.32, 0.08], [0.86, 0.12], HEAVY),
    line([0.24, -0.1], [0.62, -0.56], MEDIUM),
    arc([-0.7, -0.48], 1.06, 0.15, 0.13, FINE),
  ],
  // An arch, and the uneven ground it has to carry its load to.
  systems: [
    arc([0, -0.62], 1.24, 0.13, 0.24, HEAVY),
    line([-0.8, -0.2], [-0.14, -0.34], MEDIUM),
    line([0.1, -0.24], [0.78, -0.06], MEDIUM),
    line([-0.56, -0.68], [0.6, -0.56], HEAVY),
    mark([0.02, 0.2]),
  ],
};

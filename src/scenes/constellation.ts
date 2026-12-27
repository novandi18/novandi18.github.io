import { Matrix4, Vector2, Vector3 } from 'three';
import { CERTIFICATIONS, EDUCATION, EXPERIENCE, RECOGNITION } from '../content/chronicle';
import type { CameraPose, Vec3Tuple } from '../engine/contracts';
import { MonotoneCurve } from '../utils/curve';
import { smoothstep } from '../utils/math';

/**
 * The star chart of Chapter V, and the one thing Chapters IV and V have to agree on: the relics end
 * as its brightest stars. Every star is an entry of the owner's record, and height is time: the
 * present on top, the past below and further away.
 */
export type Layer = 'experience' | 'education' | 'credential';

export interface ChartStar {
  id: string;
  layer: Layer;
  /** Decimal year. */
  date: number;
  /** World units, in the chart's own axes: right, up, toward the reader. */
  place: Vector3;
}

/** `2025-06` to 2025.42; a bare year counts from its beginning. */
export function decimalYear(value: string | number): number {
  const [year, month = '01'] = String(value).split('-');
  return Number(year) + (Number(month) - 1) / 12;
}

const roles = EXPERIENCE.map(({ id, start }) => ({ id, date: decimalYear(start) }));
/** Years apart become distance, compressed so that a long gap is longer without emptying the frame. */
const descent = roles.reduce<number[]>((heights, { date }, i) => {
  if (i === 0) return [0];
  const gap = roles[i - 1]!.date - date;
  return [...heights, heights[i - 1]! - 0.62 - 0.24 * Math.sqrt(gap)];
}, []);

const [newest, oldest] = [roles[0]!, roles[roles.length - 1]!];
const years = [oldest.date - 3, ...roles.map(({ date }) => date).reverse(), newest.date + 1];
const heights = [descent[descent.length - 1]! - 0.95, ...[...descent].reverse(), 0.32];
const climb = new MonotoneCurve(years, heights);

/** Height of a date in the chart. */
export const heightOf = (date: number): number => climb.at(date);

const WANDER = [0, 0.30, -0.16, 0.26, -0.20] as const;
const experience = roles.map(({ id, date }, i): ChartStar => ({
  id, layer: 'experience', date,
  place: new Vector3(WANDER[i % WANDER.length], descent[i], -0.52 * i),
}));

const education = EDUCATION.map(({ id, startYear }, i): ChartStar => ({
  id, layer: 'education', date: startYear,
  place: new Vector3(-0.66 + i * 0.36, heightOf(startYear), -2.5 - i * 0.4),
}));

/** Only the year of a credential is known, so those of one year stand side by side, in the order listed. */
const listed = [...CERTIFICATIONS, ...RECOGNITION];
const credential = listed.map(({ id, year }, i): ChartStar => {
  const peers = listed.filter((other) => other.year === year);
  const place = peers.findIndex((other) => other.id === id);
  const share = peers.length > 1 ? place / (peers.length - 1) - 0.5 : 0;
  // A year's own room in the chart runs from its first day to its last.
  const [low, high] = [heightOf(year), heightOf(Math.min(year + 1, newest.date + 0.8))];
  const swing = Math.sin(i * 2.4 + 0.6);
  return {
    id, layer: 'credential', date: year,
    place: new Vector3(0.36 + 0.62 * swing + share * 0.3, (low + high) / 2 - share * (high - low) * 0.9, -1.55 - 0.75 * (0.5 + 0.5 * Math.cos(i * 1.7))),
  };
});

export const STARS: readonly ChartStar[] = [...experience, ...education, ...credential];
export const COUNT = { experience: experience.length, education: education.length, credential: credential.length } as const;

/** Pairs of stars joined by a path. Paths run through one layer, from an entry to the one before it. */
export const PATHS: ReadonlyArray<readonly [number, number]> = [
  [0, COUNT.experience] as const,
  [COUNT.experience, COUNT.education] as const,
  [COUNT.experience + COUNT.education, COUNT.credential] as const,
].flatMap(([first, count]) => Array.from({ length: Math.max(count - 1, 0) }, (_, i) => [first + i, first + i + 1] as const));

/** All stars as one loop: down the roles and the schools, and back up the credentials. */
export const LOOP: readonly number[] = [
  ...Array.from({ length: COUNT.experience + COUNT.education }, (_, i) => i),
  ...Array.from({ length: COUNT.credential }, (_, i) => STARS.length - 1 - i),
];

/** The three pairs that PATHS leaves open in that loop. */
export const CLOSING: ReadonlyArray<readonly [number, number]> = [
  [COUNT.experience - 1, COUNT.experience],
  [COUNT.experience + COUNT.education - 1, STARS.length - 1],
  [COUNT.experience + COUNT.education, 0],
];

/** Where the reader stands for the first half of Chapter V, and how the chart is turned toward them. */
export const READER_POSE: CameraPose = { position: [2.4, 2.5, -10.9], target: [1.44, 2.76, -14.78], fov: 48 };
const eye = new Vector3(...READER_POSE.position);
export const CHART_AXES = new Matrix4().lookAt(eye, new Vector3(...READER_POSE.target), new Vector3(0, 1, 0));
const [right, up, back] = [new Vector3(), new Vector3(), new Vector3()];
CHART_AXES.extractBasis(right, up, back);

/** A place as seen from there: right, up and away. */
export const fromReader = (x: number, y: number, away: number): Vector3 =>
  eye.clone().addScaledVector(right, x).addScaledVector(up, y).addScaledVector(back, -away);
export const tuple = (v: Vector3): Vec3Tuple => [v.x, v.y, v.z];

/** 0 in a frame with a free side beside the copy, 1 in one that the copy fills. */
export const narrowness = ({ x, y }: Vector2): number => 1 - smoothstep(0.75, 1.35, x / Math.max(y, 1));

/** Where the star being read stands. */
export const CHART_ORIGIN = fromReader(0.90, 0.03, 2.35);

/** World place of a star while the newest entry is the one being read. */
export const starAt = (index: number, out = new Vector3()): Vector3 =>
  out.copy(STARS[index]!.place).transformDirection(CHART_AXES).multiplyScalar(STARS[index]!.place.length()).add(CHART_ORIGIN);

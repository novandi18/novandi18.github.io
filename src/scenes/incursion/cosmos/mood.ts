import { Color, type IUniform } from 'three';
import { lerp, smoothstep } from '../../../utils/math';

/**
 * Colour and exposure of the sky along the story.
 *
 * Several chapters look into the same half of the sky, so geometry alone cannot tell them apart.
 * Each key grades what is there: rose-gold for the relics, near-neutral and dim behind the
 * paintings, violet again at the gateway. To change a chapter's character, edit its key here.
 *
 * Tint is a linear multiplier: nebula and dust take it fully, stars by half (star colour is mostly
 * their own). Exposure scales nebula and dust linearly and stars by its square root, so a quiet
 * chapter keeps its stars.
 */
interface MoodKey {
  /** Story position: chapter index plus progress, as in engine/timeline/story.ts. */
  at: number;
  tint: readonly [number, number, number];
  exposure: number;
}

const MOOD_KEYS: readonly MoodKey[] = [
  // Chapter I is the reference grade, held until the camera has left the gate.
  { at: 1.05, tint: [1, 1, 1], exposure: 1 },
  { at: 1.5, tint: [0.86, 0.98, 1.1], exposure: 1.05 },
  // Redder and dimmer than its neighbours, or the violet cloud outshines the dark world.
  { at: 2.35, tint: [1.2, 0.72, 0.8], exposure: 0.78 },
  { at: 2.7, tint: [1.2, 0.8, 0.85], exposure: 0.85 },
  { at: 3.5, tint: [1.65, 1.02, 0.42], exposure: 0.75 },
  // Dimmer than before it: the chart is drawn in hairlines, and they need the dark.
  { at: 4.15, tint: [0.98, 0.92, 1.02], exposure: 0.55 },
  { at: 4.7, tint: [0.92, 0.96, 1.04], exposure: 0.62 },
  { at: 5.5, tint: [1, 1.04, 0.86], exposure: 0.42 },
  { at: 6.5, tint: [1.04, 0.94, 1], exposure: 0.85 },
];

export type CosmosMood = {
  uMoodTint: IUniform<Color>;
  uMoodExposure: IUniform<number>;
};

export const createMood = (): CosmosMood => ({
  uMoodTint: { value: new Color().setRGB(1, 1, 1) },
  uMoodExposure: { value: 1 },
});

/** Eases between keys, holding the first and last. A pure function of the story position. */
export function applyMood(mood: CosmosMood, story: number): void {
  let i = 0;
  while (i < MOOD_KEYS.length - 2 && story > MOOD_KEYS[i + 1]!.at) i++;
  const a = MOOD_KEYS[i]!;
  const b = MOOD_KEYS[i + 1]!;
  const t = smoothstep(a.at, b.at, story);
  mood.uMoodTint.value.setRGB(
    lerp(a.tint[0], b.tint[0], t),
    lerp(a.tint[1], b.tint[1], t),
    lerp(a.tint[2], b.tint[2], t),
  );
  mood.uMoodExposure.value = lerp(a.exposure, b.exposure, t);
}

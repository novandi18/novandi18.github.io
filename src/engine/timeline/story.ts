import { clamp } from '../../utils/math';
import { CHAPTER_IDS, type ChapterId } from '../contracts';

/**
 * The whole site is one continuous number: `story`. Chapter i occupies [i, i + 1], so
 * 0.7 is 70% through Chapter I and 3.0 is the cut between Disruptor and Artifacts.
 */
export const STORY_END = CHAPTER_IDS.length;

/** Section ranges are contiguous and ordered, so the story position is simply their sum. */
export const storyFromSections = (progress: readonly number[]): number =>
  progress.reduce((sum, value) => sum + clamp(Number.isFinite(value) ? value : 0), 0);

export function chapterAt(story: number): { chapterId: ChapterId; index: number; localProgress: number } {
  const s = clamp(Number.isFinite(story) ? story : 0, 0, STORY_END);
  const index = Math.min(Math.floor(s), STORY_END - 1);
  return { chapterId: CHAPTER_IDS[index]!, index, localProgress: clamp(s - index) };
}

/** Stable compositions used when motion is reduced: one held shot per chapter. */
export const restStory = (story: number): number => {
  const { index } = chapterAt(story);
  return index === 0 ? 0.12 : index + 0.5;
};

/** Fallen this far behind the page, the camera cuts (short fade) instead of racing to catch up. */
export const CUT_DISTANCE = 1.25;
/**
 * A single step this large is a jump, not scrolling, and always cuts. Links between neighbouring
 * chapters are 0.9 or more apart; one frame of the fastest wheel or fling stays well under 0.1.
 */
export const JUMP_STEP = 0.3;

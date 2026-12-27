import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { shotTime } from '../../scenes/incursion/pacing';
import type { ChapterId } from '../contracts';
import { measureStage, type StageBox } from './stageBox';
import { createSelection } from './selection';
import { chapterAt, storyFromSections } from './story';

/**
 * Observes native scrolling. It never moves the page: ScrollTrigger only measures the real DOM
 * sections, publishes `--p` for scroll-linked CSS, and feeds the story position to the camera.
 */
export interface ScrollTimeline {
  readonly story: number;
  /** Fractional index of the list entry in the middle of the screen. See SceneFrame.focus. */
  readonly focus: number;
  /** Index of the entry nearest to it, or of the one the visitor has chosen. */
  readonly entry: number;
  /** The pinned stage of pictures, if the page has laid one out. */
  readonly gallery: { readonly from: number; readonly to: number; readonly boxes: StageBox['boxes'] } | null;
  refresh(): void;
  /** Document offset that places the timeline at `localProgress` of a section. */
  offsetOf(chapter: ChapterId, localProgress: number): number;
  dispose(): void;
}

/** Scroll progress at which hero.css has faded the opening copy completely. */
const COPY_GONE = 0.41;
/**
 * A section ends when its foot reaches mid-viewport. This far before that, in viewport heights, the
 * hero's foot has just started to rise off the bottom edge and is about to meet the chapter rail.
 */
const LEAVING = 0.4;

/** Fractional index of `at` among ascending positions, held at both ends. */
export function focusAt(positions: readonly number[], at: number): number {
  const last = positions.length - 1;
  if (last <= 0 || at <= positions[0]!) return 0;
  for (let i = 0; i < last; i++) {
    const from = positions[i]!;
    const to = positions[i + 1]!;
    if (at < to) return i + (at - from) / Math.max(to - from, 1);
  }
  return last;
}

export function createScrollTimeline(
  sections: readonly HTMLElement[],
  onChapter: (chapter: ChapterId) => void,
): ScrollTimeline {
  gsap.registerPlugin(ScrollTrigger);
  // Mobile browser chrome resizes the viewport constantly; those are not layout changes.
  ScrollTrigger.config({ ignoreMobileResize: true });

  const progress = sections.map(() => 0);
  let story = 0;
  let active: ChapterId | null = null;
  /** The `[data-focus]` entries of each section, and the middle of each in document pixels. */
  let entries: Array<{ elements: HTMLElement[]; positions: number[] }> = [];
  let list: HTMLElement[] = [];
  let current: HTMLElement | undefined;
  let focus = 0;
  let entry = 0;
  let stage: StageBox | null = null;
  let gallery: ScrollTimeline['gallery'] = null;

  /** Settles on one entry of the active list and marks it for the styles. */
  const settle = (): void => {
    const chosen = selection.entry ? list.indexOf(selection.entry) : -1;
    entry = chosen >= 0 ? chosen : Math.round(focus);
    const reading = list[entry];
    if (reading === current) return;
    current?.removeAttribute('data-current');
    reading?.setAttribute('data-current', '');
    current = reading;
  };
  const selection = createSelection(settle);

  const publish = (index: number, value: number, remaining: number): void => {
    // Chapter I spends its scroll unevenly on purpose; everything downstream sees shot time.
    progress[index] = index === 0 ? shotTime(value) : value;
    sections[index]!.style.setProperty('--p', value.toFixed(4));
    sections[index]!.toggleAttribute('data-passed', value >= COPY_GONE);
    sections[index]!.toggleAttribute('data-leaving', remaining < window.innerHeight * LEAVING);
    story = storyFromSections(progress);
    if (stage) stage.element.toggleAttribute('data-hung', window.scrollY >= stage.from && window.scrollY <= stage.to);
    const own = entries[index];
    if (value > 0 && value < 1 && own?.elements.length) {
      list = own.elements;
      focus = focusAt(own.positions, window.scrollY + window.innerHeight / 2);
      settle();
    }
    const next = chapterAt(story).chapterId;
    if (next !== active) {
      active = next;
      onChapter(next);
    }
  };

  const measure = (): void => {
    entries = sections.map((section) => {
      const elements = [...section.querySelectorAll<HTMLElement>('[data-focus]')];
      const positions = elements.map((entry) => {
        // Entries that share one place on screen each bring a mark of their own to be measured by.
        const { top, height } = (entry.querySelector('[data-focus-mark]') ?? entry).getBoundingClientRect();
        return top + window.scrollY + height / 2;
      });
      return { elements, positions };
    });
    stage = measureStage(sections);
  };
  // Before the triggers publish their refreshed progress, which reads these positions.
  ScrollTrigger.addEventListener('refreshInit', measure);
  measure();

  const triggers = sections.map((section, index) =>
    ScrollTrigger.create({
      trigger: section,
      // The first chapter begins at the top of the page; the rest hand over at mid-viewport.
      start: index === 0 ? 'top top' : 'top center',
      end: index === sections.length - 1 ? 'bottom bottom' : 'bottom center',
      onUpdate: (self) => publish(index, self.progress, self.end - self.scroll()),
      onRefresh: (self) => publish(index, self.progress, self.end - self.scroll()),
    }),
  );

  /** Turns the stage's place in the document into story positions, once the triggers know theirs. */
  const hang = (): void => {
    const box = stage;
    const trigger = box && triggers[box.section];
    const storyAt = (offset: number): number =>
      box!.section + Math.min(Math.max((offset - trigger!.start) / Math.max(trigger!.end - trigger!.start, 1), 0), 1);
    gallery = trigger ? { from: storyAt(box.from), to: storyAt(box.to), boxes: box.boxes } : null;
  };
  ScrollTrigger.addEventListener('refresh', hang);
  hang();

  const observer = new ResizeObserver(() => ScrollTrigger.refresh());
  observer.observe(document.body);
  void document.fonts?.ready.then(() => ScrollTrigger.refresh());

  return {
    get story() {
      return story;
    },
    get focus() {
      return focus;
    },
    get entry() {
      return entry;
    },
    get gallery() {
      return gallery;
    },
    refresh: () => ScrollTrigger.refresh(),
    offsetOf(chapter, localProgress) {
      const trigger = triggers[sections.findIndex((section) => section.dataset.chapter === chapter)];
      return trigger ? trigger.start + (trigger.end - trigger.start) * localProgress : 0;
    },
    dispose() {
      observer.disconnect();
      selection.dispose();
      ScrollTrigger.removeEventListener('refreshInit', measure);
      ScrollTrigger.removeEventListener('refresh', hang);
      triggers.forEach((trigger) => trigger.kill());
      sections.forEach((section) => section.style.removeProperty('--p'));
    },
  };
}

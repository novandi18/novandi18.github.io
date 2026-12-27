import type { ChapterId } from '../engine/contracts';
import { Colophon } from './Colophon';
import { ChapterIndex, ChapterRail, Masthead } from './Navigation';
import { Architect } from './sections/Architect';
import { Artifacts } from './sections/Artifacts';
import { Chronicles } from './sections/Chronicles';
import { Disruptor } from './sections/Disruptor';
import { Gateway } from './sections/Gateway';
import { Genesis } from './sections/Genesis';
import { Incursion, type StageState } from './sections/Incursion';
import { useReveal } from './useReveal';

export interface SiteContentProps {
  activeChapter: ChapterId;
  reducedMotion: boolean;
  onReducedMotionChange(next: boolean): void;
  stage: StageState;
}

/**
 * The complete document: usable, truthful and navigable with no canvas and no script.
 * Render is pure (no window/document), emits no inline styles and no generated ids.
 */
export function SiteContent({ activeChapter, reducedMotion, onReducedMotionChange, stage }: SiteContentProps) {
  useReveal();
  return (
    <>
      <a className="skip-link" href="#content">
        Skip to content
      </a>
      <Masthead activeChapter={activeChapter} />
      <ChapterRail activeChapter={activeChapter} />
      <ChapterIndex activeChapter={activeChapter} />
      <main id="content" tabIndex={-1}>
        <Incursion stage={stage} reducedMotion={reducedMotion} onReducedMotionChange={onReducedMotionChange} />
        <Architect />
        <Disruptor />
        <Artifacts />
        <Chronicles />
        <Genesis />
        <Gateway reducedMotion={reducedMotion} onReducedMotionChange={onReducedMotionChange} />
      </main>
      <Colophon />
    </>
  );
}

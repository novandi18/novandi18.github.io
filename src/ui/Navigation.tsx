import type { FocusEvent, MouseEvent, ToggleEvent } from 'react';
import { CHAPTERS, chapterById } from '../content/chapters';
import { CV, IDENTITY } from '../content/identity';
import type { ChapterId } from '../engine/contracts';
import { Mark } from './glyphs';
import { SmartLink } from './SmartLink';

const INDEX_ID = 'chapter-index';

function closeIndex(event: MouseEvent<HTMLAnchorElement>): void {
  // The hash navigation itself stays native; only the popover is dismissed.
  event.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover();
}

/** Opens on the reader's own place in the list. Closing hands focus back to the Index button natively. */
function focusCurrent({ newState, currentTarget }: ToggleEvent<HTMLElement>): void {
  if (newState === 'open') currentTarget.querySelector<HTMLElement>('a[aria-current]')?.focus();
}

/**
 * A popover is not modal: Tab walks out of it into the page, which this one covers completely, so
 * it leaves with the focus. With no related target the focus went to another window, not behind it.
 */
function closeBehindFocus({ relatedTarget, currentTarget }: FocusEvent<HTMLElement>): void {
  if (relatedTarget && !currentTarget.contains(relatedTarget)) currentTarget.hidePopover();
}

export function Masthead({ activeChapter }: { activeChapter: ChapterId }) {
  const inHero = activeChapter === 'incursion';
  return (
    <header className="masthead" data-hero={inHero}>
      <a className="masthead__brand" href="#home">
        <Mark className="mark" />
        <span className="masthead__words">
          <span className="masthead__universe">
            <span className="masthead__title">{IDENTITY.universe.title}</span>{' '}
            <span className="masthead__subtitle">{IDENTITY.universe.subtitle}</span>
          </span>
          <span className="masthead__identity">{IDENTITY.name}</span>
        </span>
      </a>
      <div className="masthead__actions">
        <SmartLink className="masthead__cv" href={CV.href} newTab hint="PDF">
          {CV.label}
        </SmartLink>
        <button type="button" className="masthead__index" popoverTarget={INDEX_ID}>
          Index <span className="masthead__numeral">{chapterById(activeChapter).numeral}</span>
        </button>
      </div>
    </header>
  );
}

export function ChapterRail({ activeChapter }: { activeChapter: ChapterId }) {
  return (
    <nav className="rail" aria-label="Chapters">
      <ol>
        {CHAPTERS.map((chapter) => (
          <li key={chapter.id}>
            <a href={`#${chapter.anchor}`} aria-current={chapter.id === activeChapter ? 'location' : undefined}>
              <span className="rail__label">
                <span className="rail__title">{chapter.title}</span>{' '}
                <span className="rail__plain">{chapter.label}</span>
              </span>
              <span className="rail__tick" aria-hidden="true" />
              <span className="rail__numeral">{chapter.numeral}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Small-screen index. A native popover gives Escape, light dismiss and top layer without script. */
export function ChapterIndex({ activeChapter }: { activeChapter: ChapterId }) {
  return (
    // Focusable by click, so focus cannot start from plain ground in here and slip out unnoticed.
    <div
      id={INDEX_ID}
      popover="auto"
      tabIndex={-1}
      className="index"
      onToggle={focusCurrent}
      onBlur={closeBehindFocus}
    >
      <button type="button" className="index__close" popoverTarget={INDEX_ID} popoverTargetAction="hide">
        Close
      </button>
      <nav aria-label="Chapter index">
        <ol>
          {CHAPTERS.map((chapter) => (
            <li key={chapter.id}>
              <a
                href={`#${chapter.anchor}`}
                aria-current={chapter.id === activeChapter ? 'location' : undefined}
                onClick={closeIndex}
              >
                <span className="index__numeral">{chapter.numeral}</span>
                <span className="index__title">{chapter.title}</span>
                <span className="index__label">{chapter.label}</span>
              </a>
            </li>
          ))}
        </ol>
      </nav>
    </div>
  );
}

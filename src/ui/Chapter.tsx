import { Fragment, type ReactNode } from 'react';
import { chapterById, legacyAnchorsFor } from '../content/chapters';
import type { ChapterId } from '../engine/contracts';

interface ChapterProps {
  id: Exclude<ChapterId, 'incursion'>;
  lede?: ReactNode;
  children: ReactNode;
}

/** Shared semantics of chapters II to VII. Composition differs per chapter in CSS. */
export function Chapter({ id, lede, children }: ChapterProps) {
  const chapter = chapterById(id);
  const headingId = `${chapter.anchor}-title`;
  return (
    <section
      id={chapter.anchor}
      data-chapter={id}
      className={`chapter chapter--${id}`}
      aria-labelledby={headingId}
    >
      {legacyAnchorsFor(id).map((anchor) => (
        <span key={anchor} id={anchor} className="legacy-anchor" aria-hidden="true" />
      ))}
      <div className="chapter__grid">
        <div className="chapter__head rise">
          <p className="chapter__numeral">
            <span className="vh">Chapter </span>
            {chapter.numeral}
          </p>
          <h2 id={headingId} className="chapter__title">
            {chapter.title.split(' ').map((word, position) => (
              <Fragment key={word}>
                {position > 0 && ' '}
                <span>{word}</span>
              </Fragment>
            ))}
          </h2>
          <p className="chapter__label">{chapter.label}</p>
          {lede && <p className="chapter__lede">{lede}</p>}
        </div>
        {children}
      </div>
    </section>
  );
}

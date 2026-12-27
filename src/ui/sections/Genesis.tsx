import { memo, useCallback, useState, type FocusEvent, type MouseEvent } from 'react';
import { ARTWORKS, ART_CREDIT } from '../../content/artworks';
import { INSTAGRAM } from '../../content/identity';
import type { ArtWork } from '../../content/types';
import { Chapter } from '../Chapter';
import { Arrow } from '../glyphs';
import { Lightbox } from '../Lightbox';
import { SmartLink } from '../SmartLink';
import { useModalDialog } from '../useModalDialog';

function sizesFor(art: ArtWork): string {
  return art.thumb.wide ? '(min-width: 64rem) 52vw, 92vw' : '(min-width: 64rem) 30vw, 60vw';
}

/** This far from its middle, in screens, every picture still hangs, the first and the last included (stageBox.ts). */
const STAYS = 0.3;

/**
 * On the pinned stage every piece is always on screen as far as the browser knows, so moving focus to
 * one does not scroll. This brings the page to the place where that piece hangs.
 */
function bringForward({ currentTarget }: FocusEvent<HTMLAnchorElement>): void {
  if (!currentTarget.matches(':focus-visible')) return;
  // Without the stage the mark is not laid out, and the browser scrolls by itself.
  const mark = currentTarget.closest('[data-focus]')?.querySelector('[data-focus-mark]');
  if (!mark?.getClientRects().length) return;
  // Measured, not read from the scene's own attributes: those follow a frame later than a quick Tab.
  const off = mark.getBoundingClientRect().top - window.innerHeight / 2;
  if (Math.abs(off) > window.innerHeight * STAYS) mark.scrollIntoView({ block: 'center', behavior: 'instant' });
}

export const Genesis = memo(function Genesis() {
  const { dialogRef, open, close, restoreFocus } = useModalDialog();
  const [index, setIndex] = useState<number | null>(null);

  const openArtwork = (event: MouseEvent<HTMLAnchorElement>, next: number) => {
    // Modified clicks keep their native meaning: the link points at the original file.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    setIndex(next);
    open(event.currentTarget);
  };
  const onClosed = useCallback(() => {
    setIndex(null);
    restoreFocus();
  }, [restoreFocus]);

  return (
    <Chapter id="genesis" lede="Vector illustration: a hand-built craft that runs parallel to the code.">
      {/* Listed one after another, or, over the live scene, pinned and changed in place (gallery.css). */}
      <ul className="wall" data-gallery="">
        {ARTWORKS.map((art, position) => (
          <li key={art.id} className={`wall__piece wall__piece--${art.id}`} data-focus="" data-select="">
            <span className="wall__mark" data-focus-mark="" aria-hidden="true" />
            <a href={art.src} aria-haspopup="dialog" data-hang="" onFocus={bringForward} onClick={(event) => openArtwork(event, position)}>
              <img
                src={art.thumb.src}
                srcSet={
                  art.thumb.wide
                    ? `${art.thumb.src} ${art.thumb.width}w, ${art.thumb.wide.src} ${art.thumb.wide.width}w`
                    : undefined
                }
                sizes={art.thumb.wide ? sizesFor(art) : undefined}
                width={art.thumb.width}
                height={art.thumb.height}
                alt={art.alt}
                loading="lazy"
                decoding="async"
              />
              <span className="wall__caption">
                <span className="wall__title">{art.title}</span>
                <span className="wall__count" aria-hidden="true">
                  {position + 1} / {ARTWORKS.length}
                </span>
              </span>
            </a>
          </li>
        ))}
      </ul>
      <div className="wall__credit rise">
        <p>{ART_CREDIT}</p>
        <SmartLink className="text-link" href={INSTAGRAM.href}>
          {INSTAGRAM.detail} on Instagram <Arrow to="out" />
        </SmartLink>
      </div>
      <Lightbox
        dialogRef={dialogRef}
        index={index}
        onSelect={setIndex}
        onRequestClose={close}
        onClosed={onClosed}
      />
    </Chapter>
  );
});

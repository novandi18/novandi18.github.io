import type { KeyboardEvent, MouseEvent, RefObject } from 'react';
import { ARTWORKS, ART_CREDIT } from '../content/artworks';
import { Arrow, Cross } from './glyphs';

interface LightboxProps {
  dialogRef: RefObject<HTMLDialogElement | null>;
  /** Null while closed, so originals are only fetched on demand. */
  index: number | null;
  onSelect(index: number): void;
  onRequestClose(): void;
  onClosed(): void;
}

const LAST = ARTWORKS.length - 1;

export function Lightbox({ dialogRef, index, onSelect, onRequestClose, onClosed }: LightboxProps) {
  const art = index === null ? undefined : ARTWORKS[index];
  const step = (delta: number) => {
    if (index !== null) onSelect((index + delta + ARTWORKS.length) % ARTWORKS.length);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === 'ArrowRight') step(1);
    else if (event.key === 'ArrowLeft') step(-1);
    else if (event.key === 'Home') onSelect(0);
    else if (event.key === 'End') onSelect(LAST);
    else return;
    event.preventDefault();
  };
  const closeOnBackdrop = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) onRequestClose();
  };
  return (
    <dialog
      ref={dialogRef}
      className="viewer"
      aria-label="Artwork viewer"
      onClose={onClosed}
      onKeyDown={onKeyDown}
      onClick={closeOnBackdrop}
    >
      <div className="viewer__layout">
        <div className="viewer__controls">
          <button type="button" className="quiet-button viewer__close" onClick={onRequestClose}>
            Close <Cross />
          </button>
          <button type="button" className="quiet-button" onClick={() => step(-1)}>
            <Arrow to="left" /> Previous
          </button>
          <button type="button" className="quiet-button" onClick={() => step(1)}>
            Next <Arrow to="right" />
          </button>
        </div>
        {art && index !== null && (
          <>
            <div className="viewer__frame" key={art.id}>
              {/* The thumbnail holds the space until the untouched original has arrived. */}
              <img src={art.thumb.src} width={art.width} height={art.height} alt="" />
              <img src={art.src} width={art.width} height={art.height} alt={art.alt} />
            </div>
            <div className="viewer__plate" aria-live="polite">
              <p className="viewer__count">
                {index + 1} of {ARTWORKS.length}
              </p>
              <h3 className="viewer__title">{art.title}</h3>
              <p className="viewer__credit">Novandi Ramadhan. {art.signature}.</p>
              <p className="viewer__note">{ART_CREDIT}</p>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}

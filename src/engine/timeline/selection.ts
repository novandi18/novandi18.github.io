/**
 * Lets the visitor choose an entry marked `[data-select]` ahead of the scroll position: by pointing
 * at it, or by moving keyboard focus into it. Scrolling on hands the choice back.
 */
export interface Selection {
  readonly entry: HTMLElement | null;
  dispose(): void;
}

/** Scroll distance that ends a choice made by keyboard, in viewports: focusing may itself scroll. */
const KEYBOARD_REACH = 0.35;
const POINTER_REACH = 8;

export function createSelection(onChange: () => void): Selection {
  const listeners = new AbortController();
  const { signal } = listeners;
  let entry: HTMLElement | null = null;
  let since = 0;
  let reach = 0;

  const choose = (next: HTMLElement | null, distance: number): void => {
    since = window.scrollY;
    reach = distance;
    if (next === entry) return;
    entry = next;
    onChange();
  };
  const entryOf = (target: EventTarget | null): HTMLElement | null =>
    target instanceof Element ? target.closest<HTMLElement>('[data-select]') : null;

  // Movement, not `pointerover`: a page that scrolls under a resting pointer has not been pointed at.
  document.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') return;
    const over = entryOf(event.target);
    if (over || reach === POINTER_REACH) choose(over, POINTER_REACH);
  }, { passive: true, signal });
  document.addEventListener('focusin', ({ target }) => {
    if (target instanceof Element && target.matches(':focus-visible')) choose(entryOf(target), window.innerHeight * KEYBOARD_REACH);
  }, { signal });
  window.addEventListener('scroll', () => {
    if (entry && Math.abs(window.scrollY - since) > reach) choose(null, 0);
  }, { passive: true, signal });

  return {
    get entry() {
      return entry;
    },
    dispose: () => listeners.abort(),
  };
}

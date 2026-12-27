const INTENT = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/**
 * Switching stage or motion state changes the hero's height, which would move every section under
 * the reader. This keeps them on the content they were looking at, or, if they arrived on a link
 * such as `/#gateway` and have not moved since, on exactly that target.
 */
export function createPlaceKeeper(): { hold(change: () => void): void; dispose(): void } {
  let moved = false;
  const onIntent = (): void => {
    moved = true;
  };
  for (const type of INTENT) window.addEventListener(type, onIntent, { passive: true, capture: true });

  const linkTarget = (): Element | null => {
    if (moved || window.location.hash.length < 2) return null;
    try {
      return document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
    } catch {
      return null; // Malformed percent-encoding in a hand-typed hash.
    }
  };

  return {
    hold(change) {
      const target = linkTarget();
      const sections = [...document.querySelectorAll<HTMLElement>('section[data-chapter]')];
      const middle = window.innerHeight / 2;
      const index = sections.findIndex((section) => {
        const box = section.getBoundingClientRect();
        return box.top <= middle && box.bottom > middle;
      });
      const reading = sections[index];
      const before = reading?.getBoundingClientRect().top ?? 0;
      change();
      const restore = (): void => {
        if (target) target.scrollIntoView({ behavior: 'instant', block: 'start' });
        // The hero itself is what resized, so an offset inside it is meaningless: go to its start.
        else if (index === 0) window.scrollTo({ top: Math.min(window.scrollY, reading!.offsetHeight - window.innerHeight), behavior: 'instant' });
        else if (reading) window.scrollBy({ top: reading.getBoundingClientRect().top - before, behavior: 'instant' });
      };
      restore();
      // Once more after the browser's own scroll anchoring and hash scrolling have run, unless the
      // address has moved on to another section by then.
      if (target) requestAnimationFrame(() => requestAnimationFrame(() => linkTarget() === target && restore()));
    },
    dispose() {
      for (const type of INTENT) window.removeEventListener(type, onIntent, { capture: true });
    },
  };
}

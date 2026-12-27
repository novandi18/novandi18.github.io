/** Normalised pointer (x right, y up, -1..1). Held while the visitor is using real controls. */
export interface PointerInput {
  readonly x: number;
  readonly y: number;
  dispose(): void;
}

const INTERACTIVE = 'a, button, input, select, textarea, summary, dialog, [role="switch"]';

export function createPointerInput(): PointerInput {
  let x = 0;
  let y = 0;
  const move = (event: PointerEvent): void => {
    // Touch drags are scrolling, not pointing.
    if (event.pointerType === 'touch') return;
    if (event.target instanceof Element && event.target.closest(INTERACTIVE)) return;
    x = (event.clientX / window.innerWidth) * 2 - 1;
    y = 1 - (event.clientY / window.innerHeight) * 2;
  };
  const leave = (): void => {
    x = 0;
    y = 0;
  };
  window.addEventListener('pointermove', move, { passive: true });
  document.documentElement.addEventListener('pointerleave', leave);
  return {
    get x() {
      return x;
    },
    get y() {
      return y;
    },
    dispose() {
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', leave);
    },
  };
}

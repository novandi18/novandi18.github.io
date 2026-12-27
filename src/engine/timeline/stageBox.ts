import type { Gallery } from '../contracts';

/** Rectangle on screen, in CSS pixels from the top left of the viewport. */
interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** The part of the page that is pinned while its pictures change in place. */
export interface StageBox {
  readonly element: HTMLElement;
  /** Index of the section it belongs to. */
  readonly section: number;
  /** Scroll offsets between which its pictures are to be seen, standing still. */
  readonly from: number;
  readonly to: number;
  readonly boxes: readonly Box[];
}

/** The last picture has to be gone before the page takes the stage away: this much earlier, in viewports. */
const EARLY = 0.12;
/** And the first one waits this long after the stage has stopped, for the scene to clear. */
const LATE = 0.12;

/**
 * Reads the pinned stage from the layout: `[data-gallery]` with one sticky `[data-hang]` for each
 * picture. Null when the styles list the pictures one after another instead.
 */
export function measureStage(sections: readonly HTMLElement[]): StageBox | null {
  for (const [section, root] of sections.entries()) {
    const element = root.querySelector<HTMLElement>('[data-gallery]');
    const pins = [...(element?.querySelectorAll<HTMLElement>('[data-hang]') ?? [])];
    const first = pins[0];
    if (!element || !first || getComputedStyle(first).position !== 'sticky') continue;
    const { top, bottom } = element.getBoundingClientRect();
    const pinned = first.getBoundingClientRect();
    const start = top + window.scrollY;
    return {
      element,
      section,
      from: start + window.innerHeight * LATE,
      to: bottom + window.scrollY - pinned.height - window.innerHeight * EARLY,
      boxes: pins.map((pin) => {
        const frame = pin.getBoundingClientRect();
        const picture = (pin.querySelector('img') ?? pin).getBoundingClientRect();
        return { left: picture.left, top: picture.top - frame.top, width: picture.width, height: picture.height };
      }),
    };
  }
  return null;
}

/** The same, in the coordinates of the frame the camera fills. */
export function hangIn(measured: { from: number; to: number; boxes: StageBox['boxes'] }, width: number, height: number): Gallery {
  return {
    from: measured.from,
    to: measured.to,
    places: measured.boxes.map((box) => ({
      x: ((box.left + box.width / 2) / width) * 2 - 1,
      y: 1 - ((box.top + box.height / 2) / height) * 2,
      halfWidth: box.width / width,
      halfHeight: box.height / height,
    })),
  };
}

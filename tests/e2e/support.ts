import type { Page } from '@playwright/test';

export const CV = '/assets/images/cv/cv.pdf';

/** Collects anything a visitor's console or network panel would show as broken. */
export function watch(page: Page): { errors: string[]; external: string[] } {
  const errors: string[] = [];
  const external: string[] = [];
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => response.status() >= 400 && errors.push(`${response.status()} ${response.url()}`));
  page.on('request', (request) => {
    const { protocol, hostname } = new URL(request.url());
    if (protocol.startsWith('http') && hostname !== 'localhost') external.push(request.url());
  });
  return { errors, external };
}

export const stage = (page: Page, phase: string) => page.locator(`html[data-stage="${phase}"]`);

export const disableWebGL = (page: Page) =>
  page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return /webgl/.test(type) ? null : (original as (...args: unknown[]) => unknown).call(this, type, ...rest);
    } as typeof original;
  });

/** Largest channel step (0..255) and share of channels that differ between two screenshots. */
export function difference(page: Page, a: Buffer, b: Buffer): Promise<{ largest: number; share: number }> {
  return page.evaluate(
    async (sources) => {
      const [x, y] = await Promise.all(
        sources.map(async (source) => {
          const image = new Image();
          image.src = `data:image/png;base64,${source}`;
          await image.decode();
          const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
          context.drawImage(image, 0, 0);
          return context.getImageData(0, 0, image.width, image.height).data;
        }),
      );
      let changed = 0;
      let largest = 0;
      for (let i = 0; i < x!.length; i++) {
        const step = Math.abs(x![i]! - y![i]!);
        if (step > 0) changed++;
        if (step > largest) largest = step;
      }
      return { largest, share: changed / x!.length };
    },
    [a.toString('base64'), b.toString('base64')],
  );
}

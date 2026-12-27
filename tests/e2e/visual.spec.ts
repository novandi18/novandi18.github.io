import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import type { QaApi } from '../../src/engine/qa';
import { shotTime } from '../../src/scenes/incursion/pacing';
import { difference } from './support';

/**
 * Deterministic reference stills of the running site (DOM + canvas together) on the real GPU.
 * Output goes to artifacts/qa/<INCURSION_QA_LABEL>, never into dist.
 */
const OUT = `artifacts/qa/${process.env.INCURSION_QA_LABEL ?? 'local'}`;
/** Scroll progress through each chapter. QUALITY.md requires .15, .5 and .85; the others cover the beats between. */
const CHAPTERS = ['incursion', 'architect', 'disruptor', 'artifacts', 'chronicles', 'genesis', 'gateway'] as const;
const STILLS: Record<(typeof CHAPTERS)[number], Array<[string, number]>> = {
  incursion: [
    ['establish', 0.15],
    ['approach', 0.32],
    ['gate', 0.5],
    ['ignition', 0.64],
    ['breach', 0.78],
    ['passage', 0.85],
    ['exit', 0.95],
  ],
  architect: [
    ['arrival', 0.15],
    ['dial', 0.5],
    ['breaking', 0.85],
    ['wreckage', 0.97],
  ],
  disruptor: [
    ['arrival', 0.15],
    ['orbit', 0.5],
    ['fissure', 0.85],
    ['descent', 0.98],
  ],
  artifacts: [
    ['crest', 0.15],
    ['first', 0.37],
    ['middle', 0.5],
    ['fourth', 0.65],
    ['last', 0.85],
    ['release', 0.96],
  ],
  chronicles: [
    ['first', 0.15],
    ['third', 0.35],
    ['fourth', 0.5],
    ['record', 0.8],
    ['whole', 0.85],
    ['folding', 0.885],
    ['doorway', 0.95],
  ],
  genesis: [
    ['entering', 0.05],
    ['mist', 0.105],
    ['clearing', 0.155],
    ['first', 0.28],
    ['second', 0.46],
    ['third', 0.68],
    ['leaving', 0.79],
    ['ring', 0.94],
  ],
  gateway: [
    ['rising', 0.06],
    ['opening', 0.15],
    ['iris', 0.28],
    ['portal', 0.5],
    ['close', 1],
  ],
};
const VIEWPORTS = [
  { width: 1920, height: 1080 },
  { width: 2560, height: 1440 },
];

mkdirSync(OUT, { recursive: true });

for (const viewport of VIEWPORTS) {
  test(`stills ${viewport.width}x${viewport.height}`, async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
    page.on('pageerror', (error) => errors.push(error.message));
    await page.setViewportSize(viewport);
    await page.goto('/?visualTest=1&t=12');
    await page.waitForFunction(() => (window as { __INCURSION__?: QaApi }).__INCURSION__?.ready, null, {
      timeout: 45_000,
    });
    await page.evaluate(() => document.fonts.ready);

    const renderer = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2')!;
      const info = gl.getExtension('WEBGL_debug_renderer_info')!;
      return String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
    });
    test.info().annotations.push({ type: 'gpu', description: renderer });
    expect(renderer, 'visual evidence must come from a hardware GPU').not.toMatch(/swiftshader|llvmpipe|basic render/i);

    const stills = CHAPTERS.flatMap((chapter, index) => STILLS[chapter].map(([name, progress]) => ({ chapter, index, name, progress })));
    for (const { chapter, index, name, progress } of stills) {
      await page.evaluate(([id, value]) => window.__INCURSION__!.seek(id, value), [chapter, progress] as const);
      await expect
        .poll(() => page.evaluate(() => window.__INCURSION__!.stats().story))
        .toBeCloseTo(index === 0 ? shotTime(progress) : index + progress, 2);
      // Let the reveal transition and scroll-linked copy settle before capturing.
      await page.waitForTimeout(name === 'establish' || chapter === 'genesis' ? 1200 : index === 0 ? 150 : 700);
      const path = `${OUT}/${chapter}-${name}-${viewport.height}p.png`;
      const first = await page.screenshot({ path });
      if (name === 'establish') {
        const second = await page.screenshot();
        const change = await difference(page, first, second);
        // The GPU may round a few dozen pixels differently between draws. Anything that moves
        // changes thousands of pixels by far more than one step.
        expect(change.largest, 'frozen time must reproduce the same frame').toBeLessThanOrEqual(2);
        expect(change.share, 'frozen time must reproduce the same frame').toBeLessThan(0.001);
      }
    }
    expect(errors).toEqual([]);
  });
}

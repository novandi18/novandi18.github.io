import { expect, test } from '@playwright/test';
import type {} from '../../src/engine/qa';
import { difference, stage, watch } from './support';

test('renders one canvas with no errors and no third-party requests', async ({ page }) => {
  const seen = watch(page);
  await page.goto('/');
  await expect(stage(page, 'ready')).toBeAttached({ timeout: 45_000 });
  await expect(page.locator('canvas')).toHaveCount(1);
  await page.mouse.move(400, 300);
  await page.waitForTimeout(800);
  expect(seen.errors).toEqual([]);
  expect(seen.external).toEqual([]);
});

test('recovers from a lost graphics context', async ({ page }) => {
  await page.goto('/?visualTest=1&t=12');
  await expect(stage(page, 'ready')).toBeAttached({ timeout: 45_000 });
  await page.waitForTimeout(2500);
  const before = await page.screenshot();
  await page.evaluate(() => {
    const gl = document.querySelector('canvas')!.getContext('webgl2')!;
    const ext = gl.getExtension('WEBGL_lose_context')!;
    ext.loseContext();
    setTimeout(() => ext.restoreContext(), 600);
  });
  await expect(stage(page, 'failed')).toBeAttached();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(stage(page, 'ready')).toBeAttached({ timeout: 45_000 });
  await expect(page.locator('canvas')).toHaveCount(1);
  // The same frozen frame, drawn again from nothing.
  await page.waitForTimeout(2500);
  expect((await difference(page, before, await page.screenshot())).largest).toBeLessThanOrEqual(12);
});

test('recovers when the context is lost at the very first shader', async ({ page }) => {
  await page.addInitScript(() => {
    const compile = WebGL2RenderingContext.prototype.compileShader;
    let calls = 0;
    WebGL2RenderingContext.prototype.compileShader = function (shader) {
      compile.call(this, shader);
      if (++calls !== 1) return;
      const ext = this.getExtension('WEBGL_lose_context')!;
      ext.loseContext();
      setTimeout(() => ext.restoreContext(), 400);
    };
  });
  await page.goto('/');
  await expect(stage(page, 'failed')).toBeAttached({ timeout: 30_000 });
  await expect(stage(page, 'ready')).toBeAttached({ timeout: 45_000 });
  await expect(page.locator('canvas')).toHaveCount(1);
});

test('a rejected shader leaves the still, and takes the renderer down', async ({ page }) => {
  await page.addInitScript(() => {
    // The driver turns down the program that draws the broken planet's crust.
    const { shaderSource, attachShader, getProgramParameter } = WebGL2RenderingContext.prototype;
    const shaders = new WeakSet<WebGLShader>();
    const programs = new WeakSet<WebGLProgram>();
    Object.assign(WebGL2RenderingContext.prototype, {
      shaderSource(this: WebGL2RenderingContext, shader: WebGLShader, source: string) {
        if (source.includes('nebulaMirror')) shaders.add(shader);
        shaderSource.call(this, shader, source);
      },
      attachShader(this: WebGL2RenderingContext, program: WebGLProgram, shader: WebGLShader) {
        if (shaders.has(shader)) programs.add(program);
        attachShader.call(this, program, shader);
      },
      getProgramParameter(this: WebGL2RenderingContext, program: WebGLProgram, name: number) {
        if (name === this.LINK_STATUS && programs.has(program)) return false;
        return getProgramParameter.call(this, program, name) as unknown;
      },
    });
  });
  await page.goto('/');
  await expect(stage(page, 'failed')).toBeAttached({ timeout: 45_000 });
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('a graphics context lost while loading is never reported as ready', async ({ page }) => {
  await page.addInitScript(() => {
    // Take the context away as soon as the stage starts compiling into its own canvas.
    const compile = WebGL2RenderingContext.prototype.compileShader;
    let calls = 0;
    WebGL2RenderingContext.prototype.compileShader = function (shader) {
      compile.call(this, shader);
      if (++calls === 30) this.getExtension('WEBGL_lose_context')?.loseContext();
    };
  });
  const phases: string[] = [];
  await page.exposeFunction('recordPhase', (phase: string) => phases.push(phase));
  await page.addInitScript(() => {
    new MutationObserver(() => {
      const { stage } = document.documentElement.dataset;
      if (stage) void (window as unknown as { recordPhase(phase: string): void }).recordPhase(stage);
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-stage'] });
  });
  await page.goto('/');
  await expect(stage(page, 'failed')).toBeAttached({ timeout: 30_000 });
  // Long enough for the abandoned preparation to finish in the background.
  await page.waitForTimeout(4000);
  await expect(stage(page, 'failed')).toBeAttached();
  expect(phases).not.toContain('ready');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('"Enter the Incursion" cuts to Chapter II instead of racing through the hero', async ({ page }) => {
  // The window size at which the reviewers caught the camera flying the whole chapter in 0.3 s.
  await page.setViewportSize({ width: 1920, height: 945 });
  await page.goto('/?probe=1');
  await expect(stage(page, 'ready')).toBeAttached({ timeout: 45_000 });
  await page.waitForTimeout(1200);
  const seen = await page.evaluate(async () => {
    const story: number[] = [];
    let running = true;
    const read = () => {
      story.push(window.__INCURSION__!.stats().story!);
      if (running) requestAnimationFrame(read);
    };
    read();
    document.querySelector<HTMLAnchorElement>('.hero a[href="#architect"]')!.click();
    await new Promise((resolve) => setTimeout(resolve, 1500));
    running = false;
    return story;
  });
  expect(seen.length).toBeGreaterThan(20);
  expect(seen.filter((story) => story > 0.05 && story < 1)).toEqual([]);
  expect(seen.at(-1)).toBeGreaterThan(1);
});

test('Home cuts back from Chapter II instead of flying through the hero', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 945 });
  await page.goto('/?probe=1');
  await expect(stage(page, 'ready')).toBeAttached({ timeout: 45_000 });
  for (const progress of [0.02, 0.24]) {
    await page.evaluate((value) => window.__INCURSION__!.seek('architect', value), progress);
    await expect.poll(() => page.evaluate(() => window.__INCURSION__!.stats().story!)).toBeGreaterThan(1);
    await page.waitForTimeout(800);
    await page.evaluate(() => {
      const story: number[] = [];
      (window as unknown as { story: number[] }).story = story;
      const read = () => {
        story.push(window.__INCURSION__!.stats().story!);
        requestAnimationFrame(read);
      };
      read();
    });
    await page.keyboard.press('Home');
    await page.waitForTimeout(1200);
    const seen = await page.evaluate(() => (window as unknown as { story: number[] }).story);
    expect(seen.at(-1)).toBeLessThan(0.01);
    expect(seen.filter((story) => story > 0.05 && story < 1)).toEqual([]);
  }
});

test('reduced motion holds a still frame and keeps all content', async ({ browser }) => {
  const context = await browser.newContext({
    reducedMotion: 'reduce',
    baseURL: 'http://localhost:4173',
    viewport: { width: 1280, height: 720 },
  });
  const page = await context.newPage();
  await page.goto('/');
  await expect(stage(page, 'ready')).toBeAttached({ timeout: 45_000 });
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced');
  const height = await page.evaluate(() => document.querySelector('#home')!.getBoundingClientRect().height);
  expect(height).toBeLessThan(720 * 1.6);
  await expect(page.locator('main h2')).toHaveCount(6);
  // Nothing may stay invisible because its entrance never played.
  const hidden = await page.evaluate(() =>
    [...document.querySelectorAll('main :is(h1, h2, h3, p, li, a)')]
      .filter((node) => !node.closest('dialog:not([open])') && !node.checkVisibility({ opacityProperty: true, visibilityProperty: true }))
      .map((node) => `${node.tagName} ${node.className} ${node.textContent?.slice(0, 30)}`),
  );
  expect(hidden).toEqual([]);
  await page.waitForTimeout(1500);
  const first = await page.screenshot();
  await page.waitForTimeout(1200);
  // Film grain may shimmer by a few steps; nothing in the scene may move.
  const change = await difference(page, first, await page.screenshot());
  expect(change.largest).toBeLessThanOrEqual(12);
  await context.close();
});

test('switching motion mid-page keeps the reader in place', async ({ page }) => {
  await page.goto('/#gateway');
  await expect(stage(page, 'ready')).toBeAttached({ timeout: 45_000 });
  const control = page.locator('#gateway').getByRole('switch');
  await control.scrollIntoViewIfNeeded();
  const top = () => control.evaluate((node) => node.getBoundingClientRect().top);
  const before = await top();
  await control.click();
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced');
  await page.waitForTimeout(200);
  expect(Math.abs((await top()) - before)).toBeLessThan(4);
  // The choice is remembered on this device.
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced');
});

test('a project is chosen by pointer or by keyboard, and scrolling takes over again', async ({ page }) => {
  await page.goto('/?probe=1');
  await expect(stage(page, 'ready')).toBeAttached({ timeout: 45_000 });
  await page.evaluate(() => window.__INCURSION__!.seek('artifacts', 0.55));
  const current = page.locator('.work[data-current]');
  await expect(current).toHaveCount(1);
  const reading = await current.getAttribute('data-project');

  const titles = page.locator('.work__title button');
  const other = page.locator(`.work:not([data-project="${reading}"]) .work__title button`).first();
  const chosen = await other.evaluate((button) => button.closest<HTMLElement>('.work')!.dataset.project!);
  const box = (await other.boundingBox())!;
  await page.mouse.move(box.x + 12, box.y + box.height / 2, { steps: 3 });
  await expect(current).toHaveAttribute('data-project', chosen);
  await page.mouse.move(40, 450, { steps: 3 });
  await expect(current).toHaveAttribute('data-project', reading!);

  await titles.nth(2).focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(titles.nth(3)).toBeFocused();
  await expect(current).toHaveAttribute('data-project', 'apex');
  await page.evaluate(() => window.__INCURSION__!.seek('artifacts', 0.3));
  await expect(current).toHaveAttribute('data-project', 'snap-share');
});

test('the gallery hangs one picture at a time, by scrolling and by keyboard', async ({ page }) => {
  await page.goto('/#genesis');
  await expect(stage(page, 'ready')).toBeAttached({ timeout: 45_000 });
  const pictures = page.locator('#genesis [data-hang]');
  const count = await pictures.count();
  expect(count).toBeGreaterThan(1);
  /** The picture under the middle of its own box, once it has come to rest there in full light. */
  const settled = async (index: number): Promise<void> => {
    const link = pictures.nth(index);
    // First that it can be clicked: only then is what follows about this visit and not the last one.
    await expect
      .poll(() =>
        link.locator('img').evaluate((image) => {
          const { left, top, width, height } = image.getBoundingClientRect();
          return document.elementFromPoint(left + width / 2, top + height / 2) === image;
        }), { message: `picture ${index} can be clicked` })
      .toBe(true);
    await expect(link).toHaveCSS('opacity', '1', { timeout: 5000 });
    await expect(link.locator('img')).toBeInViewport({ ratio: 0.99 });
    // Its neighbours keep out of the way.
    for (let other = 0; other < count; other++) if (other !== index) await expect(pictures.nth(other)).not.toHaveCSS('opacity', '1');
  };
  // A link into the chapter arrives at a picture that hangs and is lit, beside the chapter's title.
  await settled(0);
  await expect(page.locator('#genesis h2')).toBeInViewport({ ratio: 1 });
  for (let index = 0; index < count; index++) {
    await page.locator('#genesis [data-focus-mark]').nth(index).evaluate((mark) => {
      window.scrollTo({ top: mark.getBoundingClientRect().top + window.scrollY - window.innerHeight / 2, behavior: 'instant' });
    });
    await settled(index);
  }
  // Back to the first by keyboard alone, without scrolling to it.
  await page.keyboard.press('Tab');
  for (let index = 0; index < count; index++) await pictures.nth(index).focus();
  await pictures.first().focus();
  await settled(0);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog').getByRole('img').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(pictures.first()).toBeFocused();
  // Coming from outside, from either side, each picture steps forward as the focus reaches it.
  await page.locator('#chronicles a:visible, #chronicles button:visible').last().focus();
  for (let index = 0; index < count; index++) {
    await page.keyboard.press('Tab');
    await expect(pictures.nth(index)).toBeFocused();
    await settled(index);
  }
  await page.locator('#gateway a').first().focus();
  await page.keyboard.press('Shift+Tab');
  for (let index = count - 1; index >= 0; index--) {
    await page.keyboard.press('Shift+Tab');
    await expect(pictures.nth(index)).toBeFocused();
    await settled(index);
  }
});

test('every link between chapters, old ones included, cuts to its place and stays there', async ({ page }) => {
  test.setTimeout(120_000);
  const chapters = ['home', 'architect', 'disruptor', 'artifacts', 'chronicles', 'genesis', 'gateway'];
  const older: Record<string, number> = { about: 1, projects: 3, experience: 4, portofolio: 5, connect: 6 };
  const ends = (place: number) => [place, place + 1] as const;
  await page.setViewportSize({ width: 1920, height: 945 });

  // Arriving from outside: the pinned gallery makes the page longer once the scene is up.
  for (const [hash, place] of [['portofolio', 5], ['gateway', 6]] as const) {
    await page.goto('about:blank');
    await page.goto(`/?probe=1#${hash}`);
    await expect(stage(page, 'ready')).toBeAttached({ timeout: 45_000 });
    await page.waitForTimeout(800);
    const story = await page.evaluate(() => window.__INCURSION__!.stats().story!);
    expect(story, `arriving at #${hash}`).toBeGreaterThanOrEqual(ends(place)[0] - 0.01);
    expect(story, `arriving at #${hash}`).toBeLessThan(ends(place)[1]);
  }

  // From each chapter to one far away and one next to it, then the anchors of the previous site.
  const tour: [string, number][] = [5, 0, 6, 3, 1, 5, 4, 2, 6, 0].map((place) => [chapters[place]!, place]);
  for (const [hash, place] of [...tour, ...Object.entries(older)]) {
    const seen = await page.evaluate(async (target) => {
      const story = [window.__INCURSION__!.stats().story!];
      let running = true;
      const read = () => {
        story.push(window.__INCURSION__!.stats().story!);
        if (running) requestAnimationFrame(read);
      };
      requestAnimationFrame(read);
      location.hash = target;
      await new Promise((resolve) => setTimeout(resolve, 1100));
      running = false;
      return story;
    }, hash);
    const from = seen[0]!;
    const to = seen.at(-1)!;
    expect(to, `#${hash}`).toBeGreaterThanOrEqual(ends(place)[0] - 0.01);
    expect(to, `#${hash}`).toBeLessThan(ends(place)[1]);
    // Neither here nor there: the flight through the chapters in between, which a link must not show.
    const between = seen.filter((story) => Math.abs(story - from) > 0.1 && Math.abs(story - to) > 0.1);
    expect(between, `on the way to #${hash}`).toEqual([]);
  }
});

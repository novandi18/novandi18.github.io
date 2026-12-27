import { expect, test } from '@playwright/test';
import { CV, disableWebGL, stage, watch } from './support';

const CHAPTERS = ['home', 'architect', 'disruptor', 'artifacts', 'chronicles', 'genesis', 'gateway'];
const LEGACY: Record<string, string> = {
  connect: 'gateway',
  portofolio: 'genesis',
  projects: 'artifacts',
  experience: 'chronicles',
  about: 'architect',
};

test('identity, CV and contact are in the initial HTML', async ({ request }) => {
  const html = await (await request.get('/')).text();
  expect(html).toContain('Novandi');
  expect(html).toContain(CV);
  expect(html).toContain('mailto:novandiramadhan80@gmail.com');
  expect(html).toContain('Content-Security-Policy');
  expect(html).not.toMatch(/googletagmanager|clarity\.ms|unpkg|jsdelivr/);
  const cv = await request.get(CV);
  expect(cv.status()).toBe(200);
  expect(cv.headers()['content-type']).toContain('pdf');
});

test('every chapter and legacy hash resolves on load', async ({ page }) => {
  await disableWebGL(page);
  await page.goto('/');
  for (const id of CHAPTERS) await expect(page.locator(`section#${id}`)).toHaveCount(1);
  const links = [...CHAPTERS.map((id) => [id, id] as const), ...Object.entries(LEGACY)];
  for (const [hash, chapter] of links) {
    await page.goto('about:blank');
    await page.goto(`/#${hash}`);
    await expect
      .poll(() =>
        page.evaluate((id) => {
          const box = document.querySelector(`section#${id}`)!.getBoundingClientRect();
          return box.top <= innerHeight / 2 && box.bottom > 0;
        }, chapter),
      )
      .toBe(true);
  }
});

test('hash navigation updates the active chapter', async ({ page }) => {
  await disableWebGL(page);
  await page.goto('/');
  for (const id of ['artifacts', 'gateway', 'architect']) {
    await page.evaluate((hash) => (location.hash = hash), id);
    await expect(page.locator(`a[href="#${id}"][aria-current]`).first()).toBeAttached();
  }
});

test('Home and End land at once instead of gliding through every chapter', async ({ page }) => {
  await disableWebGL(page);
  await page.goto('/#architect');
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
  await page.evaluate(() => {
    const tops: number[] = [];
    (window as unknown as { tops: number[] }).tops = tops;
    // From the key press on: while loading, the scroll engine measures the page by scrolling it itself.
    addEventListener('keydown', () => addEventListener('scroll', () => tops.push(Math.round(scrollY))), { once: true, capture: true });
  });
  await page.keyboard.press('Home');
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await page.keyboard.press('End');
  const foot = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(foot - 2);
  const tops = await page.evaluate(() => (window as unknown as { tops: number[] }).tops);
  expect(tops.filter((top) => top > 1 && top < foot - 1)).toEqual([]);

  // Inside a dialog they stay with the dialog.
  await page.goto('/#artifacts');
  await page.locator('#artifacts button').first().click();
  await expect(page.locator('dialog[open]')).toBeVisible();
  const before = await page.evaluate(() => scrollY);
  await page.keyboard.press('Home');
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => scrollY)).toBe(before);
});

test('the chapter rail never takes the clicks of the opening motion switch', async ({ page }) => {
  await disableWebGL(page);
  for (const [width, height] of [[1920, 1080], [1280, 720], [1024, 768]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await expect(page.locator('#home').getByRole('switch')).toBeInViewport({ ratio: 1 });
    const stolen = await page.evaluate(async () => {
      const control = document.querySelector<HTMLElement>('.hero__motion')!;
      const rail = document.querySelector('.rail')!;
      const hero = document.querySelector<HTMLElement>('#home')!;
      const found: number[] = [];
      for (let past = 0; past < innerHeight; past += 20) {
        scrollTo({ top: hero.offsetHeight - innerHeight + past, behavior: 'instant' });
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        await Promise.all(control.getAnimations().map((animation) => animation.finished.catch(() => null)));
        if (getComputedStyle(control).visibility === 'hidden') continue;
        const box = control.getBoundingClientRect();
        for (let x = box.left + 2; x < box.right; x += 6) {
          for (let y = box.top + 2; y < box.bottom; y += 6) {
            if (rail.contains(document.elementFromPoint(x, y))) found.push(past);
          }
        }
      }
      return [...new Set(found)];
    });
    expect(stolen, `${width}x${height}: pixels past the hero where the rail covers the switch`).toEqual([]);
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await expect(page.locator('#home').getByRole('switch')).toBeVisible();
  }
});

test('the shade behind the chapter rail never lies over the copy', async ({ page }) => {
  await disableWebGL(page);
  await page.goto('/#disruptor');
  for (const width of [1024, 1280, 1440, 1599, 1600, 1920, 2560]) {
    await page.setViewportSize({ width, height: 900 });
    const overlap = await page.evaluate(() => {
      const rail = document.querySelector('.rail')!;
      const shade = rail.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(rail, '::before').left);
      const copy = Math.max(...[...document.querySelectorAll('.chapter__grid')].map((grid) => grid.getBoundingClientRect().right));
      return copy - shade;
    });
    // The outermost pixels of the shade are transparent.
    expect(overlap, `at ${width}px`).toBeLessThanOrEqual(6);
  }
});

test('focus never slips behind the open chapter index', async ({ page }) => {
  await disableWebGL(page);
  for (const [width, height] of [[390, 844], [740, 360]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('/#gateway');
    const opener = page.locator('.masthead__index');
    const index = page.locator('.index');
    const uncovered = () =>
      page.evaluate(() => {
        const node = document.activeElement!;
        const box = node.getClientRects()[0]!;
        const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        return node !== document.body && node.contains(top);
      });

    const open = async () => {
      await opener.focus();
      await page.keyboard.press('Enter');
      await expect(index.locator('a:focus')).toHaveCount(1);
    };

    // Opens on the reader's own chapter, once the page knows which one that is.
    await expect(index.locator('a[href="#gateway"][aria-current]')).toBeAttached();
    await open();
    await expect(index.locator('a[href="#gateway"]')).toBeFocused();

    // Off the end of the list, and well into the page behind it.
    await index.locator('a').first().focus();
    for (let step = 0; step < CHAPTERS.length + 3; step++) {
      await page.keyboard.press('Tab');
      await expect.poll(uncovered, `Tab ${step + 1} at ${width}px`).toBe(true);
    }
    await expect(index).toBeHidden();

    // And off the front.
    await open();
    await index.locator('.index__close').focus();
    await page.keyboard.press('Shift+Tab');
    await expect(index).toBeHidden();
    await expect.poll(uncovered).toBe(true);

    // Escape and Close both hand focus back.
    await open();
    await page.keyboard.press('Escape');
    await expect(index).toBeHidden();
    await expect(opener).toBeFocused();
    await open();
    await index.locator('.index__close').focus();
    await page.keyboard.press('Enter');
    await expect(index).toBeHidden();
    await expect(opener).toBeFocused();

    // Jumps still land, by keyboard and by pointer.
    await open();
    await index.locator('a[href="#disruptor"]').focus();
    await page.keyboard.press('Enter');
    await expect(index).toBeHidden();
    await expect(page).toHaveURL(/#disruptor$/);
    await opener.click();
    await index.locator('a[href="#genesis"]').click();
    await expect(index).toBeHidden();
    await expect(page).toHaveURL(/#genesis$/);
  }
});

test('motion can be reduced from the opening screen, without a pointer', async ({ page }) => {
  await disableWebGL(page);
  await page.goto('/');
  const opening = page.locator('#home').getByRole('switch', { name: 'Reduce motion' });
  const closing = page.locator('#gateway').getByRole('switch', { name: 'Reduce motion' });
  await expect(opening).toBeInViewport({ ratio: 1 });
  await expect(opening).toHaveAttribute('aria-checked', 'false');
  await page.locator('.hero__links a').last().focus();
  await page.keyboard.press('Tab');
  await expect(opening).toBeFocused();
  await page.keyboard.press('Space');
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced');
  // One setting in two places, so they always agree.
  for (const control of [opening, closing]) await expect(control).toHaveAttribute('aria-checked', 'true');
  await expect(opening).toBeFocused();
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`a forced ${colorScheme} palette gets a plain page`, async ({ page }) => {
    await disableWebGL(page);
    await page.emulateMedia({ forcedColors: 'active', colorScheme });
    await page.goto('/');
    const layer = await page.locator('.stage').evaluate((node) => {
      const { width, height } = node.getBoundingClientRect();
      return { visibility: getComputedStyle(node).visibility, fills: width === innerWidth && height === innerHeight };
    });
    // Hidden, but still full size for the renderer.
    expect(layer).toEqual({ visibility: 'hidden', fills: true });
    // Everything a visitor reads or presses is drawn in the visitor's own colours.
    const system = await page.evaluate(() => {
      const probe = document.body.appendChild(document.createElement('i'));
      const read = (color: string) => {
        probe.style.color = color;
        return getComputedStyle(probe).color;
      };
      const allowed = ['CanvasText', 'LinkText', 'VisitedText', 'ButtonText', 'Highlight', 'HighlightText'].map(read);
      probe.remove();
      return [...document.querySelectorAll('h1, h2, p, main a, main button')]
        .filter((node) => node.checkVisibility() && !allowed.includes(getComputedStyle(node).color))
        .map((node) => `${node.tagName} ${node.className} ${getComputedStyle(node).color}`);
    });
    expect(system).toEqual([]);
  });
}

test('works with JavaScript disabled', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL: 'http://localhost:4173' });
  const page = await context.newPage();
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator(`a[href="${CV}"]`).first()).toBeVisible();
  await expect(page.locator('a[href^="mailto:"]').first()).toBeAttached();
  // Plain links still take the visitor through the page, and the text there can be read.
  for (const id of ['architect', 'gateway']) {
    await page.goto('/');
    await page.locator(`main a[href="#${id}"], nav a[href="#${id}"]`).filter({ visible: true }).first().click();
    const heading = page.locator(`#${id} h2`).first();
    await expect(heading).toBeInViewport();
    await expect(heading).toHaveCSS('opacity', '1');
  }
  await context.close();
});

test('content survives without WebGL', async ({ page }) => {
  await disableWebGL(page);
  const seen = watch(page);
  await page.goto('/');
  await expect(stage(page, 'failed')).toBeAttached();
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(seen.errors).toEqual([]);
});

test('a project opens, closes with Escape and returns focus', async ({ page }) => {
  await disableWebGL(page);
  await page.goto('/#artifacts');
  const opener = page.locator('#artifacts button').first();
  await opener.focus();
  await page.keyboard.press('Enter');
  const dialog = page.locator('dialog[open]');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
});

test('the gallery opens, pages with arrow keys and closes', async ({ page }) => {
  await disableWebGL(page);
  await page.goto('/#genesis');
  // The openers are links to the full image, so the gallery also works without JavaScript.
  const opener = page.locator('#genesis :is(a, button):has(img)').first();
  await opener.click();
  const image = page.locator('dialog[open] img').first();
  await expect(image).toBeVisible();
  const first = await image.getAttribute('src');
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => page.locator('dialog[open] img').first().getAttribute('src')).not.toBe(first);
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect(opener).toBeFocused();
  for (const alt of await page.locator('#genesis :is(a, button) img').evaluateAll((nodes) => nodes.map((n) => n.getAttribute('alt')))) {
    expect(alt?.length ?? 0).toBeGreaterThan(12);
  }
});

test('narrow touch layout has no horizontal overflow', async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true, baseURL: 'http://localhost:4173' });
  const page = await context.newPage();
  await disableWebGL(page);
  for (const width of [360, 390, 820]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    // The hero clips its own overflow, so the page width alone would not show text cut off there.
    // Measured on the letters themselves: some boxes reach past the edge on purpose, for their shade.
    const cut = await page.evaluate(() =>
      [...document.querySelectorAll('.hero :is(h1, p, a, button)')]
        .filter((node) => node.checkVisibility())
        .filter((node) => {
          const range = document.createRange();
          range.selectNodeContents(node);
          return [...range.getClientRects()].some((box) => box.width > 1 && (box.right > innerWidth + 0.5 || box.left < -0.5));
        })
        .map((node) => `${node.tagName} ${node.className} ${node.textContent}`),
    );
    expect(cut, `cut off at ${width}px`).toEqual([]);
  }
  await context.close();
});

test('external links are safe and no unsafe schemes exist', async ({ page }) => {
  await disableWebGL(page);
  await page.goto('/');
  const links = await page.locator('a').evaluateAll((nodes) =>
    nodes.map((a) => ({ href: a.getAttribute('href') ?? '', target: a.getAttribute('target'), rel: a.getAttribute('rel') ?? '' })),
  );
  for (const link of links) {
    expect(link.href).toMatch(/^(https:\/\/|mailto:|\/(?!\/)|#)/);
    if (link.target === '_blank') expect(link.rel).toContain('noopener');
  }
  expect(links.some((link) => link.href.includes('securi-report'))).toBe(false);
  expect(links.some((link) => link.href === 'https://github.com/novandi18/snap-share')).toBe(true);
});

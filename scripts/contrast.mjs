/**
 * Measures text contrast against the scene really drawn behind it (WCAG ratios, per glyph pixel).
 * Each position is captured twice, with and without the text, in deterministic mode.
 *   node scripts/contrast.mjs --size 1920x1080 --base http://localhost:4173/ architect:0.1 disruptor:0.5 ...
 * --calm measures the page as it is with reduced motion, where the scene holds one composition per chapter.
 * Prints every text whose 5th-percentile ratio is under 4.5 (3 for large text), then the lowest.
 */
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index === -1 ? fallback : args.splice(index, 2)[1];
};
const calm = args.includes('--calm') && args.splice(args.indexOf('--calm'), 1).length > 0;
const base = option('base', 'http://localhost:4173/');
const [width, height] = option('size', '1920x1080').split('x').map(Number);
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'],
});

const analyse = async ([shown, hidden, boxes]) => {
  const pixels = async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const context = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    return context;
  };
  const linear = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const luminance = (r, g, b) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
  const [a, b] = await Promise.all([pixels(shown), pixels(hidden)]);
  return boxes.flatMap((box) => {
    const area = [box.x, box.y, box.w, box.h];
    const text = a.getImageData(...area).data;
    const scene = b.getImageData(...area).data;
    const ink = luminance(...box.color);
    const ratios = [];
    for (let i = 0; i < text.length; i += 4) {
      const change = Math.abs(text[i] - scene[i]) + Math.abs(text[i + 1] - scene[i + 1]) + Math.abs(text[i + 2] - scene[i + 2]);
      if (change < 60) continue;
      const ground = luminance(scene[i], scene[i + 1], scene[i + 2]);
      ratios.push((Math.max(ink, ground) + 0.05) / (Math.min(ink, ground) + 0.05));
    }
    if (ratios.length < 40) return [];
    ratios.sort((p, q) => p - q);
    return [{ ...box, p5: ratios[Math.floor(ratios.length * 0.05)], median: ratios[ratios.length >> 1] }];
  });
};

try {
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: calm ? 'reduce' : 'no-preference' });
  const lab = await browser.newPage();
  await page.goto(`${base}?${calm ? 'probe=1' : 'visualTest=1&t=12'}`);
  await page.waitForFunction(() => document.documentElement.dataset.stage === 'ready', null, { timeout: 60_000 });
  await page.evaluate(() => document.fonts.ready);
  const all = [];
  for (const spot of args) {
    const [chapter, progress] = spot.split(':');
    await page.evaluate(([id, p]) => window.__INCURSION__.seek(id, p), [chapter, Number(progress)]);
    await page.waitForTimeout(calm ? 2200 : 700);
    // Anything still fading would change between the two pictures, and count as text.
    await page.waitForFunction(() => document.getAnimations().every(({ playState }) => playState !== 'running'), null, { timeout: 5000 });
    const boxes = await page.evaluate(() => {
      const found = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        const parent = node.parentElement;
        const text = node.textContent.trim();
        if (!text || !parent?.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
        // Copy waiting for its turn is kept at 0.4% (docs/DECISIONS.md, ADR 032). Nobody reads it there.
        let presence = 1;
        for (let at = parent; at; at = at.parentElement) presence *= Number(getComputedStyle(at).opacity);
        if (presence < 0.05) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        const style = getComputedStyle(parent);
        const size = Number.parseFloat(style.fontSize);
        for (const rect of range.getClientRects()) {
          const x = Math.max(0, Math.floor(rect.x));
          const y = Math.max(0, Math.floor(rect.y));
          const w = Math.min(innerWidth - x, Math.ceil(rect.width));
          const h = Math.min(innerHeight - y, Math.ceil(rect.height));
          // Text sliding under the masthead is on its way out, not being read.
          if (w < 4 || h < 4 || (y < 76 && !parent.closest('header'))) continue;
          found.push({ text: text.slice(0, 40), x, y, w, h, size, color: style.color.match(/[\d.]+/g).slice(0, 3).map(Number) });
        }
      }
      return found;
    });
    const shown = await page.screenshot();
    // A constructed sheet: the production page's Content Security Policy refuses inline styles.
    const style = await page.evaluateHandle(() => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync('*{color:transparent!important;transition:none!important}');
      document.adoptedStyleSheets.push(sheet);
      return sheet;
    });
    await page.waitForTimeout(80);
    const hidden = await page.screenshot();
    await style.evaluate((sheet) => { document.adoptedStyleSheets = document.adoptedStyleSheets.filter((other) => other !== sheet); });
    const results = await lab.evaluate(analyse, [shown.toString('base64'), hidden.toString('base64'), boxes]);
    for (const result of results) all.push({ spot, ...result });
  }
  all.sort((p, q) => p.p5 - q.p5);
  const failing = all.filter(({ p5, size }) => p5 < (size >= 24 ? 3 : 4.5));
  const print = ({ spot, text, size, p5, median }) =>
    console.log(`${spot.padEnd(16)} p5 ${p5.toFixed(2).padStart(6)}  median ${median.toFixed(2).padStart(6)}  ${Math.round(size)}px  ${text}`);
  console.log(`${width}x${height}: ${all.length} lines measured, ${failing.length} below the threshold`);
  failing.slice(0, 40).forEach(print);
  console.log('lowest:');
  all.slice(0, 5).forEach(print);
  process.exitCode = failing.length ? 1 : 0;
} finally {
  await browser.close();
}

/**
 * Captures the running site (DOM + canvas) at chosen scroll positions, in deterministic mode.
 * Progress is scroll within the chapter. The lab (shot.mjs) counts shot time: see incursion/pacing.ts.
 *   node scripts/site.mjs --out artifacts/site --size 1920x1080 [--live] name=chapter:progress ...
 */
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index === -1 ? fallback : args.splice(index, 2)[1];
};
const base = option('base', 'http://localhost:5173/');
const time = option('t', '12');
const [width, height] = option('size', '1920x1080').split('x').map(Number);
const out = resolve(option('out', 'artifacts/site'));
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'],
});
try {
  const page = await browser.newPage({ viewport: { width, height } });
  const logs = [];
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && logs.push(`${m.type()}: ${m.text()}`));
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  const started = Date.now();
  await page.goto(`${base}?visualTest=1&t=${time}`);
  // Settle on either outcome so a crashed stage is reported at once, not after a timeout.
  await page
    .waitForFunction(() => ['ready', 'failed'].includes(document.documentElement.dataset.stage), null, {
      timeout: 30_000,
    })
    .catch(() => {});
  const phase = await page.evaluate(() => document.documentElement.dataset.stage);
  console.log(`stage "${phase}" after ${Date.now() - started} ms`);
  if (phase !== 'ready') process.exitCode = 1;
  await page.waitForTimeout(1200);
  for (const spec of args) {
    const [name, where] = spec.split('=');
    const [chapter, progress] = where.split(':');
    await page.evaluate(([id, p]) => window.__INCURSION__?.seek(id, Number(p)), [chapter, progress]);
    await page.waitForTimeout(450);
    await page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 90 });
  }
  console.log(JSON.stringify(await page.evaluate(() => window.__INCURSION__?.stats())));
  for (const line of [...new Set(logs)].slice(0, 15)) console.log(line.slice(0, 600));
} finally {
  await browser.close();
}

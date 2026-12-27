/**
 * Captures one or more pages on the real GPU with a single browser launch.
 *
 *   node scripts/shot.mjs --out artifacts/lab --size 2560x1440 name1="m=creation&p=0.1&t=8" name2=...
 *   Options: --base http://localhost:5173/lab.html?  --size WxH  --crop x,y,w,h  --jpeg
 *
 * Prints prepare times, GPU timing (bench=1), and every console error or shader warning.
 */
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index === -1 ? fallback : args.splice(index, 2)[1];
};
const jpeg = args.includes('--jpeg') && args.splice(args.indexOf('--jpeg'), 1).length > 0;
const base = option('base', 'http://localhost:5173/lab.html?');
const [width, height] = option('size', '2560x1440').split('x').map(Number);
const crop = option('crop', '')?.split(',').map(Number);
const out = resolve(option('out', 'artifacts/lab'));
await mkdir(out, { recursive: true });

const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'],
});
let failed = false;
try {
  // Shots that share a module list reuse one page: the scene bakes once and the camera just moves.
  const groups = Map.groupBy(args, (spec) => new URLSearchParams(spec.slice(spec.indexOf('=') + 1)).get('m') ?? 'all');
  for (const specs of groups.values()) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    const logs = [];
    page.on('console', (m) => ['error', 'warning'].includes(m.type()) && logs.push(`${m.type()}: ${m.text()}`));
    page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
    for (const [index, spec] of specs.entries()) {
      const name = spec.slice(0, spec.indexOf('='));
      const query = spec.slice(spec.indexOf('=') + 1);
      if (index === 0) await page.goto(base + query);
      else await page.evaluate((search) => window.__LAB__.set(search), query);
      await page.waitForFunction(() => window.__LAB__?.ready || window.__LAB__?.error, null, { timeout: 45_000 });
      const lab = await page.evaluate(() => JSON.parse(JSON.stringify(window.__LAB__)));
      const path = `${out}/${name}.${jpeg ? 'jpg' : 'png'}`;
      await page.screenshot({
        path,
        ...(jpeg ? { type: 'jpeg', quality: 92 } : {}),
        ...(crop?.length === 4 ? { clip: { x: crop[0], y: crop[1], width: crop[2], height: crop[3] } } : {}),
      });
      if (lab.error) failed = true;
      console.log(`${path}${index === 0 ? ` prepareMs ${JSON.stringify(lab.prepareMs)}` : ''}${lab.gpu ? ` gpuMs ${JSON.stringify(lab.gpu)}` : ''}`);
    }
    if (logs.some((line) => !line.startsWith('warning'))) failed = true;
    for (const line of [...new Set(logs)].slice(0, 12)) console.log(`  ${line.slice(0, 1500)}`);
    await page.close();
  }
} finally {
  await browser.close();
}
process.exitCode = failed ? 1 : 0;

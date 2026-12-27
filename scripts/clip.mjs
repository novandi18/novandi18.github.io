/**
 * Records a walkthrough of the running site as QA evidence (never shipped with the site).
 *   node scripts/clip.mjs --out artifacts/qa/h05/walkthrough.mp4 --size 1920x1080 --seconds 32 --fps 30
 * With --from and --to (chapter positions, 1.5 is the middle of Chapter II) it records that stretch
 * at a steady speed instead of the whole page.
 * Offline render: scroll and scene time advance together, one frame at a time, so the clip shows
 * the true picture and motion; the page's own fades are stepped by the same clock, or they would run
 * ahead of the scene. It says nothing about frame rate; scripts/perf.mjs measures that.
 */
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const option = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const [width, height] = option('size', '1920x1080').split('x').map(Number);
const seconds = Number(option('seconds', '32'));
const fps = Number(option('fps', '30'));
const heroShare = Number(option('hero', '0.8'));
const from = option('from', null);
const to = Number(option('to', '7'));
const out = resolve(option('out', 'artifacts/walkthrough.mp4'));
const CHAPTERS = ['incursion', 'architect', 'disruptor', 'artifacts', 'chronicles', 'genesis', 'gateway'];
await mkdir(dirname(out), { recursive: true });

const smooth = (x) => x * x * (3 - 2 * x);
/** Eases in and out at the ends only, so most of the move runs at a steady scrolling speed. */
const steady = (x, e = 0.08) =>
  (x < e ? (x * x) / (2 * e) : x > 1 - e ? 1 - e - ((1 - x) * (1 - x)) / (2 * e) : x - e / 2) / (1 - e);
/** Page position in chapters: holds the opening, scrolls steadily through Chapter I, then crosses the rest. */
function storyAt(x) {
  if (from !== null) return Number(from) + (to - Number(from)) * steady(x);
  if (x < 0.1) return 0;
  if (x < heroShare) return steady((x - 0.1) / (heroShare - 0.1)) * 0.999;
  return 1 + smooth((x - heroShare) / (1 - heroShare)) * 5.9;
}

// Several pages each render one stretch of the clip. Some motion depends on what came just before (a
// relic easing to the front), so every page plays the last seconds before its stretch without recording.
const LANES = 3;
const LEAD = Math.round(2 * fps);
const total = Math.round(seconds * fps);
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'],
});
const frames = await mkdtemp(join(tmpdir(), 'incursion-clip-'));
let code;
try {
  const lanes = await Promise.all(
    Array.from({ length: LANES }, async () => {
      const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
      await page.goto(`${option('url', 'http://localhost:4173/')}?visualTest=1&t=8`);
      await page.waitForFunction(() => window.__INCURSION__?.ready, null, { timeout: 60_000 });
      await page.waitForTimeout(1200);
      return page;
    }),
  );
  const show = async (page, index, settle) => {
    const story = storyAt(index / total);
    const chapter = Math.min(6, Math.floor(story));
    await page.evaluate(
      async ([id, progress, time, wait, step]) => {
        window.__INCURSION__.seek(id, progress, time);
        for (let i = 0; i < wait; i++) await new Promise((r) => requestAnimationFrame(r));
        const known = (window.steppedFades ??= new WeakSet());
        for (const fade of document.getAnimations()) {
          const end = fade.effect?.getComputedTiming().endTime;
          if (!Number.isFinite(end)) continue;
          if (!known.has(fade)) {
            known.add(fade);
            fade.pause();
            fade.currentTime = 0;
          }
          if (fade.currentTime + step >= end) fade.finish();
          else fade.currentTime += step;
        }
      },
      [CHAPTERS[chapter], story - chapter, 8 + index / fps, settle, 1000 / fps],
    );
  };
  await Promise.all(
    lanes.map(async (page, lane) => {
      const [first, end] = [Math.round((total * lane) / LANES), Math.round((total * (lane + 1)) / LANES)];
      for (let index = Math.max(0, first - LEAD); index < first; index++) await show(page, index, 1);
      for (let index = first; index < end; index++) {
        await show(page, index, 3);
        await page.screenshot({ path: join(frames, `${String(index).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 94 });
      }
    }),
  );
  const encoder = spawn(
    'ffmpeg',
    ['-v', 'error', '-y', '-framerate', String(fps), '-i', join(frames, '%05d.jpg'), '-c:v', 'libx264', '-crf', '17', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', out],
    { stdio: 'inherit' },
  );
  code = await new Promise((done) => encoder.on('close', done));
} finally {
  await browser.close();
  await rm(frames, { recursive: true, force: true });
}
console.log(code === 0 ? `${out} (${total} frames)` : `ffmpeg exited with ${code}`);
process.exitCode = code ?? 1;

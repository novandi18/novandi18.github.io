/**
 * Frame pacing and GPU time of the real page while it is scrolled by script.
 *   node scripts/perf.mjs --size 2560x1440 --seconds 20 --runs 3 [--headed] [--from 0 --to 1]
 * --from and --to are chapter positions: 1.5 is the middle of Chapter II.
 * --uncapped drops the 60 Hz limit. A capped GPU lowers its clock until it only just keeps up, so its
 * times then say little about headroom; uncapped they show what the hardware needs at full speed. Ignore the
 * frame intervals of such a run: the browser then floods the queue. It also yields few samples.
 * One browser at a time and nothing else on the GPU, or the numbers mean nothing.
 * GPU time comes from EXT_disjoint_timer_query_webgl2 wrapped around each composited frame.
 */
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const option = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const [width, height] = option('size', '2560x1440').split('x').map(Number);
const seconds = Number(option('seconds', '20'));
const runs = Number(option('runs', '3'));
const from = Number(option('from', '0'));
const to = Number(option('to', '1'));
const url = option('url', 'http://localhost:4173/');

const browser = await chromium.launch({
  channel: 'chrome',
  headless: !args.includes('--headed'),
  args: [
    '--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', `--window-size=${width},${height}`,
    ...(args.includes('--uncapped') ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []),
  ],
});
try {
  const page = await browser.newPage({ viewport: { width, height } });
  // Times every requestAnimationFrame batch that touches the site's context.
  await page.addInitScript(() => {
    const samples = { gpu: new Map(), frame: [], long: 0, disjoint: 0, on: false, progress: 0 };
    window.__PERF__ = samples;
    const pending = [];
    let gl = null, ext = null;
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
      const context = getContext.call(this, type, ...rest);
      if (type === 'webgl2' && context && this.isConnected !== false) { gl = context; ext = context.getExtension('EXT_disjoint_timer_query_webgl2'); }
      return context;
    };
    const raf = window.requestAnimationFrame.bind(window);
    let last = 0;
    window.requestAnimationFrame = (callback) => raf((now) => {
      if (!samples.on || !gl || !ext || pending.busy) return callback(now);
      const query = pending.length < 8 ? gl.createQuery() : null;
      if (query) { gl.beginQuery(ext.TIME_ELAPSED_EXT, query); pending.busy = true; }
      try { callback(now); } finally {
        if (query) { gl.endQuery(ext.TIME_ELAPSED_EXT); pending.busy = false; pending.push(Object.assign(query, { at: now, progress: samples.progress })); }
      }
      while (pending[0] && gl.getQueryParameter(pending[0], gl.QUERY_RESULT_AVAILABLE)) {
        const done = pending.shift();
        if (gl.getParameter(ext.GPU_DISJOINT_EXT)) samples.disjoint++;
        else {
          // Several callbacks run per frame (scroll engine, renderer): a frame costs their sum.
          const entry = samples.gpu.get(done.at) ?? { ms: 0, progress: done.progress };
          entry.ms += gl.getQueryParameter(done, gl.QUERY_RESULT) / 1e6;
          samples.gpu.set(done.at, entry);
        }
        gl.deleteQuery(done);
      }
    });
    const tick = (now) => { if (samples.on && last) samples.frame.push({ ms: now - last, progress: samples.progress, way: samples.way }); last = now; raf(tick); };
    raf(tick);
    new PerformanceObserver((list) => { if (samples.on) samples.long += list.getEntries().length; }).observe({ type: 'longtask' });
  });
  const started = Date.now();
  await page.goto(url);
  await page.waitForFunction(() => document.documentElement.dataset.stage === 'ready', null, { timeout: 45_000 });
  console.log(`${browser.version()} ${width}x${height} ready ${Date.now() - started} ms`);
  await page.waitForTimeout(1500);
  for (let run = 1; run <= runs; run++) {
    const result = await page.evaluate(async ({ seconds, from, to }) => {
      const samples = window.__PERF__;
      Object.assign(samples, { gpu: new Map(), frame: [], long: 0, disjoint: 0 });
      // A chapter hands over when the next one reaches mid-viewport.
      const starts = [...document.querySelectorAll('[data-chapter]')].map((s, i) => (i === 0 ? 0 : s.getBoundingClientRect().top + scrollY - innerHeight / 2));
      const max = (value) => {
        const i = Math.min(Math.floor(value), starts.length - 2);
        return starts[i] + (starts[i + 1] - starts[i]) * (value - i);
      };
      samples.on = true;
      const begin = performance.now();
      await new Promise((resolve) => {
        const step = setInterval(() => {
          const t = (performance.now() - begin) / 1000 / seconds;
          if (t >= 1) { clearInterval(step); resolve(); return; }
          // Down through the chapter and back up, with the pointer wandering.
          const wave = 1 - Math.abs(t * 2 - 1);
          samples.progress = from + (to - from) * wave;
          samples.way = t < 0.5 ? 'down' : 'up';
          scrollTo({ top: max(samples.progress), behavior: 'instant' });
          dispatchEvent(new PointerEvent('pointermove', { clientX: innerWidth * (0.5 + 0.4 * Math.sin(t * 20)), clientY: innerHeight * (0.5 + 0.3 * Math.cos(t * 13)) }));
        }, 8);
      });
      samples.on = false;
      const stat = (list) => {
        const s = [...list].sort((a, b) => a - b);
        const at = (q) => Number((s[Math.min(s.length - 1, Math.floor(s.length * q))] ?? NaN).toFixed(2));
        return { n: s.length, median: at(0.5), p95: at(0.95), p99: at(0.99), max: at(1) };
      };
      const gpu = [...samples.gpu.values()];
      const byProgress = {};
      for (let i = Math.floor(from * 10); i < to * 10; i++) {
        const bucket = gpu.filter((g) => Math.floor(g.progress * 10) === i).map((g) => g.ms);
        if (bucket.length) byProgress[(i / 10).toFixed(1)] = stat(bucket).median;
      }
      const stalls = samples.frame.filter((f) => f.ms > 34).map((f) => `${f.ms.toFixed(0)}ms@${f.progress.toFixed(2)} ${f.way}`);
      return { frame: stat(samples.frame.map((f) => f.ms)), stalls: stalls.slice(0, 12), gpu: stat(gpu.map((g) => g.ms)), gpuByProgress: byProgress, disjoint: samples.disjoint, longTasks: samples.long, heapMB: Math.round(performance.memory?.usedJSHeapSize / 1e6) };
    }, { seconds, from, to });
    console.log(`run ${run}: ${JSON.stringify(result)}`);
  }
} finally {
  await browser.close();
}

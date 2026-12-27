import { defineConfig } from '@playwright/test';

// CI has no GPU, so it runs `content` and `software` on bundled Chromium. The scene itself cannot run
// there: `stage` and `visual` need a real GPU and are run locally (see docs/PROGRESS.md).
// Locally, installed Chrome is used with hardware acceleration: visual evidence must be real GPU output.
const ci = Boolean(process.env.CI);
const gpu = ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'];
const software = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results',
  forbidOnly: ci,
  retries: 0,
  fullyParallel: true,
  workers: ci ? 2 : 6,
  timeout: 60_000,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:4173',
    viewport: { width: 1440, height: 900 },
    ...(ci
      ? { launchOptions: { args: software } }
      : { channel: 'chrome', launchOptions: { args: gpu } }),
  },
  webServer: {
    command: 'npm run preview',
    url: 'http://localhost:4173',
    reuseExistingServer: !ci,
  },
  projects: [
    // Content checks never start the renderer, so they run wide. Stage checks each bake GPU
    // textures and are kept to two at a time so they do not starve one another.
    { name: 'content', testMatch: /content\.spec\.ts/ },
    { name: 'software', testMatch: /software\.spec\.ts/, use: { launchOptions: { args: software } } },
    { name: 'stage', testMatch: /stage\.spec\.ts/, workers: 2 },
    { name: 'visual', testMatch: /visual\.spec\.ts/, workers: 1 },
  ],
});

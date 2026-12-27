import { expect, test } from '@playwright/test';
import { stage, watch } from './support';

// Runs with WebGL emulated on the processor, as on a machine with hardware acceleration switched off.
test('software rendering falls back to the still instead of freezing the page', async ({ page }) => {
  const seen = watch(page);
  await page.goto('/');
  const emulated = await page.evaluate(() => document.createElement('canvas').getContext('webgl2') !== null);
  expect(emulated, 'this test needs an emulated WebGL 2 context to be offered').toBe(true);
  await expect(stage(page, 'failed')).toBeAttached();
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.goto('/#gateway');
  await expect(page.locator('#gateway')).toBeInViewport();
  expect(seen.errors).toEqual([]);
});

import { DISCLAIMER_EN, expect, test } from './helpers';

test.use({ viewport: { width: 1280, height: 800 } });

test('splash shows with disclaimer, plays via local wasm, ends within 3.5 s', async ({ page }) => {
  const wasm: number[] = [];
  page.on('response', (r) => {
    if (/\/assets\/dotlottie-player-[^/]*\.wasm$/.test(new URL(r.url()).pathname)) wasm.push(r.status());
  });
  await page.goto('/');
  const splash = page.locator('.splash');
  await expect(splash).toBeVisible();
  await expect(splash.getByText(DISCLAIMER_EN, { exact: true })).toBeInViewport({ ratio: 1 });
  const canvas = splash.locator('canvas');
  await expect(canvas).toBeVisible();
  const box = await canvas.boundingBox();
  expect(box!.width).toBeGreaterThan(0);
  expect(box!.height).toBeGreaterThan(0);
  const start = Date.now();
  await expect(splash).toHaveCount(0, { timeout: 3500 });
  expect(Date.now() - start).toBeLessThanOrEqual(3500);
  await expect(page.locator('header')).toBeVisible();
  expect(wasm.length).toBeGreaterThan(0);
  expect(wasm.every((s) => s === 200)).toBe(true);
});

test('Escape skips the splash', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.splash')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.splash')).toHaveCount(0, { timeout: 2500 });
});

test('Lewati button skips the splash', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Lewati' }).click();
  await expect(page.locator('.splash')).toHaveCount(0, { timeout: 2500 });
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('static frame, then dismisses', async ({ page }) => {
    await page.goto('/');
    const splash = page.locator('.splash');
    await expect(splash).toBeVisible();
    await expect(splash.locator('canvas')).toBeVisible();
    await page.waitForTimeout(800);
    await expect(splash).toBeVisible();
    await expect(splash).toHaveCount(0, { timeout: 3000 });
  });
});

test('splash is not shown again in the same session', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('Escape');
  await expect(page.locator('.splash')).toHaveCount(0, { timeout: 2500 });
  await page.reload();
  await expect(page.locator('header')).toBeVisible();
  await expect(page.locator('.splash')).toHaveCount(0);
});

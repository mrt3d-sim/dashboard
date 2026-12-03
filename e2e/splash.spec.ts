import type { Locator } from '@playwright/test';
import { DISCLAIMER_EN, DISCLAIMER_ID, expect, setLang, test } from './helpers';

const VIEWPORTS = [
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
];

const frame = (canvas: Locator) => canvas.screenshot().then((b) => b.toString('base64'));

for (const vp of VIEWPORTS) {
  for (const lang of ['id', 'en'] as const) {
    test(`splash disclaimer visible ${vp.width}x${vp.height} ${lang}`, async ({ page }) => {
      await page.setViewportSize(vp);
      await setLang(page, lang);
      await page.goto('/');
      const splash = page.locator('.splash');
      await expect(splash).toBeVisible();
      await expect(splash.getByText(DISCLAIMER_EN, { exact: true })).toBeInViewport({ ratio: 1 });
      if (lang === 'id') {
        await expect(splash.getByText(DISCLAIMER_ID, { exact: true })).toBeInViewport({ ratio: 1 });
      } else {
        await expect(splash.getByText(DISCLAIMER_ID)).toHaveCount(0);
      }
    });
  }
}

test.describe('default viewport', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('plays via local wasm, animates, ends within 3 s of navigation start', async ({ page }) => {
    const wasm: number[] = [];
    page.on('response', (r) => {
      if (/\/assets\/dotlottie-player-[^/]*\.wasm$/.test(new URL(r.url()).pathname)) wasm.push(r.status());
    });
    await page.addInitScript(() => {
      const w = window as Window & { __splashGoneAt?: number };
      let seen = false;
      new MutationObserver((_, obs) => {
        const present = document.querySelector('.splash') !== null;
        if (present) seen = true;
        else if (seen) {
          w.__splashGoneAt = performance.now();
          obs.disconnect();
        }
      }).observe(document, { childList: true, subtree: true });
    });
    await page.goto('/');
    const splash = page.locator('.splash');
    await expect(splash).toBeVisible();
    const canvas = splash.locator('canvas');
    await expect(canvas).toBeVisible();
    const box = await canvas.boundingBox();
    expect(box!.width).toBeGreaterThan(0);
    expect(box!.height).toBeGreaterThan(0);

    const first = await frame(canvas);
    await expect.poll(() => frame(canvas), { timeout: 2000, intervals: [100] }).not.toBe(first);

    await expect(splash).toHaveCount(0, { timeout: 5000 });
    const goneAt = await page.evaluate(() => (window as Window & { __splashGoneAt?: number }).__splashGoneAt);
    console.log(`splash gone ${goneAt?.toFixed(0)} ms after navigation start`);
    expect(goneAt).toBeDefined();
    expect(goneAt!).toBeLessThanOrEqual(3000);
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

  test('splash is not shown again in the same session', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.splash')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.splash')).toHaveCount(0, { timeout: 2500 });
    await page.reload();
    await expect(page.locator('header')).toBeVisible();
    await expect(page.locator('.splash')).toHaveCount(0);
  });

  test.describe('reduced motion', () => {
    test.use({ reducedMotion: 'reduce' });

    test('static frame, then dismisses', async ({ page }) => {
      await page.goto('/');
      const splash = page.locator('.splash');
      const canvas = splash.locator('canvas');
      await expect(canvas).toBeVisible();
      const first = await frame(canvas);
      let same = true;
      const until = Date.now() + 700;
      while (Date.now() < until) {
        if ((await frame(canvas)) !== first) same = false;
      }
      expect(same).toBe(true);
      await expect(splash).toBeVisible();
      await expect(splash).toHaveCount(0, { timeout: 3000 });
    });
  });
});

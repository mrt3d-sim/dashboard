import { expect, expectDisclaimer, setLang, test } from './helpers';

const VIEWPORTS = [
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
];

for (const vp of VIEWPORTS) {
  for (const lang of ['id', 'en'] as const) {
    test(`splash disclaimer visible ${vp.width}x${vp.height} ${lang}`, async ({ page }) => {
      await page.setViewportSize(vp);
      await setLang(page, lang);
      await page.goto('/');
      const splash = page.locator('.splash');
      await expect(splash).toBeVisible();
      await expectDisclaimer(splash, lang);
    });
  }
}

test.describe('default viewport', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('draws the mark without a player, ends within 3 s of navigation start', async ({ page }) => {
    const asked: string[] = [];
    page.on('request', (r) => void (/lottie|\.wasm/.test(r.url()) && asked.push(r.url())));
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
    expect(await page.locator('.splash-mark').evaluate((el) => el.getAnimations({ subtree: true }).length)).toBeGreaterThan(0);
    await expect(splash).toHaveCount(0, { timeout: 5000 });
    const goneAt = await page.evaluate(() => (window as Window & { __splashGoneAt?: number }).__splashGoneAt);
    console.log(`splash gone ${goneAt?.toFixed(0)} ms after navigation start`);
    expect(goneAt).toBeDefined();
    expect(goneAt!).toBeLessThanOrEqual(3000);
    await expect(page.locator('header')).toBeVisible();
    expect(asked).toEqual([]);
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

    test('the drawing is whole and at rest, then dismisses', async ({ page }) => {
      await page.goto('/');
      const splash = page.locator('.splash');
      const mark = page.locator('.splash-mark');
      await expect(mark).toBeVisible();
      expect(await mark.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
      for (const part of ['.mark-word', '.mark-bar', '.mark-sim', '.mark-track', '.mark-train']) await expect(page.locator(part), part).toHaveCSS('opacity', '1');
      await expect(splash).toHaveCount(0, { timeout: 3000 });
    });
  });
});

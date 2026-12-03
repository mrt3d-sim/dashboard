import type { Page } from '@playwright/test';
import { DISCLAIMER_EN, DISCLAIMER_ID, expect, setLang, skipSplash, test } from './helpers';

// Half of a 1440×900 screen, below the macOS menu bar and the Chrome toolbar (decision 26).
const NARROW = { width: 720, height: 780 };

test.use({ viewport: NARROW });

async function waitPopulated(page: Page): Promise<void> {
  await expect(page.locator('.sign-clock')).toHaveText(/\d\d:\d\d:\d\d/);
  await expect(page.locator('[data-area=facilities] li').first()).toBeVisible();
}

for (const lang of ['id', 'en'] as const) {
  test(`720 px: disclaimer visible without scrolling, header fits (${lang})`, async ({ page }) => {
    await skipSplash(page);
    await setLang(page, lang);
    await page.goto('/');
    await waitPopulated(page);
    const header = page.locator('header');
    await expect(header.getByText(DISCLAIMER_EN, { exact: true })).toBeInViewport({ ratio: 1 });
    if (lang === 'id') await expect(header.getByText(DISCLAIMER_ID, { exact: true })).toBeInViewport({ ratio: 1 });
    const geo = await page.evaluate(() => {
      const band = document.querySelector('.sign-band') as HTMLElement;
      return {
        bandScroll: band.scrollWidth,
        bandClient: band.clientWidth,
        docScrollW: document.documentElement.scrollWidth,
        docScrollH: document.scrollingElement!.scrollHeight,
        w: window.innerWidth,
        h: window.innerHeight,
      };
    });
    expect(geo.bandScroll).toBeLessThanOrEqual(geo.bandClient);
    expect(geo.docScrollW).toBeLessThanOrEqual(geo.w);
    expect(geo.docScrollH).toBeLessThanOrEqual(geo.h);
    const links = lang === 'id' ? ['Buka tampilan 3D', 'Beranda'] : ['Open 3D view', 'Home'];
    for (const name of links) await expect(page.getByRole('link', { name })).toBeInViewport({ ratio: 1 });
    for (const name of ['Bahasa Indonesia', 'English']) {
      await expect(page.getByRole('radio', { name })).toBeInViewport({ ratio: 1 });
    }
    await page.screenshot({ path: `test-results/narrow-720-${lang}.png` });
  });
}

test('720 px: every demo control can be reached and is not covered', async ({ page }) => {
  await skipSplash(page);
  await setLang(page, 'id');
  await page.goto('/');
  await waitPopulated(page);
  const panel = page.locator('[data-area=controls]');
  const box = await panel.boundingBox();
  expect(box!.width).toBeGreaterThanOrEqual(320);
  const controls = panel.locator('button, input, select, [role=radio]');
  const n = await controls.count();
  expect(n).toBeGreaterThan(10);
  for (let i = 0; i < n; i++) {
    const c = controls.nth(i);
    await c.scrollIntoViewIfNeeded();
    await expect(c).toBeInViewport({ ratio: 1 });
    const hit = await c.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return top !== null && (top === el || el.contains(top));
    });
    expect(hit, `control ${i} is covered`).toBe(true);
  }
  await page.screenshot({ path: 'test-results/narrow-720-controls.png' });
});

test('720 px: splash disclaimer visible', async ({ page }) => {
  await setLang(page, 'id');
  await page.goto('/');
  const splash = page.locator('.splash');
  await expect(splash).toBeVisible();
  await expect(splash.getByText(DISCLAIMER_EN, { exact: true })).toBeInViewport({ ratio: 1 });
  await expect(splash.getByText(DISCLAIMER_ID, { exact: true })).toBeInViewport({ ratio: 1 });
});

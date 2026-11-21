import type { Page } from '@playwright/test';
import { DISCLAIMER_EN, DISCLAIMER_ID, expect, setLang, skipSplash, test } from './helpers';

async function waitPopulated(page: Page): Promise<void> {
  await expect(page.locator('.sign-clock')).toHaveText(/\d\d:\d\d:\d\d/);
  await expect(page.locator('[data-area=facilities] li').first()).toBeVisible();
}

const VIEWPORTS = [
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
];

for (const vp of VIEWPORTS) {
  for (const lang of ['id', 'en'] as const) {
    test(`disclaimer visible without scrolling ${vp.width}x${vp.height} ${lang}`, async ({ page }) => {
      await page.setViewportSize(vp);
      await skipSplash(page);
      await setLang(page, lang);
      await page.goto('/');
      await waitPopulated(page);
      const header = page.locator('header');
      const en = header.getByText(DISCLAIMER_EN, { exact: true });
      await expect(en).toBeInViewport({ ratio: 1 });
      if (lang === 'id') await expect(header.getByText(DISCLAIMER_ID, { exact: true })).toBeInViewport({ ratio: 1 });
      else await expect(page.getByText(DISCLAIMER_ID)).toHaveCount(0);
      const noScroll = await page.evaluate(
        () => document.scrollingElement!.scrollHeight <= window.innerHeight,
      );
      expect(noScroll).toBe(true);
      await page.screenshot({ path: `test-results/disclaimer-${vp.width}x${vp.height}-${lang}.png` });
    });
  }
}

test('header fits at 1280x800 in ID', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await skipSplash(page);
  await setLang(page, 'id');
  await page.goto('/');
  await waitPopulated(page);
  const fit = await page.locator('header').evaluate((el) => ({
    scrollWidth: el.scrollWidth,
    clientWidth: el.clientWidth,
  }));
  expect(fit.scrollWidth).toBeLessThanOrEqual(fit.clientWidth);
  const targets = [
    page.getByRole('radio', { name: 'Bahasa Indonesia' }),
    page.getByRole('radio', { name: 'English' }),
    page.getByRole('link', { name: 'Buka tampilan 3D' }),
    page.getByRole('link', { name: 'Beranda' }),
  ];
  for (const t of targets) await expect(t).toBeInViewport({ ratio: 1 });
});

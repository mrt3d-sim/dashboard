import { DISCLAIMER_EN, DISCLAIMER_ID, expect, setLang, skipSplash, test, waitPopulated } from './helpers';

const VIEWPORTS = [
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
  { width: 720, height: 780 },
  { width: 390, height: 844 },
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
      // The page scrolls under the header block; the disclaimer never leaves the screen.
      await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
      expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
      await expect(en).toBeInViewport({ ratio: 1 });
      await page.screenshot({ path: `test-results/disclaimer-${vp.width}x${vp.height}-${lang}.png` });
    });
  }
}

for (const view of ['trains', 'facilities', 'incidents', 'controls']) {
  test(`disclaimer on every view: ${view}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await skipSplash(page);
    await page.goto(`/#${view}`);
    await waitPopulated(page);
    for (const text of [DISCLAIMER_ID, DISCLAIMER_EN]) await expect(page.getByText(text, { exact: true })).toBeInViewport({ ratio: 1 });
  });
}

test('header fits at 1280x800 in ID', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await skipSplash(page);
  await setLang(page, 'id');
  await page.goto('/');
  await waitPopulated(page);
  const fit = await page.locator('.header').evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
  expect(fit.scroll).toBeLessThanOrEqual(fit.client);
  const targets = [
    page.getByRole('button', { name: /^Bahasa:/ }),
    page.getByRole('button', { name: /^Tema/ }),
    page.getByRole('link', { name: 'Buka tampilan 3D' }),
    page.getByRole('link', { name: /MRT3D Sim/ }),
  ];
  for (const t of targets) await expect(t).toBeInViewport({ ratio: 1 });
});

const PHONE = { width: 390, height: 844 };
for (const vp of [{ width: 1280, height: 800 }, { width: 720, height: 780 }, PHONE]) {
  test(`no menu or popover covers the disclaimer ${vp.width}x${vp.height}`, async ({ page }) => {
    await page.setViewportSize(vp);
    await skipSplash(page);
    await page.goto('/');
    await waitPopulated(page);
    const bar = (await page.locator('.disclaimer-bar').boundingBox())!;
    for (const trigger of ['.clock', '.mode-chip', '.bell', '.lang-button', '.theme-button', '.help-button']) {
      const inSheet = vp === PHONE && !['.clock', '.mode-chip'].includes(trigger);
      if (inSheet) await page.locator('.header-toggle').click();
      await page.locator(trigger).click();
      const menu = page.locator('.menu');
      await expect(menu).toBeVisible();
      await menu.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
      const box = (await menu.boundingBox())!;
      expect(box.y, trigger).toBeGreaterThanOrEqual(bar.y + bar.height);
      expect(box.x, trigger).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, trigger).toBeLessThanOrEqual(vp.width);
      await page.keyboard.press('Escape');
      await expect(menu).toHaveCount(0);
      if (inSheet) await page.keyboard.press('Escape');
    }
  });
}

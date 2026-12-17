import { DISCLAIMER_EN, DISCLAIMER_ID, expect, setLang, skipSplash, test, waitPopulated } from './helpers';

// Half of a 1440×900 screen, below the macOS menu bar and the Chrome toolbar (decision 26).
const NARROW = { width: 720, height: 780 };

test.use({ viewport: NARROW });

for (const lang of ['id', 'en'] as const) {
  test(`720 px: disclaimer visible without scrolling, header fits (${lang})`, async ({ page }) => {
    await skipSplash(page);
    await setLang(page, lang);
    await page.goto('/');
    await waitPopulated(page);
    const header = page.getByRole('contentinfo');
    await expect(header.getByText(DISCLAIMER_EN, { exact: true })).toBeInViewport({ ratio: 1 });
    if (lang === 'id') await expect(header.getByText(DISCLAIMER_ID, { exact: true })).toBeInViewport({ ratio: 1 });
    const geo = await page.evaluate(() => {
      const band = document.querySelector('.header') as HTMLElement;
      return {
        bandScroll: band.scrollWidth,
        bandClient: band.clientWidth,
        docScrollW: document.documentElement.scrollWidth,
        w: window.innerWidth,
      };
    });
    expect(geo.bandScroll).toBeLessThanOrEqual(geo.bandClient);
    expect(geo.docScrollW).toBeLessThanOrEqual(geo.w);
    await expect(page.getByRole('link', { name: lang === 'id' ? 'Buka tampilan 3D' : 'Open 3D view' })).toBeInViewport({ ratio: 1 });
    await expect(page.locator('.lang-button')).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: `test-results/narrow-720-${lang}.png` });
  });
}

test('720 px: every demo control can be reached and is not covered', async ({ page }) => {
  await skipSplash(page);
  await setLang(page, 'id');
  await page.goto('/#controls');
  await waitPopulated(page);
  const panel = page.locator('[data-area=controls]');
  const box = await panel.boundingBox();
  expect(box!.width).toBeGreaterThanOrEqual(300);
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

for (const view of ['', '#trains', '#facilities', '#incidents', '#controls']) {
  test(`390 px ${view || '#station'}: nothing overflows sideways, the bottom bar navigates`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await skipSplash(page);
    await page.goto(`/${view}`);
    await waitPopulated(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    // Wide content may scroll only inside the chart.
    const cut = await page.locator('main .panel').evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.getAttribute('data-area')));
    expect(cut).toEqual([]);
    const rail = page.getByRole('navigation', { name: 'Navigasi' });
    await expect(rail).toBeInViewport({ ratio: 1 });
    expect((await rail.boundingBox())!.y).toBeGreaterThan(700);
    // The last panel clears the bar once scrolled to the end.
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    const last = (await page.locator('.grid > :last-child').boundingBox())!;
    expect(last.y + last.height).toBeLessThanOrEqual((await rail.boundingBox())!.y);
    await rail.getByRole('link', { name: 'Kontrol' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Kontrol' })).toBeInViewport();
  });
}

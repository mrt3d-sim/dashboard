import { expect, setLang, skipSplash, test, waitPopulated } from './helpers';

const OTHERS = ['Lebak Bulus', 'Fatmawati', 'Cipete Raya', 'Haji Nawi', 'Blok A', 'Blok M', 'ASEAN', 'Senayan', 'Istora', 'Bendungan Hilir', 'Setiabudi', 'Dukuh Atas'];

for (const vp of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`${vp.width}x${vp.height}: station switcher, only Bundaran HI opens (decision 134)`, async ({ page }) => {
    await page.setViewportSize(vp);
    await skipSplash(page);
    await setLang(page, 'id');
    await page.goto('/#trains');
    await waitPopulated(page);
    const trigger = page.getByRole('button', { name: 'Stasiun: BHI Bundaran HI Bank Jakarta' });
    await trigger.click();
    const menu = page.getByRole('menu', { name: 'Stasiun: BHI Bundaran HI Bank Jakarta' });
    await expect(menu).toBeInViewport();
    const items = menu.getByRole('menuitemradio');
    await expect(items).toHaveCount(14);
    // "belum disimulasikan" is said once, over the 12, and read with each of them.
    const off = menu.getByRole('group', { name: 'Belum disimulasikan' });
    await expect(off).toBeVisible();
    await expect(menu.getByText(/belum disimulasikan/i)).toHaveCount(1);
    for (const [i, name] of OTHERS.entries()) {
      await expect(items.nth(i + 1)).toHaveText(name);
      await expect(items.nth(i + 1)).toHaveAttribute('aria-disabled', 'true');
      await expect(items.nth(i + 1)).toHaveAccessibleDescription('Belum disimulasikan');
    }
    await expect(off.getByRole('menuitemradio')).toHaveCount(12);
    await expect(items.last()).toHaveAttribute('aria-checked', 'true');
    await page.screenshot({ path: `test-results/station-menu-${vp.width}.png` });
    // Disabled: force the press past Playwright's actionability wait; nothing may happen.
    await items.nth(5).click({ force: true });
    await expect(menu).toBeVisible();
    await expect(page).toHaveURL(/#trains$/);
    await items.first().click();
    await expect(page.getByRole('heading', { level: 1, name: 'Semua stasiun' })).toBeVisible();
    await page.getByRole('button', { name: 'Stasiun: Semua stasiun' }).click();
    await page.getByRole('menuitemradio', { name: 'Bundaran HI Bank Jakarta' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Stasiun' })).toBeVisible();
  });

  test(`${vp.width}x${vp.height}: Semua stasiun shows the line, Bundaran HI live with KPIs and alerts`, async ({ page }) => {
    await page.setViewportSize(vp);
    await skipSplash(page);
    await setLang(page, 'en');
    await page.goto('/#network');
    await waitPopulated(page);
    const map = page.getByRole('list', { name: /^North–South line: 13 stations from Lebak Bulus to Bundaran HI Bank Jakarta$/ });
    const stops = map.getByRole('listitem');
    await expect(stops).toHaveCount(13);
    await expect(stops.first()).toHaveText('Lebak Bulus, not simulated yet');
    await expect(stops.last()).toHaveText('Bundaran HI Bank Jakarta, Simulated');
    const boxes = await stops.evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((r) => ({ x: r.x, y: r.y })));
    // Across the page on a wide screen, down it on a phone; south to north either way.
    if (vp.width < 600) expect(new Set(boxes.map((b) => Math.round(b.x))).size).toBe(1);
    else expect(new Set(boxes.map((b) => Math.round(b.y))).size).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width);
    const live = page.getByRole('region', { name: 'Bundaran HI Bank Jakarta station' });
    await expect(live.getByRole('region', { name: 'Key figures' })).toBeVisible();
    // On a phone Bundaran HI comes first, its KPIs in the first screen; the 13-stop list follows.
    if (vp.width < 600) {
      await expect(live.getByRole('region', { name: 'Key figures' })).toBeInViewport();
      expect((await live.boundingBox())!.y).toBeLessThan((await map.boundingBox())!.y);
    }
    await expect(page.getByRole('region', { name: 'Alerts' })).toBeVisible();
    await page.screenshot({ path: `test-results/network-${vp.width}.png`, fullPage: true });
    await map.getByRole('link', { name: /Bundaran HI/ }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Station' })).toBeVisible();
  });
}

test('Open 3D reuses one named tab (decision 133)', async ({ page, context }) => {
  await context.route('http://localhost:5174/**', (route) => route.fulfill({ contentType: 'text/html', body: '<title>viewer stub</title>' }));
  await skipSplash(page);
  await setLang(page, 'en');
  await page.goto('/');
  await waitPopulated(page);
  const link = page.getByRole('link', { name: 'Open 3D view' });
  await expect(link).toHaveAttribute('title', 'Opens in the 3D tab');
  const [viewer] = await Promise.all([page.waitForEvent('popup'), link.click()]);
  await viewer.waitForLoadState();
  await page.bringToFront();
  // The second press loads the viewer again in the same tab instead of opening another.
  await Promise.all([viewer.waitForEvent('framenavigated'), link.click()]);
  expect(context.pages()).toHaveLength(2);
});

for (const lang of ['id', 'en'] as const) {
  test(`${lang}: every rail label fits its cell, clear of the current-page bar`, async ({ page }) => {
    await skipSplash(page);
    await setLang(page, lang);
    for (const width of [1280, 700, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/#network');
      await waitPopulated(page);
      const out = await page.locator('.rail-item').evaluateAll((els) =>
        els.flatMap((el) => {
          const cell = el.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(el.querySelector('.rail-label')!);
          return Array.from(range.getClientRects())
            .filter((r) => r.left < cell.left + 3 || r.right > cell.right)
            .map(() => `${width}: ${el.textContent}`);
        }),
      );
      expect(out).toEqual([]);
    }
    await expect(page.getByRole('link', { name: lang === 'id' ? 'Semua stasiun' : 'All stations' })).toHaveAttribute('aria-current', 'page');
  });
}

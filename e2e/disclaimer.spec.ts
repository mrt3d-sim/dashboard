import { DISCLAIMER_EN, DISCLAIMER_ID, expect, expectDisclaimer, setLang, skipSplash, test, waitPopulated } from './helpers';

const VIEWPORTS = [
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
  { width: 720, height: 780 },
  { width: 390, height: 844 },
  { width: 360, height: 740 },
];

for (const vp of VIEWPORTS) {
  for (const lang of ['id', 'en'] as const) {
    test(`disclaimer visible without scrolling ${vp.width}x${vp.height} ${lang}`, async ({ page }) => {
      await page.setViewportSize(vp);
      await skipSplash(page);
      await setLang(page, lang);
      await page.goto('/');
      await waitPopulated(page);
      const footer = page.getByRole('contentinfo');
      await expectDisclaimer(footer, lang);
      // Decision 131: the bar is the bottom edge of the viewport, never between header and content.
      await expect(page.getByRole('banner').getByText(lang === 'id' ? DISCLAIMER_ID : DISCLAIMER_EN)).toHaveCount(0);
      const atBottom = async () => {
        const bar = (await footer.boundingBox())!;
        expect(bar.y + bar.height).toBeCloseTo(vp.height, 0);
        expect(bar.x).toBe(0);
      };
      await atBottom();
      // The page scrolls; the disclaimer never leaves the screen, and the end of the page clears it.
      await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
      expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
      await expectDisclaimer(footer, lang);
      await atBottom();
      const last = (await page.locator('main [data-area]').last().boundingBox())!;
      const bottomBar = vp.width < 600 ? (await page.getByRole('navigation').boundingBox())! : (await footer.boundingBox())!;
      expect(last.y + last.height).toBeLessThanOrEqual(bottomBar.y);
      if (vp.width < 600) {
        const bar = (await footer.boundingBox())!;
        expect(bottomBar.y + bottomBar.height).toBeCloseTo(bar.y, 0);
      }
      await page.screenshot({ path: `test-results/disclaimer-${vp.width}x${vp.height}-${lang}.png` });
    });
  }
}

for (const view of ['trains', 'facilities', 'incidents', 'controls', 'network']) {
  test(`disclaimer on every view: ${view}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await skipSplash(page);
    await page.goto(`/#${view}`);
    await waitPopulated(page);
    await expectDisclaimer(page.getByRole('contentinfo'), 'id');
  });
}

test('switching the language swaps the disclaimer line in place', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await skipSplash(page);
  await page.goto('/');
  await waitPopulated(page);
  const footer = page.getByRole('contentinfo');
  await expectDisclaimer(footer, 'id');
  await page.getByRole('button', { name: /^Menu/ }).click();
  await page.getByRole('button', { name: 'Bahasa: Bahasa Indonesia' }).click();
  await page.getByRole('menuitemradio', { name: 'English' }).click();
  await expectDisclaimer(footer, 'en');
});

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
    page.getByRole('button', { name: /^Stasiun:/ }),
  ];
  // Decision 132: the mark only, no product label.
  await expect(page.getByRole('banner').getByText('Dasbor')).toHaveCount(0);
  for (const t of targets) await expect(t).toBeInViewport({ ratio: 1 });
});

for (const [lang, name] of [['id', 'Bahasa: Bahasa Indonesia'], ['en', 'Language: English']] as const) {
  test(`language button: flag only, named in a tooltip on keyboard focus (${lang})`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await skipSplash(page);
    await setLang(page, lang);
    await page.goto('/');
    await waitPopulated(page);
    const button = page.getByRole('button', { name, exact: true });
    await expect(button.locator('svg.flag')).toBeVisible();
    await expect(button.locator('.tool-label')).toBeHidden();
    const tip = button.locator('.tip');
    await expect(tip).toBeHidden();
    await page.getByRole('button', { name: /^Stasiun:|^Station:/ }).focus();
    for (let i = 0; i < 20 && !(await button.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
    await expect(button).toBeFocused();
    await expect(tip).toHaveText(name);
    await expect(tip).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Enter');
    await expect(tip).toBeHidden();
    await expect(page.getByRole('menuitemradio', { name: 'Bahasa Indonesia' })).toHaveAttribute('lang', 'id');
    await expect(page.getByRole('menuitemradio', { name: 'English' })).toHaveAttribute('lang', 'en');
  });
}

const PHONE = { width: 390, height: 844 };
for (const vp of [{ width: 1280, height: 800 }, { width: 720, height: 780 }, PHONE]) {
  test(`menus open just below the header and clear of the disclaimer ${vp.width}x${vp.height}`, async ({ page }) => {
    await page.setViewportSize(vp);
    await skipSplash(page);
    await page.goto('/');
    await waitPopulated(page);
    const bar = (await page.locator('.disclaimer-bar').boundingBox())!;
    const head = (await page.locator('.head').boundingBox())!;
    for (const trigger of ['.station-chip', '.clock', '.mode-chip', '.bell', '.lang-button', '.theme-button', '.a11y-button', '.help-button']) {
      const inSheet = vp === PHONE && !['.station-chip', '.clock', '.mode-chip', '.a11y-button'].includes(trigger);
      if (inSheet) await page.locator('.header-toggle').click();
      await page.locator(inSheet ? `.header-sheet ${trigger}` : trigger).filter({ visible: true }).click();
      const menu = page.locator('.menu, .a11y-menu').filter({ visible: true });
      await expect(menu).toBeVisible();
      await menu.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
      const box = (await menu.boundingBox())!;
      expect(box.y, trigger).toBeGreaterThanOrEqual(head.y + head.height);
      if (!inSheet) expect(box.y, trigger).toBeLessThanOrEqual(head.y + head.height + 12);
      expect(box.y + box.height, trigger).toBeLessThanOrEqual(bar.y);
      expect(box.x, trigger).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, trigger).toBeLessThanOrEqual(vp.width);
      await page.keyboard.press('Escape');
      await expect(menu).toHaveCount(0);
      if (inSheet) await page.keyboard.press('Escape');
    }
  });
}

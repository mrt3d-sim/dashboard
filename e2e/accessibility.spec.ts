import type { Page } from '@playwright/test';
import { choose, DISCLAIMER_ID, expect, layoutFaults, skipSplash, test, waitPopulated } from './helpers';

const VIEWS = ['station', 'trains', 'facilities', 'incidents', 'controls', 'network'];
const SWITCHES = ['Kontras tinggi', 'Kurangi gerakan', 'Garis bawahi tautan', 'Penanda fokus tebal', 'Tampilan 3D sebagai teks'];

const kept = async (page: Page) => (await page.context().cookies()).find((c) => c.name === 'mrt3d_prefs')?.value;
const panel = (page: Page) => page.getByRole('dialog', { name: 'Aksesibilitas' });

test.beforeEach(({ page }) => skipSplash(page));

test('the panel by keyboard alone: every choice holds at once and after a reload, Escape gives the focus back', async ({ page }) => {
  await choose(page, 'theme=light&lang=id&announce=off');
  await page.goto('/');
  await waitPopulated(page);
  const html = page.locator('html');
  const button = page.getByRole('button', { name: 'Aksesibilitas' });
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(panel(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('radio', { name: 'Normal' })).toBeFocused();
  for (const size of ['19px', '22px']) {
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Space');
    await expect(html).toHaveCSS('font-size', size);
  }
  for (const name of SWITCHES) {
    await page.keyboard.press('Tab');
    const choice = page.getByRole('switch', { name });
    await expect(choice).toBeFocused();
    await page.keyboard.press('Space');
    await expect(choice).toBeChecked();
  }
  await expect(page.locator('body')).toHaveCSS('color', 'rgb(0, 0, 0)');
  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveCount(0);
  await expect(button).toBeFocused();
  await expect(button).toHaveCSS('outline-width', '4px');
  const all = 'theme=light&lang=id&announce=off&text=larger&contrast=more&motion=less&links=underline&focus=strong&view=text';
  expect(await kept(page)).toBe(all);

  // Theme and these choices live in one cookie and leave each other alone.
  await page.getByRole('button', { name: /^Tema/ }).click();
  await page.getByRole('menuitemradio', { name: 'Gelap' }).click();
  expect(await kept(page)).toBe(all.replace('light', 'dark'));

  // Painted first: with the app's script held back.
  await page.route('**/assets/*.js', (r) => r.abort());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(html).toHaveCSS('font-size', '22px');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(0, 0, 0)');
  await page.unroute('**/assets/*.js');

  await page.reload();
  await waitPopulated(page);
  await button.click();
  await page.getByRole('button', { name: 'Kembalikan semua' }).click();
  await expect(html).toHaveCSS('font-size', '16px');
  for (const name of SWITCHES) await expect(page.getByRole('switch', { name })).not.toBeChecked();
  expect(await kept(page)).toBe('theme=dark&lang=id&announce=off');
});

test('what the device asks for is on, says so, and stays on; it follows while the page is open', async ({ page }) => {
  await page.emulateMedia({ contrast: 'more', reducedMotion: 'reduce' });
  await page.goto('/');
  await waitPopulated(page);
  await page.getByRole('button', { name: 'Aksesibilitas' }).click();
  for (const name of SWITCHES.slice(0, 2)) {
    const choice = page.getByRole('switch', { name });
    await expect(choice).toBeChecked();
    await expect(choice).toHaveAccessibleDescription('Mengikuti pengaturan perangkat');
    await choice.press('Space');
    await expect(choice).toBeChecked();
  }
  await expect(page.locator('body')).toHaveCSS('color', 'rgb(0, 0, 0)');
  expect(await kept(page)).toBeUndefined();
  await page.emulateMedia({ contrast: 'no-preference', reducedMotion: 'no-preference' });
  for (const name of SWITCHES.slice(0, 2)) await expect(page.getByRole('switch', { name })).not.toBeChecked();
  await expect(page.locator('body')).not.toHaveCSS('color', 'rgb(0, 0, 0)');
});

test('less motion as a choice: the splash stands still and nothing moves for longer than a frame', async ({ page }) => {
  await choose(page, 'motion=less');
  await page.goto('/');
  await waitPopulated(page);
  await page.getByRole('button', { name: 'Aksesibilitas' }).click();
  const longest = await page.evaluate(() => Math.max(0, ...document.getAnimations().map((a) => Number(a.effect?.getComputedTiming().endTime ?? 0))));
  expect(longest).toBeLessThanOrEqual(17);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.switch-track')!, '::after').transitionDuration)).toBe('1e-05s');
});

for (const size of [{ width: 390, height: 844 }, { width: 320, height: 640 }]) {
  test(`${size.width} px: the panel opens from the menu, at the largest text too, and stays in view above the disclaimer`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto('/');
    await waitPopulated(page);
    const button = page.getByRole('button', { name: 'Aksesibilitas' });
    await page.getByRole('button', { name: /^Menu/ }).click();
    await button.click();
    await page.getByRole('radio', { name: 'Sangat besar' }).click();
    const bar = page.locator('.disclaimer-bar');
    for (const name of SWITCHES) {
      const choice = page.getByRole('switch', { name });
      await choice.click();
      await expect(choice).toBeChecked();
      await expect(choice).toBeInViewport({ ratio: 0.95 });
    }
    const last = page.getByText('Pilihan ini juga berlaku di beranda dan tampilan 3D.');
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport({ ratio: 0.95 });
    // The menu scrolls; the panel inside may be longer.
    const [sheet, disclaimer] = [(await page.locator('.header-tools').boundingBox())!, (await bar.boundingBox())!];
    expect(sheet.x).toBeGreaterThanOrEqual(0);
    expect(sheet.x + sheet.width).toBeLessThanOrEqual(size.width);
    expect(sheet.y + sheet.height).toBeLessThanOrEqual(disclaimer.y);
    expect(await layoutFaults(page)).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(panel(page)).toHaveCount(0);
    await expect(button).toBeFocused();
  });
}

for (const [width, height] of [[320, 640], [390, 844], [640, 400], [768, 1024], [1024, 768], [1280, 800], [1440, 900]] as const) {
  // 640x400 is 1280x800 at 200 % zoom.
  for (const text of width === 320 || width === 640 ? ['normal', 'large', 'larger'] : ['large', 'larger']) {
    test(`${width}x${height}, text ${text}: nothing is cut, covered or wider than the page, the disclaimer is whole`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await choose(page, `text=${text}`);
      await page.goto('/');
      await waitPopulated(page);
      for (const view of VIEWS) {
        await page.evaluate((v) => (location.hash = v), view);
        await expect(page.locator(`.grid[data-view=${view}]`)).toBeVisible();
        await expect.poll(() => layoutFaults(page), view).toEqual([]);
        await expect(page.getByRole('contentinfo').getByText(DISCLAIMER_ID, { exact: true })).toBeInViewport({ ratio: 1 });
      }
    });
  }
}

for (const [width, height, prefs] of [[320, 640, 'text=larger&focus=strong'], [640, 400, 'text=normal']] as const) {
  test(`${width}x${height}, ${prefs}: Tab reaches every control, each with its ring and not covered`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await choose(page, prefs);
    await page.goto('/');
    await waitPopulated(page);
    for (const view of VIEWS) {
      await page.evaluate((v) => (location.hash = v), view);
      await expect(page.locator(`.grid[data-view=${view}]`)).toBeVisible();
      const all = await page.evaluate(() => {
        (document.activeElement as HTMLElement | null)?.blur();
        const stops = Array.from(document.querySelectorAll<HTMLElement>('a[href], button, input, [tabindex="0"]')).filter(
          (el) => el.tabIndex >= 0 && !el.matches(':disabled') && el.checkVisibility({ visibilityProperty: true }),
        );
        stops.forEach((el, i) => el.setAttribute('data-stop', String(i)));
        return stops.map((el) => `${el.tagName} ${el.getAttribute('aria-label') ?? el.textContent}`);
      });
      expect(all.length).toBeGreaterThan(10);
      const reached = new Map<number, string>();
      for (let n = 0; n < all.length + 10 && reached.size < all.length; n++) {
        await page.keyboard.press('Tab');
        const [stop, fault] = await page.evaluate(() => {
          const el = document.activeElement as HTMLElement;
          const box = el.getBoundingClientRect();
          const middle = (from: number, to: number, end: number) => (Math.max(from, 0) + Math.min(to, end)) / 2;
          const top = document.elementFromPoint(middle(box.left, box.right, innerWidth), middle(box.top, box.bottom, innerHeight));
          const { outlineStyle, outlineWidth } = getComputedStyle(el);
          return [Number(el.dataset['stop'] ?? NaN), !el.contains(top) ? 'covered' : outlineStyle === 'none' || outlineWidth === '0px' ? 'no ring' : ''] as const;
        });
        // A time field has stops of its own inside; its button there has a ring of the browser.
        if (!Number.isNaN(stop) && reached.get(stop) !== '') reached.set(stop, fault);
      }
      expect(all.flatMap((name, i) => (reached.get(i) === '' ? [] : [`${name}: ${reached.get(i) ?? 'never reached'}`])), view).toEqual([]);
    }
  });
}

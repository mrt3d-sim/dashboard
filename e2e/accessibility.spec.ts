import type { Locator, Page } from '@playwright/test';
import { CHOICES, WORDS } from '../src/header/a11y.js';
import { choose, DISCLAIMER_ID, expect, layoutFaults, skipSplash, test, waitPopulated } from './helpers';

// The panel is one file in five apps (platform/design/a11y.js) and tested in web. Here is what this app does with it.
const words = WORDS.id;
const VIEWS = ['station', 'trains', 'facilities', 'incidents', 'controls', 'network'];
/** The last value of every choice there is. */
const ALL = Object.fromEntries(Object.entries(CHOICES).map(([name, values]) => [name, values.at(-1)!]));

const kept = async (page: Page) => (await page.context().cookies()).find((c) => c.name === 'mrt3d_prefs')?.value;
const marks = (page: Page) => page.evaluate(() => ({ ...document.documentElement.dataset }));
const button = (page: Page) => page.getByRole('button', { name: words.title });
const panel = (page: Page) => page.getByRole('dialog', { name: words.title });
const size = (page: Page, name: string) => panel(page).getByRole('radio', { name: words[name], exact: true });
const option = (page: Page, name: string) => panel(page).getByRole('switch', { name: words[name] });
const active = (target: Locator) => target.evaluate((el) => el === document.activeElement);

test.beforeEach(({ page }) => skipSplash(page));

test('the panel by keyboard alone: every choice holds at once and before the first paint of the next page, Escape gives the focus back', async ({ page }) => {
  await choose(page, 'theme=light&lang=id&rate=125');
  await page.goto('/');
  await waitPopulated(page);
  await button(page).focus();
  await page.keyboard.press('Enter');
  await expect(panel(page)).toBeFocused();
  const tabTo = async (target: Locator) => {
    for (let n = 0; n < 12 && !(await active(target)); n++) await page.keyboard.press('Tab');
    await expect(target).toBeFocused();
  };
  await tabTo(size(page, 'text_'));
  for (const px of ['19px', '22px']) {
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('html')).toHaveCSS('font-size', px);
  }
  for (const name of Object.keys(ALL).slice(1)) {
    await tabTo(option(page, name));
    await page.keyboard.press('Space');
  }
  expect(await marks(page)).toEqual({ theme: 'light', ...ALL });
  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveCount(0);
  await expect(button(page)).toBeFocused();
  await expect(button(page)).toHaveCSS('outline-width', '4px');
  // One cookie for all apps: the theme and these choices leave each other alone.
  const all = `theme=light&lang=id&rate=125&${new URLSearchParams(ALL)}`;
  expect(await kept(page)).toBe(all);
  await page.getByRole('button', { name: /^Tema/ }).click();
  await page.getByRole('menuitemradio', { name: 'Gelap' }).click();
  expect(await kept(page)).toBe(all.replace('light', 'dark'));

  // With the app's script held back only the head script can have marked the page.
  await page.route('**/assets/*.js', (r) => r.abort());
  await page.reload({ waitUntil: 'domcontentloaded' });
  expect(await marks(page)).toEqual({ theme: 'dark', ...ALL });
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(0, 0, 0)');
  await page.unroute('**/assets/*.js');

  await page.reload();
  await waitPopulated(page);
  await button(page).click();
  await panel(page).getByRole('button', { name: words.reset }).click();
  expect(await marks(page)).toEqual({ theme: 'dark' });
  expect(await kept(page)).toBe('theme=dark&lang=id');
});

test('less motion as a choice: nothing moves for longer than a frame', async ({ page }) => {
  await choose(page, 'motion=less');
  await page.goto('/');
  await waitPopulated(page);
  await button(page).click();
  const longest = await page.evaluate(() => Math.max(0, ...document.getAnimations().map((a) => Number(a.effect?.getComputedTiming().endTime ?? 0))));
  expect(longest).toBeLessThanOrEqual(17);
});

test('"Bacakan" says the view that is open: a row in one go, a duration in words, no control; Escape stops it before it closes the panel', async ({ page }) => {
  await page.addInitScript(() => {
    const said: string[] = [];
    const speak = (piece: SpeechSynthesisUtterance) => {
      said.push(piece.text);
      setTimeout(() => {
        piece.onstart?.(new Event('start') as SpeechSynthesisEvent);
        // It ends each piece at once, but goes on with the last one.
        if (!piece.text.startsWith('TS-03')) piece.onend?.(new Event('end') as SpeechSynthesisEvent);
      });
    };
    const voice = { lang: 'id-ID', name: 'Damayanti', localService: true, default: true };
    Object.defineProperty(window, 'speechSynthesis', { value: Object.assign(new EventTarget(), { getVoices: () => [voice], speak, cancel: () => {} }) });
    Object.assign(window, { said, SpeechSynthesisUtterance: function (this: { text: string }, text: string) { this.text = text; } });
  });
  await page.goto('/#trains');
  await waitPopulated(page);
  await button(page).click();
  await panel(page).getByRole('button', { name: words.start }).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(page.locator('[data-spoken]')).toContainText('TS-03');
  const said = await page.evaluate(() => (window as unknown as { said: string[] }).said);
  expect(said[0]).toBe('Kereta');
  expect(said).toEqual(expect.arrayContaining(['Kereta, Jalur, Status, Muatan, Jadwal berangkat, Terlambat', '7 menit 20 detik', expect.stringMatching(/^TS-10, Jalur 1, 06\.53\.50, 06\.53\.50/)]));
  // The table under the chart is there for a screen reader; "Lewati ke isi utama" and the ranges of the chart are controls;
  // the legend, the names of the rows and the note mean nothing without the chart.
  expect(said.filter((text) => /^Okupansi jalur per kereta|^Lewati|45 mnt|2 jam|^Aktual|^Orang di peron|^Blok = /.test(text))).toEqual([]);

  await button(page).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-spoken]')).toHaveCount(0);
  await expect(panel(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveCount(0);
});

for (const [width, height] of [[390, 844], [320, 640]] as const) {
  test(`${width} px: the button stands in the header beside the menu, the panel above the disclaimer, and larger letters chosen in it leave it open`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await waitPopulated(page);
    const [own, menu] = [(await button(page).boundingBox())!, (await page.getByRole('button', { name: /^Menu/ }).boundingBox())!];
    expect(Math.min(own.width, own.height)).toBeGreaterThanOrEqual(44);
    expect(own.y).toBeCloseTo(menu.y, 0);
    expect(own.x + own.width).toBeLessThanOrEqual(menu.x + 1);
    expect(menu.x + menu.width).toBeLessThanOrEqual(width);

    await button(page).click();
    await size(page, 'text_larger').check();
    await option(page, 'read').check();
    const bar = page.locator('.disclaimer-bar');
    for (const control of await panel(page).locator('input:visible, button:visible, a').all()) {
      await control.focus();
      const [box, head, disclaimer] = [(await control.boundingBox())!, (await page.locator('.head').boundingBox())!, (await bar.boundingBox())!];
      expect(box.y).toBeGreaterThanOrEqual(head.y + head.height);
      expect(box.y + box.height).toBeLessThanOrEqual(disclaimer.y);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    }
    // The chart draws its own letters: it has followed the size without a new page.
    await expect.poll(() => layoutFaults(page)).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(panel(page)).toHaveCount(0);
    await expect(button(page)).toBeFocused();
    // Without its tooltip.
    await button(page).blur();
    await expect.poll(() => layoutFaults(page)).toEqual([]);
  });
}

for (const [width, height] of [[320, 640], [390, 844], [640, 400], [768, 1024], [1024, 768], [1280, 800], [1440, 900]] as const) {
  // 640x400 is 1280x800 at 200 % zoom.
  for (const prefs of [...(width === 320 || width === 640 ? ['text=normal'] : []), 'text=large', 'text=larger', ...(width === 1024 || width === 1440 ? [] : ['read=easy', 'read=easy&text=larger'])]) {
    test(`${width}x${height}, ${prefs}: nothing is cut, covered or wider than the page, the disclaimer is whole`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await choose(page, prefs);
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

for (const [width, height, prefs] of [[320, 640, 'text=larger&focus=strong&read=easy'], [640, 400, 'text=normal']] as const) {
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

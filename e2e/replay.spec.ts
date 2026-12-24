import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { clockTime, expect, setLang, signIn, skipSplash, STREAM, test, waitPopulated } from './helpers';

// Live build: `?replay=` decides what the tab shows, and every link to the viewer says it.
const base = JSON.parse(readFileSync('public/mock/bhi-weekday-am-peak.ndjson', 'utf8').split('\n')[0]!);
const midday = JSON.stringify({ ...base, sim_time: '12:10:00', clock: { ...base.clock, mode: 'realtime' }, trains: [], recent_departures: [] });
const FIRST_S = (6 * 60 + 55) * 60;
const ROUND_S = 3301;

const now = () => Math.floor(Date.now() / 1000);
const seconds = (t: string) => t.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
/** The recording's clock for a `replay` value. */
const clockAt = (t0: number) => FIRST_S + ((((now() - t0) % ROUND_S) + ROUND_S) % ROUND_S);
const replayOf = (url: string) => new URL(url).searchParams.get('replay');
const chip = (page: Page) => page.locator('.mode-chip');
const viewer = (page: Page) => page.getByRole('link', { name: 'Buka tampilan 3D' });

async function expectClock(page: Page, t0: number): Promise<void> {
  expect(Math.abs(seconds(await clockTime(page)) - clockAt(t0))).toBeLessThanOrEqual(1);
}

/** Opens the app; the answer counts the streams it asked for. */
async function open(page: Page, path: string): Promise<{ streams: number }> {
  const seen = { streams: 0 };
  await skipSplash(page);
  await page.routeWebSocket(STREAM, (ws) => {
    seen.streams += 1;
    ws.send(midday);
  });
  await page.goto(path);
  await waitPopulated(page);
  return seen;
}

test.use({ viewport: { width: 1280, height: 800 } });

for (const query of ['', '?replay=off', '?replay=morning', '?replay=-5']) {
  test(`${query || 'no parameter'}: real time, said in the chip and in the links`, async ({ page }) => {
    const seen = await open(page, `/${query}`);
    await expect(chip(page)).toHaveText('Waktu nyata');
    expect(await clockTime(page)).toBe('12:10:00');
    await expect(viewer(page)).toHaveAttribute('href', /\/\?replay=off&theme=system&lang=id$/);
    expect(seen.streams).toBe(1);
    expect(new URL(page.url()).search).toBe(query);
  });
}

test('?replay=<t0>: the recording at that second with its history, no live stream, the address stays', async ({ page, context }) => {
  const t0 = now() - 1700;
  const seen = await open(page, `/?replay=${t0}#trains`);
  await expect(chip(page)).toHaveText('Rekaman jam sibuk');
  await expect(page.locator('body')).toBeFocused();
  await expectClock(page, t0);
  // Before this second: the escalator that failed at 07:05, and the departures.
  await expect(page.locator('[data-area=occupancy] .g-inc-lbl')).toContainText('Eskalator 2');
  await page.locator('[data-area=alerts]').getByRole('tab', { name: /^Semua/ }).click();
  await expect(page.locator('[data-area=alerts]').getByText('Eskalator 2, peron tidak beroperasi')).toHaveCount(1);
  await expect(page.locator('.toast')).toHaveCount(0);
  expect(seen.streams).toBe(0);
  expect(new URL(page.url()).search + new URL(page.url()).hash).toBe(`?replay=${t0}#trains`);

  const second = await context.newPage();
  await open(second, `/?replay=${t0}`);
  await expectClock(second, t0);
  await expectClock(page, t0);
});

test('the address bar follows the switch, a reload keeps it', async ({ page }) => {
  await open(page, '/?mockRate=1#controls');
  const panel = page.locator('[data-area=controls]');
  await panel.getByRole('button', { name: 'Lihat jam sibuk' }).click();
  await expect(chip(page)).toHaveText('Rekaman jam sibuk');
  const t0 = Number(replayOf(page.url()));
  expect(Math.abs(now() - t0)).toBeLessThanOrEqual(2);
  expect(new URL(page.url()).hash).toBe('#controls');
  await page.reload();
  await expect(chip(page)).toHaveText('Rekaman jam sibuk');
  await waitPopulated(page);
  await expectClock(page, t0);
  await panel.getByRole('button', { name: 'Lihat waktu nyata' }).click();
  await expect(chip(page)).toHaveText('Waktu nyata');
  expect(new URL(page.url()).search).toBe('?mockRate=1&replay=off');
  await page.reload();
  await expect(chip(page)).toHaveText('Waktu nyata');
});

test('links to the viewer carry the moment of the press: click, middle click, keyboard, one row in 3D', async ({ page, context }) => {
  await context.route('http://localhost:5174/**', (r) => r.fulfill({ contentType: 'text/html', body: '<title>3D</title>' }));
  await open(page, `/?replay=${now() - 100}#controls`);
  const panel = page.locator('[data-area=controls]');
  await panel.getByRole('button', { name: 'Jeda' }).click();
  await panel.getByLabel('Lompat ke waktu').fill('07:20');
  await panel.getByRole('button', { name: 'Lompat' }).click();
  // Held at 07:20: what the link says has to move with the wall clock.
  await page.waitForTimeout(2500);
  const press = [
    () => viewer(page).click(),
    () => viewer(page).click({ button: 'middle' }),
    () => viewer(page).press('ControlOrMeta+Enter'),
  ];
  for (const go of press) {
    const [tab] = await Promise.all([context.waitForEvent('page'), go()]);
    await tab.waitForURL(/5174/);
    expect(Math.abs(clockAt(Number(replayOf(tab.url()))) - seconds('07:20:00'))).toBeLessThanOrEqual(1);
    await tab.close();
  }

  await panel.getByRole('button', { name: 'Insiden', exact: true }).click();
  await panel.getByRole('radio', { name: '10×' }).click();
  const show = page.locator('[data-area=alerts]').getByRole('link', { name: /^Lihat di 3D: Eskalator 2, peron/ });
  await expect(show).toBeVisible();
  const [tab] = await Promise.all([context.waitForEvent('page'), show.click()]);
  await tab.waitForURL(/5174/);
  expect(new URL(tab.url()).searchParams.get('focus')).toBe('ESC-P2');
  const there = clockAt(Number(replayOf(tab.url())));
  expect(Math.abs(there - seconds(await clockTime(page)))).toBeLessThanOrEqual(15);
  expect(there).toBeGreaterThanOrEqual(seconds('07:05:00'));
});

// A tablet's tools are 44 px wide each.
for (const [touch, widths] of [[false, [360, 390, 600, 719, 720, 999, 1000, 1280]], [true, [744, 768, 1000]]] as const) {
  test.describe(touch ? 'touch' : 'mouse', () => {
    test.use({ hasTouch: touch, isMobile: touch });
    for (const width of widths) {
      for (const lang of ['id', 'en'] as const) {
        test(`${width} px: every mode is whole inside its chip (${lang})`, async ({ page }) => {
          await page.setViewportSize({ width, height: 780 });
          await setLang(page, lang);
          const t = JSON.parse(readFileSync(`src/i18n/${lang}.json`, 'utf8')) as Record<string, string>;
          const words = [t['mode.realtime']!, t['mode.recording']!, t['mode.paused']!, t['mode.connecting']!, t['mode.disconnected']!, t['mode.simulated']!.replace('{n}', '60')];
          for (const login of [null, 'owner'] as const) {
            if (login) await signIn(page, login);
            await page.goto('about:blank');
            await open(page, '/');
            await expect(chip(page)).toHaveText(words[0]!);
            for (const word of words) {
              const fit = await chip(page).evaluate((el, text) => {
                el.querySelector('.mode-label')!.textContent = text;
                const range = document.createRange();
                range.selectNodeContents(el.querySelector('.mode-label')!);
                const [word, box] = [range.getBoundingClientRect(), el.getBoundingClientRect()];
                const head = document.querySelector('.header')!;
                const brand = document.querySelector('.brand')!;
                return {
                  inside: word.left >= box.left && word.right <= box.right && word.top >= box.top && word.bottom <= box.bottom,
                  header: head.scrollWidth <= head.clientWidth,
                  brand: brand.scrollWidth <= brand.clientWidth,
                };
              }, word);
              expect(fit, `${word} ${login}`).toEqual({ inside: true, header: true, brand: true });
            }
          }
        });
      }
    }
  });
}

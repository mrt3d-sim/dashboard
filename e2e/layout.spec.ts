import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { expect, setLang, signIn, skipSplash, STREAM, test, waitPopulated } from './helpers';

// Live build (no mock banner, controls enabled) with one active incident: the demo's clear step.
test.use({ viewport: { width: 1280, height: 800 } });
test.beforeEach(({ page }) => signIn(page, 'operator'));

const first = readFileSync('public/mock/bhi-weekday-am-peak.ndjson', 'utf8').split('\n')[0]!;
const base = JSON.parse(first);
const snapshot = JSON.stringify({
  ...base,
  clock: { ...base.clock, mode: 'simulated' },
  facilities: base.facilities.map((f: { id: string }) => (f.id === 'ESC-P2' ? { ...f, status: 'out_of_service' } : f)),
  incidents: [{ id: 'inc-0001', type: 'facility_out_of_service', facility_id: 'ESC-P2', started_at: '06:50:00' }],
  alerts: [
    {
      id: 'alr-0001',
      key: 'alert.facility_out_of_service',
      params: { facility_id: 'ESC-P2' },
      severity: 'warning',
      subject: { kind: 'facility', id: 'ESC-P2' },
      raised_at: '06:50:00',
      incident_id: 'inc-0001',
    },
  ],
});

/** Opens a view of the live build; the returned function drops the stream and refuses the next ones. */
async function open(page: Page, lang: 'id' | 'en', view = ''): Promise<() => Promise<void>> {
  await skipSplash(page);
  await setLang(page, lang);
  let drop: (() => Promise<void>) | null = null;
  let down = false;
  await page.routeWebSocket(STREAM, (ws) => {
    if (down) return void ws.close();
    drop = () => ws.close();
    ws.send(snapshot);
  });
  await page.goto(`/${view}`);
  await waitPopulated(page);
  return async () => {
    down = true;
    await drop!();
  };
}

for (const lang of ['id', 'en'] as const) {
  test(`1280x800 ${lang}: headway table fits without clipping or wrapping`, async ({ page }) => {
    await open(page, lang);
    const geo = await page.locator('[data-area=headway] .panel-body').evaluate((body) => {
      const table = body.querySelector('table')!;
      // One 18 px line plus padding; a second line makes the cell 48 px.
      const wrapped = Array.from(table.querySelectorAll('th, td'))
        .filter((c) => c.clientHeight > 40)
        .map((c) => c.textContent);
      return { scrollW: body.scrollWidth, clientW: body.clientWidth, wrapped };
    });
    expect(geo.scrollW).toBeLessThanOrEqual(geo.clientW);
    expect(geo.wrapped).toEqual([]);
  });

  test(`1280x800 ${lang}: the overview puts KPIs, chart and alerts above the fold`, async ({ page }) => {
    await open(page, lang);
    await page.screenshot({ path: `test-results/layout-1280x800-${lang}.png` });
    for (const sel of ['.kpis', '[data-area=occupancy]', '[data-area=alerts]']) await expect(page.locator(sel)).toBeInViewport({ ratio: 1 });
  });

  test(`1280x800 ${lang}: controls view shows every control and the active incident without scrolling`, async ({ page }) => {
    await open(page, lang);
    await page.getByRole('link', { name: lang === 'id' ? 'Kontrol' : 'Controls', exact: true }).click();
    const panel = page.locator('[data-area=controls]');
    await expect(panel).toBeInViewport({ ratio: 1 });
    await expect(page.locator('[data-area=alerts]').getByRole('button', { name: /^(Hapus insiden|Clear incident): / })).toBeInViewport({ ratio: 1 });
  });
}

test('an alert opens the row of its cause and offers the 3D view; bell and Insiden show the same count', async ({ page }) => {
  await open(page, 'id');
  for (const badge of ['.bell .bell-count', '.rail .bell-count']) await expect(page.locator(badge)).toHaveText('1');
  const alerts = page.locator('[data-area=alerts]');
  const in3D = page.getByRole('link', { name: 'Lihat di 3D: Eskalator 2, peron (tab 3D)' });
  await expect(in3D).toHaveAttribute('target', 'mrt3d-viewer');
  await expect(in3D).toHaveAttribute('href', /\/\?focus=ESC-P2&replay=off&theme=system&lang=id$/);
  await alerts.getByRole('link', { name: 'Eskalator 2, peron tidak beroperasi', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Fasilitas' })).toBeVisible();
  const row = page.getByRole('row', { name: /Eskalator 2 Peron Tidak beroperasi/ });
  await expect(row).toBeFocused();
  await expect(row).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Tab');
  await expect(page.getByRole('table').getByRole('link', { name: /^Lihat di 3D: Eskalator 2/ })).toBeFocused();
});

test('the facility list: a link opens a closed group, and the focus goes with a row that moves to the top and back', async ({ page }) => {
  await skipSplash(page);
  await setLang(page, 'id');
  let send!: (message: object) => void;
  await page.routeWebSocket(STREAM, (ws) => {
    send = (m) => ws.send(JSON.stringify(m));
    send(base);
  });
  await page.goto('/#facilities');
  await waitPopulated(page);
  const row = page.locator('[data-area=facilities] tbody tr[id="facilities/ESC-P2"]');
  const top = page.locator('.facility-table tbody tr').nth(1);
  await expect(row).toHaveCount(0);
  await page.evaluate(() => (location.hash = '#facilities/ESC-P2'));
  await expect(row).toBeFocused();
  await expect(row).toBeInViewport({ ratio: 1 });
  const { station_id, sim_time, emitted_at } = base;
  const status = (n: number, status: string) => send({ type: 'delta', seq: base.seq + n, station_id, sim_time, emitted_at, facilities: [{ id: 'ESC-P2', status }] });
  status(1, 'out_of_service');
  await expect(top).toHaveAttribute('id', 'facilities/ESC-P2');
  await expect(row).toBeFocused();
  await expect(row).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Tab');
  const link = page.getByRole('table').getByRole('link', { name: /^Lihat di 3D: Eskalator 2/ });
  await expect(link).toBeFocused();
  status(2, 'in_service');
  await expect(top).not.toHaveAttribute('id', 'facilities/ESC-P2');
  await expect(link).toBeFocused();
});

/** Every control command the page sends, as its path; the api accepts them all. */
async function commands(page: Page): Promise<string[]> {
  const sent: string[] = [];
  await page.route('**/api/v1/control/**', (r) => {
    sent.push(new URL(r.request().url()).pathname.replace('/api/v1/control/', ''));
    return r.fulfill({ json: {}, headers: { 'access-control-allow-origin': new URL(page.url()).origin, 'access-control-allow-credentials': 'true' } });
  });
  return sent;
}
/** Past the window in which a second press counts as a double click (CONFIRM_GAP_MS). */
const GAP_MS = 700;

for (const size of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`${size.width} px: with an incident active jump, day type and real time take a second press in the same place`, async ({ page }) => {
    await page.setViewportSize(size);
    const sent = await commands(page);
    await open(page, 'id', '#controls');
    const panel = page.locator('[data-area=controls]');
    for (const [name, role, path] of [['Lompat', 'button', 'jump'], ['Akhir pekan/libur', 'radio', 'day-type'], ['Kembali ke waktu nyata', 'button', 'realtime']] as const) {
      sent.length = 0;
      const idle = panel.getByRole(role, { name, exact: true });
      const armed = panel.getByRole(role, { name: `Tekan lagi: ${name}` });
      const at = (await idle.boundingBox())!;
      const height = (await panel.boundingBox())!.height;
      await idle.dblclick();
      await expect(armed).toBeVisible();
      await expect(panel.getByText('akan menghapus insiden aktif.')).toBeInViewport({ ratio: 1 });
      expect(await armed.boundingBox()).toEqual(at);
      expect((await panel.boundingBox())!.height, 'nothing moves').toBe(height);
      expect(sent, 'a double click sends nothing').toEqual([]);
      await page.keyboard.press('Escape');
      await expect(idle).toBeVisible();
      await idle.click();
      await page.waitForTimeout(GAP_MS);
      await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
      await expect.poll(() => sent).toEqual([path]);
    }
  });
}

test('Enter held down asks once and does not confirm; in the clock popover Esc calls it off first', async ({ page }) => {
  const sent = await commands(page);
  await open(page, 'id');
  await page.locator('.clock').click();
  const pop = page.getByRole('dialog', { name: 'Simulasi 1×' });
  const back = pop.getByRole('button', { name: /Kembali ke waktu nyata$/ });
  await back.focus();
  await page.keyboard.down('Enter');
  await page.waitForTimeout(GAP_MS);
  for (let i = 0; i < 5; i++) await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(back).toHaveAccessibleName('Tekan lagi: Kembali ke waktu nyata');
  expect(sent).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(back).toHaveAccessibleName('Kembali ke waktu nyata');
  await expect(back).toBeFocused();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(GAP_MS);
  await page.keyboard.press('Enter');
  await expect.poll(() => sent).toEqual(['realtime']);
});

for (const size of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  test(`${size.width} px: single-key shortcuts switch off in Bantuan and stay off after a reload`, async ({ page }) => {
    await page.setViewportSize(size);
    const sent = await commands(page);
    await open(page, 'id');
    const openHelp = async () => {
      if (size.width < 600) await page.getByRole('button', { name: /^Menu/ }).click();
      await page.getByRole('button', { name: 'Bantuan' }).click();
    };
    const toggle = page.getByRole('switch', { name: 'Pintasan satu tombol' });
    await openHelp();
    await toggle.click();
    await expect(toggle).not.toBeChecked();
    await page.reload();
    await waitPopulated(page);
    await expect(page.locator('[aria-keyshortcuts]')).toHaveCount(0);
    for (const key of ['p', '3']) await page.keyboard.press(key);
    await expect(page.getByRole('heading', { level: 1, name: 'Stasiun' })).toBeVisible();
    expect(sent).toEqual([]);
    await openHelp();
    // The tour's button comes first.
    for (let n = 0; n < 2; n++) await page.keyboard.press('Tab');
    await expect(toggle).toBeFocused();
    await page.keyboard.press('Space');
    await expect(toggle).toBeChecked();
    await page.keyboard.press('3');
    await expect(page.getByRole('heading', { level: 1, name: 'Kereta' })).toBeVisible();
  });
}

test('P pauses on any view but not while typing; a failure stays until it is closed', async ({ page }) => {
  const sent: string[] = [];
  await page.route('**/api/v1/control/**', (r) => {
    sent.push(new URL(r.request().url()).pathname);
    return r.abort();
  });
  await open(page, 'id', '#incidents');
  await page.getByLabel('Menit').press('p');
  expect(sent).toEqual([]);
  await page.getByRole('link', { name: 'Kontrol', exact: true }).click();
  await page.locator('h1').click();
  await page.evaluate(() => scrollTo(0, 400));
  await page.keyboard.press('p');
  const result = page.locator('.page-head .control-result');
  await expect(result).toContainText('Simulator tidak terjangkau');
  expect(sent).toEqual(['/api/v1/control/pause']);
  await expect(result).toBeInViewport({ ratio: 1 });
  await page.getByRole('button', { name: 'Bantuan' }).click();
  await expect(page.getByRole('dialog', { name: 'Bantuan' })).toContainText('Jeda atau lanjutkan simulasi');
  await page.keyboard.press('Escape');
  await result.getByRole('button', { name: 'Tutup' }).click();
  await expect(result).not.toContainText('Simulator tidak terjangkau');
});

test('a lost connection turns the controls off and says why', async ({ page }) => {
  const drop = await open(page, 'id', '#controls');
  const fields = page.locator('[data-area=controls]').locator('button, input');
  await expect(fields.first()).toBeEnabled();
  await drop();
  await expect(page.locator('[data-area=controls] .off-note')).toContainText('Koneksi ke simulator terputus');
  for (const el of await fields.all()) await expect(el).toBeDisabled();
});

const NEW_TIME = (seq: number) => JSON.stringify({ type: 'delta', seq, station_id: base.station_id, sim_time: '06:55:30', emitted_at: base.emitted_at });

/** Every option stands clear of the header and of the bars at the bottom, and is drawn over what is behind it. */
async function listInTheClear(page: Page): Promise<{ up: boolean; rows: number }> {
  const list = page.getByRole('listbox', { name: 'Fasilitas' });
  await expect(list).toBeVisible();
  const at = await list.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const button = el.parentElement!.querySelector('button')!.getBoundingClientRect();
    const bars = Array.from(document.querySelectorAll('.disclaimer-fixed, .rail')).map((b) => b.getBoundingClientRect()).filter((b) => b.width > b.height);
    const covered = [box.top + 2, box.bottom - 2].some((y) => !el.contains(document.elementFromPoint(box.left + box.width / 2, y)));
    return {
      covered,
      up: box.bottom <= button.top,
      overlap: box.top < document.querySelector('.head')!.getBoundingClientRect().bottom || bars.some((b) => box.bottom > b.top),
      sameWidth: Math.abs(box.width - button.width) < 1,
      rows: box.height / el.querySelector('[role=option]')!.getBoundingClientRect().height,
    };
  });
  expect(at).toMatchObject({ covered: false, overlap: false, sameWidth: true });
  return at;
}

for (const size of [{ width: 1440, height: 900 }, { width: 720, height: 780 }, { width: 390, height: 844 }]) {
  test(`the facility list opens where there is room, ${size.width} px`, async ({ page }) => {
    await page.setViewportSize(size);
    await open(page, 'id', '#controls');
    const box = page.getByRole('combobox', { name: 'Fasilitas' });
    const place = (edge: 'top' | 'bottom') =>
      box.evaluate((el, at) => {
        document.querySelector('main')!.style.paddingBlock = '900px';
        const r = el.getBoundingClientRect();
        scrollBy(0, at === 'top' ? r.top - 80 : r.bottom - innerHeight + 110);
      }, edge);
    await place('top');
    await box.click();
    expect(await listInTheClear(page)).toMatchObject({ up: false });
    await page.keyboard.press('Escape');
    await place('bottom');
    await box.click();
    const { up, rows } = await listInTheClear(page);
    expect(up).toBe(true);
    expect(rows).toBeLessThanOrEqual(8);
  });
}

test('the facility list: one popover at a time, the stream does not disturb it, keys choose', async ({ page }) => {
  let send: (m: string) => void = () => {};
  await open(page, 'id', '#controls');
  await page.routeWebSocket(STREAM, (ws) => {
    send = (m) => ws.send(m);
    send(JSON.stringify({ ...base, clock: { ...base.clock, mode: 'simulated' } }));
  });
  await page.reload();
  const box = page.getByRole('combobox', { name: 'Fasilitas' });
  await page.locator('.lang-button').click();
  await expect(page.getByRole('menu')).toBeVisible();
  await box.click();
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.keyboard.press('Home');
  const active = () => box.evaluate((el) => document.getElementById(el.getAttribute('aria-activedescendant')!)?.textContent);
  expect(await active()).toBe('Eskalator 1, concourse');
  await page.keyboard.type('lift');
  expect(await active()).toBe('Lift 2, concourse');
  send(NEW_TIME((base.seq as number) + 1));
  await expect(page.locator('.clock-sim')).toHaveText(/30 WIB$/);
  expect(await active()).toBe('Lift 2, concourse');
  await page.locator('.theme-button').click();
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(page.getByRole('menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(box).toHaveText('Eskalator 2, peron');
  await box.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(box).toHaveText('Tangga 1, peron');
  await expect(box).toBeFocused();
});

test('1 to 6 open the views in rail order and close an open popover, but not from the speed control', async ({ page }) => {
  await open(page, 'id', '#controls');
  await page.getByRole('radio', { name: '10×' }).focus();
  await page.keyboard.press('1');
  await expect(page.getByRole('heading', { level: 1, name: 'Kontrol' })).toBeVisible();
  await page.getByRole('button', { name: 'Bantuan' }).click();
  await expect(page.getByRole('dialog', { name: 'Bantuan' }).locator('kbd', { hasText: '1–6' })).toBeVisible();
  await page.keyboard.press('3');
  await expect(page.getByRole('heading', { level: 1, name: 'Kereta' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // Decision 139: 1 is Semua stasiun, 2 to 6 Stasiun to Kontrol.
  const want = ['Semua stasiun', 'Stasiun', 'Kereta', 'Fasilitas', 'Insiden', 'Kontrol'];
  for (const [i, name] of want.entries()) {
    await page.locator('h1').click();
    await page.keyboard.press(String(i + 1));
    await expect(page.getByRole('heading', { level: 1, name, exact: true })).toBeVisible();
  }
  await expect(page.getByRole('link', { name: 'Semua stasiun' })).toHaveAttribute('title', 'Semua stasiun (1)');
});

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('a failed command is not left under the bottom bar', async ({ page }) => {
    await page.route('**/api/v1/control/**', (r) => r.abort());
    await open(page, 'id', '#controls');
    const send = page.getByRole('button', { name: /^Tunda/ });
    // The button just above the bar, so its result would land behind it.
    await send.evaluate((el) => scrollBy(0, el.getBoundingClientRect().bottom - (innerHeight - 70)));
    await send.click();
    const result = page.locator('[data-area=controls] .control-result[data-failed]');
    await expect(result).toBeVisible();
    const bar = (await page.getByRole('navigation', { name: 'Navigasi' }).boundingBox())!;
    await expect.poll(async () => { const b = (await result.boundingBox())!; return b.y + b.height; }).toBeLessThanOrEqual(bar.y);
  });

  for (const lang of ['id', 'en'] as const) {
    for (const view of ['#station', '#trains', '#facilities', '#facilities/ESC-P2', '#incidents', '#controls']) {
      test(`390 px ${lang} ${view}: no sideways scroll, every target is 44 px`, async ({ page }) => {
        await open(page, lang, view);
        const tabs = page.locator('[data-area=details] [role=tab]');
        for (let i = 0; i < Math.max(1, await tabs.count()); i++) {
          if (i > 0) await tabs.nth(i).click();
          expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
          const small = await page.locator(':is(header, main, nav) :is(a[href], button, input, [role=radio])').evaluateAll((els) =>
            els
              .filter((el) => el.checkVisibility())
              .map((el) => ({ name: el.getAttribute('aria-label') ?? el.textContent, w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height }))
              .filter((b) => b.w < 43.5 || b.h < 43.5),
          );
          expect(small).toEqual([]);
        }
      });
    }
  }
});

const alert = (n: number, over: object) => ({ id: `alr-100${n}`, severity: 'warning', raised_at: `06:5${n}:00`, ...over });
const outage = (n: number, facility_id: string) =>
  alert(n, { key: 'alert.facility_out_of_service', params: { facility_id }, subject: { kind: 'facility', id: facility_id }, incident_id: `inc-100${n}` });
const crowded = (n: number, track: string) => alert(n, { key: 'alert.platform_crowded', params: { track }, subject: { kind: 'platform', id: track } });

/** A live page without alerts; the returned function sends it alerts as the next delta. */
async function quietPage(page: Page, view: string): Promise<(...alerts: object[]) => void> {
  await skipSplash(page);
  await setLang(page, 'id');
  let send: (message: string) => void;
  let seq = base.seq as number;
  await page.routeWebSocket(STREAM, (ws) => {
    send = (m) => ws.send(m);
    send(JSON.stringify({ ...base, clock: { ...base.clock, mode: 'simulated' }, alerts: [], incidents: [] }));
  });
  await page.goto(`/${view}`);
  await waitPopulated(page);
  const { station_id, sim_time, emitted_at } = base;
  return (...alerts) => send(JSON.stringify({ type: 'delta', seq: ++seq, station_id, sim_time, emitted_at, alerts }));
}

test('a warning toast outlives six seconds and goes when its alert is cleared', async ({ page }) => {
  const send = await quietPage(page, '#trains');
  const toast = page.locator('.toast');
  send(outage(1, 'ESC-P2'));
  await expect(toast).toContainText('Eskalator 2, peron tidak beroperasi');
  await page.waitForTimeout(7000);
  await expect(toast).toBeVisible();
  send({ ...outage(1, 'ESC-P2'), cleared_at: '06:59:00' });
  await expect(toast).toHaveCount(0);

  send(outage(2, 'ESC-P2'));
  await toast.getByRole('link', { name: /^Lihat: Eskalator 2/ }).press('Enter');
  await expect(page.getByRole('row', { name: /Eskalator 2 Peron/ })).toBeFocused();
  await expect(toast).toHaveCount(0);
});

for (const view of ['#station', '#controls']) {
  test(`larger text set in the browser itself: a new alert is still seen in the first screen (${view})`, async ({ page }) => {
    const browser = await page.context().newCDPSession(page);
    await browser.send('Page.setFontSizes', { fontSizes: { standard: 24 } });
    const send = await quietPage(page, view);
    await expect(page.locator('html')).toHaveCSS('font-size', '24px');
    send(outage(1, 'ESC-P2'));
    await expect(page.locator('.toast')).toBeInViewport({ ratio: 1 });
  });
}

for (const [width, height, max] of [[390, 844, 2], [1280, 800, 3], [1440, 900, 3]] as const) {
  test(`${width}x${height}: standing toasts leave disclaimer, bottom bar and the clear buttons free`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const send = await quietPage(page, '#trains');
    const stack = page.locator('.toast-stack');
    const shown = page.locator('.toast:visible');
    const shot = (n: number) => page.screenshot({ path: `test-results/toasts-${n}-${width}x${height}.png`, animations: 'disabled' });
    send(outage(1, 'ESC-P2'));
    await expect(shown).toHaveCount(1);
    await shot(1);
    send(crowded(2, '1'));
    await expect(shown).toHaveCount(2);
    await shot(2);
    send(outage(3, 'LFT-1'), outage(4, 'STR-P1'), crowded(5, '2'));
    await expect(shown).toHaveCount(max);
    await expect(page.locator('.bell .bell-count')).toHaveText('5');

    for (const view of ['station', 'trains', 'facilities', 'incidents', 'controls', 'network']) {
      await page.evaluate((v) => (location.hash = v), view);
      await expect(page.locator(`.grid[data-view=${view}]`)).toBeVisible();
      await page.evaluate(() => scrollTo(0, 0));
      const disclaimer = (await page.getByRole('contentinfo').boundingBox())!;
      expect(disclaimer.y + disclaimer.height).toBeCloseTo(height, 0);
      if (await stack.isVisible()) {
        const box = (await stack.boundingBox())!;
        // At scroll 0 the stack keeps to the lower half: header, view title and the top of the content stay free.
        const pageHead = (await page.locator('.page-head').boundingBox())!;
        expect(box.y).toBeGreaterThan(pageHead.y + pageHead.height);
        expect(box.y).toBeGreaterThanOrEqual(height / 2 - 1);
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        const bar = width < 600 ? (await page.getByRole('navigation', { name: 'Navigasi' }).boundingBox())!.y : disclaimer.y;
        expect(box.y + box.height).toBeLessThan(bar);
      }
      const clear = page.locator('main').getByRole('button', { name: /^Hapus insiden: / });
      await expect(clear).toHaveCount(3);
      for (const button of await clear.all()) {
        const covered = await button.evaluate((el) => {
          el.scrollIntoView({ block: 'nearest' });
          const { left, right, top, bottom } = el.getBoundingClientRect();
          const [x, y] = [(left + right) / 2, (top + bottom) / 2];
          return [[x, top + 2], [x, bottom - 2], [left + 2, y], [right - 2, y]]
            .map(([px, py]) => document.elementFromPoint(px!, py!))
            .filter((hit) => !el.contains(hit))
            .map((hit) => hit?.outerHTML.slice(0, 80));
        });
        expect(covered, `${view}: ${await button.getAttribute('aria-label')}`).toEqual([]);
      }
    }
    if (width < 600) await page.getByRole('button', { name: /^Menu/ }).click();
    await page.locator('.bell').filter({ visible: true }).click();
    await expect(page.getByRole('dialog', { name: 'Peringatan' }).getByRole('button', { name: /^Hapus insiden: / })).toHaveCount(3);
    await page.getByRole('dialog', { name: 'Peringatan' }).getByRole('button', { name: /^Hapus insiden: / }).last().click({ trial: true });
  });
}

import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { choose, clockTime, expect, layoutFaults, setLang, signIn, skipSplash, STREAM, test, waitPopulated } from './helpers';

// Live build against e2e/fake-auth.ts: who may do what (DASH-17), and the recording for everybody (decision 232).
const base = JSON.parse(readFileSync('public/mock/bhi-weekday-am-peak.ndjson', 'utf8').split('\n')[0]!);
const snapshot = JSON.stringify({
  ...base,
  clock: { ...base.clock, mode: 'simulated' },
  incidents: [{ id: 'inc-0001', type: 'facility_out_of_service', facility_id: 'LFT-1', started_at: '06:50:00' }],
  alerts: [{ id: 'alr-0001', key: 'alert.facility_out_of_service', params: { facility_id: 'LFT-1' }, severity: 'warning', subject: { kind: 'facility', id: 'LFT-1' }, raised_at: '06:50:00', incident_id: 'inc-0001' }],
});

const VIEWPORTS = [
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
  { width: 390, height: 844 },
];

/** Opens a view; `streams` counts the sockets, `sent` holds every request to auth and the api. */
async function open(page: Page, { lang = 'id', view = '#controls', offline = false }: { lang?: 'id' | 'en'; view?: string; offline?: boolean } = {}) {
  const seen = { sent: [] as string[], streams: 0, recordings: 0 };
  page.on('request', (r) => {
    const { pathname } = new URL(r.url());
    if (pathname.startsWith('/v1/') || pathname.startsWith('/api/')) seen.sent.push(`${r.method()} ${pathname}`);
    if (pathname.endsWith('.ndjson')) seen.recordings += 1;
  });
  await skipSplash(page);
  await setLang(page, lang);
  if (!offline) {
    await page.routeWebSocket(STREAM, (ws) => {
      seen.streams += 1;
      ws.send(snapshot);
    });
  }
  // A second visit to the same address would only be a hash change.
  await page.goto('about:blank');
  await page.goto(`/${view}`);
  if (!offline) await waitPopulated(page);
  return seen;
}

const OWNER = 'Orang Contoh Dengan Nama Yang Sangat Panjang Sekali';
const panel = (page: Page) => page.locator('[data-area=controls]');
/** The header's tools stand behind the menu button on a phone. */
async function tools(page: Page) {
  if (page.viewportSize()!.width >= 600) return page.locator('.header-tools');
  await page.getByRole('button', { name: /^Menu/ }).click();
  return page.locator('.header-sheet');
}
/** The account menu, last in the header; a phone has it in the menu. */
async function openAccount(page: Page, name: string) {
  const header = await tools(page);
  await header.getByRole('button', { name, exact: true }).click();
  return page.getByRole('menu', { name, exact: true });
}
async function fits(page: Page): Promise<void> {
  const fit = await page.evaluate(() => {
    const band = document.querySelector('.header')!;
    const cut = Array.from(document.querySelectorAll('.header :is(.header-control, .sign-in, .menu-item)')).filter((el) => {
      if (!el.checkVisibility()) return false;
      const r = el.getBoundingClientRect();
      return r.left < 0 || r.right > innerWidth || r.width < 30;
    });
    return { band: band.scrollWidth <= band.clientWidth, page: document.documentElement.scrollWidth <= innerWidth, cut: cut.length };
  });
  expect(fit).toEqual({ band: true, page: true, cut: 0 });
}
async function clean(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  // Known exceptions: the clock's name has no seconds (src/header/Clock.tsx); the account's has the name in place of its initials; a name with its count reads "Insiden, 1 …", not "1 Insiden".
  const known = /class="(header-control (clock|bell|account-button)|rail-item)"/;
  expect(violations.filter((v) => !(v.id === 'label-content-name-mismatch' && v.nodes.every((n) => known.test(n.html))))).toEqual([]);
}

for (const vp of VIEWPORTS) {
  test.describe(`${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp });

    test('a visitor reads why, signs in, and is back on the same view with the live controls', async ({ page }) => {
      const seen = await open(page);
      await expect(panel(page)).toContainText('Kontrol langsung hanya untuk yang sudah masuk');
      await expect(panel(page).locator('input, [role=combobox]')).toHaveCount(0);
      await expect(page.getByRole('button', { name: /^Hapus insiden/ })).toHaveCount(0);
      const header = await tools(page);
      await header.getByRole('link', { name: 'Masuk' }).click();
      await expect(panel(page).getByRole('button', { name: 'Matikan fasilitas' })).toBeEnabled();
      await expect(page).toHaveURL(/\/#controls$/);
      await panel(page).getByRole('button', { name: 'Jeda' }).click();
      await expect(panel(page).getByText('Diterima')).toBeVisible();
      expect(seen.sent.filter((r) => r.includes('control'))).toEqual(['POST /api/v1/control/pause']);
      const menu = await openAccount(page, 'Akun: Operator One');
      await expect(menu).toHaveAccessibleDescription('Operator One Operator');
      await expect(menu.getByRole('menuitem')).toHaveText(['Akun saya', 'Keluar']);
      await expect(menu.getByRole('menuitem', { name: 'Akun saya' })).toHaveAttribute('href', /\/account\?return_to=http%3A%2F%2Flocalhost%3A\d+%2F%23controls&theme=system&lang=id$/);
    });

    test('signing out is a form post to auth that leads back', async ({ page }) => {
      await signIn(page, 'owner');
      const seen = await open(page);
      const menu = await openAccount(page, `Akun: ${OWNER}`);
      await expect(menu.getByRole('menuitem', { name: 'Admin' })).toHaveAttribute('href', /\/admin\?theme=system&lang=id$/);
      await menu.getByRole('menuitem', { name: 'Keluar' }).click();
      await expect(page).toHaveURL(/\/v1\/session\/sign-out\?theme=system&lang=id$/);
      await page.getByRole('link', { name: 'back' }).click();
      await expect(page).toHaveURL(/\/#controls$/);
      await expect(panel(page).getByRole('link', { name: 'Masuk' })).toBeVisible();
      expect(seen.sent).toContain('POST /v1/session/sign-out');
    });

    test('the recording: loaded on request, its controls work, nothing reaches the api, and the way back', async ({ page }) => {
      const seen = await open(page);
      expect(seen.recordings).toBe(0);
      await panel(page).getByRole('button', { name: 'Lihat jam sibuk' }).click();
      await expect(page.locator('.mode-chip')).toHaveText('Rekaman jam sibuk');
      await expect(page.locator('main')).toBeFocused();
      expect(seen.recordings).toBe(1);

      await panel(page).getByRole('button', { name: 'Jeda' }).click();
      const held = await clockTime(page);
      await page.waitForTimeout(1500);
      expect(await clockTime(page)).toBe(held);

      const jump = panel(page).getByLabel('Lompat ke waktu');
      await jump.fill('09:00');
      await expect(panel(page).getByText('Isi jam dari 06.55 sampai 07.50.')).toHaveAttribute('data-tone', 'bad');
      await jump.fill('07:20');
      await jump.press('Enter');
      expect(await clockTime(page)).toBe('07:20:00');
      const alerts = page.locator('[data-area=alerts]');
      await alerts.getByRole('tab', { name: /^Semua/ }).click();
      await expect(alerts.getByText('Eskalator 2, peron tidak beroperasi')).toHaveCount(1);
      await expect(alerts.getByText('Selesai')).toHaveCount(1);
      // Nothing of the live station is left.
      await expect(alerts.getByText(/^Lift 1/)).toHaveCount(0);

      await panel(page).getByRole('radio', { name: '10×' }).click();
      await panel(page).getByRole('button', { name: 'Insiden', exact: true }).click();
      await expect(panel(page).getByRole('button', { name: 'Jeda' })).toBeVisible();
      expect((await clockTime(page)).slice(0, 5)).toMatch(/07:0[45]/);
      await alerts.getByRole('tab', { name: /^Aktif/ }).click();
      await expect(alerts.getByText('Eskalator 2, peron tidak beroperasi')).toBeVisible();
      await expect(page.getByRole('button', { name: /^Hapus insiden/ })).toHaveCount(0);

      expect(seen.streams).toBe(1);
      await panel(page).getByRole('button', { name: 'Lihat waktu nyata' }).click();
      await expect(page.locator('.mode-chip')).toHaveText('Simulasi 1×');
      await expect(panel(page).getByRole('button', { name: 'Lihat jam sibuk' })).toBeVisible();
      expect(seen.streams).toBe(2);
      // Only the live stream asks for the past, at the start and after the way back.
      await expect.poll(() => seen.sent.filter((r) => r.includes('/api/'))).toEqual(['GET /api/v1/state', 'GET /api/v1/state']);
    });

    for (const lang of ['id', 'en'] as const) {
      for (const scheme of ['light', 'dark'] as const) {
        test(`axe, and everything fits: ${lang} ${scheme}`, async ({ page }) => {
          await page.emulateMedia({ colorScheme: scheme });
          for (const login of [null, 'owner'] as const) {
            if (login) await signIn(page, login);
            await open(page, { lang });
            if (login) {
              await openAccount(page, `${lang === 'id' ? 'Akun' : 'Account'}: ${OWNER}`);
              await page.locator('.menu').evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
            } else await tools(page);
            await fits(page);
            await clean(page);
          }
          await page.context().clearCookies();
          await open(page, { lang });
          await panel(page).getByRole('button', { name: lang === 'id' ? 'Lihat jam sibuk' : 'See the peak hour' }).click();
          await expect(panel(page).getByRole('radio', { name: '60×' })).toBeVisible();
          await clean(page);
          await page.locator('.clock').click();
          await expect(page.getByRole('dialog').getByRole('button', { name: lang === 'id' ? 'Lihat waktu nyata' : 'See real time' })).toBeVisible();
          await page.locator('.menu').evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
          await clean(page);
        });
      }
    }
  });
}

for (const width of [720, 1024, 1200]) {
  test(`${width} px: the header of a signed-in person is neither cut nor squeezed`, async ({ page }) => {
    await page.setViewportSize({ width, height: 780 });
    for (const login of [null, 'owner'] as const) {
      if (login) await signIn(page, login);
      await open(page);
      await fits(page);
      expect(await page.locator('.mode-chip').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      const last = page.locator('.header-tools > :last-child');
      await expect(login ? last.getByRole('button', { name: /^Akun: Orang/ }) : last).toBeInViewport({ ratio: 1 });
      await clean(page);
    }
  });
}

test.describe('1280x800', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test('a person without the permission is told so; the incident view too', async ({ page }) => {
    await signIn(page, 'viewer');
    const seen = await open(page);
    await expect(panel(page)).toContainText('Akun ini tidak punya izin mengendalikan simulasi');
    await expect(panel(page).getByRole('link', { name: 'Masuk' })).toHaveCount(0);
    await expect(panel(page).getByRole('button')).toHaveText(['Lihat jam sibuk']);
    await page.keyboard.press('p');
    await page.keyboard.press('5');
    await expect(page.locator('[data-area=incidents]')).toContainText('Akun ini tidak punya izin');
    expect(seen.sent.filter((r) => r.includes('control'))).toEqual([]);
  });

  test('an access token that ran out is refreshed on the way, at the start and under a command', async ({ page }) => {
    await signIn(page, 'operator', 'expired');
    const seen = await open(page);
    await expect(panel(page).getByRole('button', { name: 'Jeda' })).toBeEnabled();
    await signIn(page, 'operator', 'expired');
    seen.sent.length = 0;
    await panel(page).getByRole('button', { name: 'Jeda' }).click();
    await expect(panel(page).getByText('Diterima')).toBeVisible();
    expect(seen.sent.filter((r) => !r.startsWith('GET'))).toEqual(['POST /api/v1/control/pause', 'POST /v1/session/refresh', 'POST /api/v1/control/pause']);
  });

  test('a session that has ended: the command says so, the controls go, the keyboard stays at the reason', async ({ page }) => {
    await signIn(page, 'operator');
    const seen = await open(page);
    await signIn(page, 'operator', 'gone');
    seen.sent.length = 0;
    await panel(page).getByRole('button', { name: 'Jeda' }).press('Enter');
    await expect(panel(page)).toContainText('Sesi berakhir. Masuk lagi');
    await expect(panel(page).locator('.controls-body')).toBeFocused();
    await expect(panel(page).getByRole('link', { name: 'Masuk' })).toHaveAttribute('href', /\/sign-in\?return_to=http%3A%2F%2Flocalhost%3A\d+%2F%23controls&theme=system&lang=id$/);
    expect(seen.sent.filter((r) => r.includes('control'))).toHaveLength(1);
    await expect(page.getByRole('banner').getByRole('link', { name: 'Masuk' })).toBeVisible();
  });

  test('P with an ended session: the line under the view name leads to the sign-in page', async ({ page }) => {
    await signIn(page, 'operator');
    await open(page, { view: '#trains' });
    await expect(page.getByRole('banner').getByRole('button', { name: 'Akun: Operator One' })).toBeVisible();
    await signIn(page, 'operator', 'gone');
    await page.keyboard.press('p');
    const result = page.locator('.page-head .control-result');
    await expect(result).toContainText('Sesi berakhir, masuk lagi');
    await expect(result.getByRole('link', { name: 'Masuk' })).toBeVisible();
  });

  test('a permission taken away meanwhile: refused, and the live controls go', async ({ page }) => {
    await signIn(page, 'operator');
    await open(page);
    await expect(panel(page).getByRole('button', { name: 'Jeda' })).toBeEnabled();
    await signIn(page, 'viewer');
    await panel(page).getByRole('button', { name: 'Jeda' }).click();
    await expect(panel(page)).toContainText('Akun ini tidak punya izin mengendalikan simulasi');
  });

  test('auth out of reach: a visitor, asked again when the tab gets the focus', async ({ page }) => {
    await signIn(page, 'operator');
    await page.route('**/v1/session', (r) => r.abort());
    await open(page);
    await expect(page.getByRole('banner').getByRole('link', { name: 'Masuk' })).toBeVisible();
    await page.unroute('**/v1/session');
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(panel(page).getByRole('button', { name: 'Jeda' })).toBeEnabled();
  });

  for (const prefs of ['read=easy', 'read=easy&text=larger']) {
    test(`the api out of reach, ${prefs}: the words in the empty chart are whole on a phone`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 });
      await choose(page, prefs);
      await open(page, { offline: true, view: '#station' });
      await expect(page.locator('.chart-empty')).toBeVisible();
      await expect.poll(() => layoutFaults(page)).toEqual([]);
    });
  }

  test('the api out of reach: the recording still plays', async ({ page }) => {
    await open(page, { offline: true, view: '#station' });
    await expect(page.locator('.mode-chip')).toContainText('Terputus');
    // The title of the alerts shares its line with the tabs, which come with the data.
    const [title, waits] = await Promise.all(['h2', '.panel-waiting'].map((part) => page.locator(`[data-area=alerts] ${part}`).boundingBox()));
    expect(waits!.y).toBeGreaterThanOrEqual(title!.y + title!.height);
    await panel(page).getByRole('button', { name: 'Lihat jam sibuk' }).click();
    await waitPopulated(page);
    await expect(page.locator('.mode-chip')).toHaveText('Rekaman jam sibuk');
    await expect(page.locator('.page-stale')).toHaveCount(0);
  });
});

import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { clockTime, expect, setLang, skipSplash, test, waitPopulated } from './helpers';
import { liveEnv } from './live-env';
import type { Page } from '@playwright/test';

// Opt-in (LIVE_API=1) against a throwaway stack (SETUP.md): it resets the simulation, stops the simulator and restarts the
// api. Addresses have no slash at the end; `docker compose` reads COMPOSE_PROJECT_NAME by itself.
const { api, auth, bearer, step } = liveEnv(process.env);
const API = `${api}/api/v1`;
/** The host whose cookies the browser sends to auth and to the api. */
const COOKIE_HOST = new URL(auth).hostname;
const PLATFORM_DIR = process.env['PLATFORM_DIR'] ?? fileURLToPath(new URL('../../platform/', import.meta.url));

test.use({ viewport: { width: 1280, height: 800 } });

const chip = (page: Page) => page.locator('.mode-chip');
const offline = (page: Page) => chip(page).filter({ hasText: /Terputus|Menghubungkan/ });
const dayType = (page: Page) => page.locator('.page-daytype');

const toSeconds = (t: string) => {
  const [h, m, s] = t.split(':').map(Number);
  return h! * 3600 + m! * 60 + s!;
};

interface State {
  sim_time: string;
  clock: { day_type: string; multiplier: number; paused: boolean; mode?: string };
}

async function getState(): Promise<State> {
  const res = await fetch(`${API}/state`);
  return (await res.json()) as State;
}

async function resetDemo(): Promise<void> {
  const res = await fetch(`${API}/control/reset`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bearer}` },
    body: JSON.stringify({ seed: 42, day_type: 'weekday', time: '06:55:00', multiplier: 1 }),
  });
  expect(res.ok).toBe(true);
}

async function open(page: Page): Promise<void> {
  await page.context().addCookies([{ name: 'mrt3d_access', value: bearer, domain: COOKIE_HOST, path: '/', httpOnly: true, sameSite: 'Lax' }]);
  await skipSplash(page);
  await setLang(page, 'id');
  await page.goto('/#controls');
  await waitPopulated(page);
  await expect(offline(page)).toHaveCount(0);
}

const ack = (page: Page) => page.locator('[data-area=controls]').getByText('Diterima', { exact: true }).first();


test.describe('live api', () => {
  test.skip(step !== '', 'LIVE_STEP selects a single step');
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(resetDemo);
  test.afterAll(resetDemo);

  test('header matches /state', async ({ page }) => {
    await open(page);
    const s = await getState();
    const shown = toSeconds(await clockTime(page));
    expect(Math.abs(shown - toSeconds(s.sim_time))).toBeLessThanOrEqual(2);
    await expect(dayType(page)).toHaveText('Hari kerja');
    await expect(chip(page)).toHaveText(`Simulasi ${s.clock.multiplier}×`);
  });

  test('return to real time, then a demo run again', async ({ page }) => {
    await open(page);
    const back = page.locator('[data-area=controls]').getByRole('button', { name: 'Kembali ke waktu nyata' });
    await back.click();
    await expect(ack(page)).toBeVisible();
    await expect(chip(page)).toHaveText('Waktu nyata');
    await expect(back).toHaveAttribute('aria-disabled', 'true');
    expect((await getState()).clock.mode).toBe('realtime');
    await resetDemo();
    await expect(chip(page)).toHaveText('Simulasi 1×');
  });

  test('speed 60x and back to 1x', async ({ page }) => {
    await open(page);
    const controls = page.locator('[data-area=controls]');
    await controls.getByRole('radio', { name: '60×' }).click();
    await expect(ack(page)).toBeVisible();
    await expect(chip(page)).toHaveText('Simulasi 60×');
    await controls.getByRole('radio', { name: '1×' }).click();
    await expect(chip(page)).toHaveText('Simulasi 1×');
  });

  test('pause, no header overflow at 1280x800, resume', async ({ page }) => {
    await open(page);
    const controls = page.locator('[data-area=controls]');
    await controls.getByRole('button', { name: 'Jeda', exact: true }).click();
    await expect(chip(page)).toHaveText('Dijeda');
    await expect(ack(page)).toBeVisible();
    const overflow = await page.evaluate(() => {
      const band = document.querySelector('.header') as HTMLElement;
      const status = document.querySelector('.header-tools') as HTMLElement;
      return {
        bandScroll: band.scrollWidth,
        bandClient: band.clientWidth,
        statusRight: status.getBoundingClientRect().right,
        docScroll: document.documentElement.scrollWidth,
        win: window.innerWidth,
      };
    });
    console.log('header geometry', JSON.stringify(overflow));
    expect(overflow.bandScroll).toBeLessThanOrEqual(overflow.bandClient);
    expect(overflow.statusRight).toBeLessThanOrEqual(overflow.win);
    expect(overflow.docScroll).toBeLessThanOrEqual(overflow.win);
    await controls.getByRole('button', { name: 'Lanjutkan', exact: true }).click();
    await expect(chip(page)).toHaveText(/^Simulasi/);
  });

  test('jump 07:00, day type weekend then weekday', async ({ page }) => {
    await open(page);
    const controls = page.locator('[data-area=controls]');
    await controls.getByLabel('Lompat ke waktu').fill('07:00');
    await controls.getByRole('button', { name: 'Lompat', exact: true }).click();
    await expect(page.locator('.clock-sim')).toHaveText(/^07\.00\./);
    await controls.getByRole('radio', { name: 'Akhir pekan/libur' }).click();
    await expect(dayType(page)).toHaveText('Akhir pekan/libur');
    await controls.getByRole('radio', { name: 'Hari kerja' }).click();
    await expect(dayType(page)).toHaveText('Hari kerja');
  });

  test('inject ESC-P2 within 2 s (NFR-07) x5, clear marks alert Selesai', async ({ page }) => {
    test.setTimeout(90_000);
    await open(page);
    const controls = page.locator('[data-area=controls]');
    const row = page.locator('[data-area=facilities] tbody tr[id="facilities/ESC-P2"]');
    // In service, the row is in a group that starts closed.
    await page.locator('[data-area=facilities]').getByRole('button', { name: /^Eskalator/ }).click();
    const alerts = page.locator('[data-area=alerts]');
    await alerts.getByRole('tab', { name: /^Semua/ }).click();
    const inject = controls.getByRole('button', { name: 'Matikan fasilitas', exact: true });
    const durations: number[] = [];
    for (let i = 1; i <= 5; i++) {
      await expect(row).toContainText('Beroperasi');
      const t0 = Date.now();
      await inject.click();
      await expect(row).toContainText('Tidak beroperasi', { timeout: 2000 });
      await expect(alerts.locator('.alert-text', { hasText: 'Eskalator 2, peron tidak beroperasi' })).toHaveCount(i, { timeout: 2000 });
      const ms = Date.now() - t0;
      durations.push(ms);
      console.log(`NFR-07 trial ${i}: ${ms} ms`);
      expect(ms).toBeLessThanOrEqual(2000);
      await page.locator('[data-area=alerts]').getByRole('button', { name: /^Hapus insiden: Eskalator 2, peron/ }).click();
      await expect(row).toContainText('Beroperasi');
      await expect(alerts.getByText('Selesai', { exact: true }).first()).toBeVisible();
    }
    console.log(`NFR-07 durations ms: ${durations.join(', ')}`);
  });

  test('train delay 3 min produces alert.train_delayed row', async ({ page }) => {
    await open(page);
    const controls = page.locator('[data-area=controls]');
    await controls.getByRole('button', { name: /^Tunda TS-/ }).click();
    await expect(page.locator('[data-area=alerts]').getByText(/terlambat 3 menit/).first()).toBeVisible();
  });

  test('jump 08:00 weekday shows scheduled headway 5:00', async ({ page }) => {
    await open(page);
    const controls = page.locator('[data-area=controls]');
    await controls.getByLabel('Lompat ke waktu').fill('08:00');
    await controls.getByRole('button', { name: 'Lompat', exact: true }).click();
    // The delay of the test before is still active, and a jump clears it: a second press, more than 600 ms after the first (src/controls/Confirm.tsx).
    await page.waitForTimeout(700);
    await controls.getByRole('button', { name: 'Tekan lagi: Lompat' }).click();
    await expect(page.locator('.clock-sim')).toHaveText(/^08\.0/);
    await page.getByRole('link', { name: 'Kereta' }).click();
    const block = page.locator('[data-area=headway] .stat-block', { hasText: 'Selang terjadwal' });
    await expect(block.locator('.stat [aria-hidden]')).toHaveText('5′00″');
  });

  test('720 px window: speed, inject and clear (decision 26)', async ({ page }) => {
    await page.setViewportSize({ width: 720, height: 780 });
    await open(page);
    const controls = page.locator('[data-area=controls]');
    await controls.getByRole('radio', { name: '60×' }).click();
    await expect(chip(page)).toHaveText('Simulasi 60×');
    await controls.getByRole('radio', { name: '1×' }).click();
    await expect(chip(page)).toHaveText('Simulasi 1×');
    const row = page.locator('[data-area=facilities] tbody tr[id="facilities/ESC-P2"]');
    // In service, the row is in a group that starts closed.
    await page.locator('[data-area=facilities]').getByRole('button', { name: /^Eskalator/ }).click();
    await controls.getByRole('button', { name: 'Matikan fasilitas', exact: true }).click();
    await expect(row).toContainText('Tidak beroperasi', { timeout: 2000 });
    await page.locator('[data-area=alerts]').getByRole('button', { name: /^Hapus insiden: Eskalator 2, peron/ }).click();
    await expect(row).toContainText('Beroperasi');
  });
});

test('timeout when simulator stopped (DASH-08)', async ({ page }) => {
  test.skip(step !== 'timeout');
  test.setTimeout(120_000);
  await open(page);
  execSync('docker compose stop simulator', { cwd: PLATFORM_DIR, stdio: 'inherit' });
  try {
    await page.locator('[data-area=controls]').getByRole('button', { name: 'Jeda', exact: true }).click();
    await expect(page.locator('[data-area=controls]').getByText('Tidak ada respons dari simulator')).toBeVisible({
      timeout: 20_000,
    });
  } finally {
    execSync('docker compose start simulator', { cwd: PLATFORM_DIR, stdio: 'inherit' });
  }
});

test('reconnect after api restart (DASH-12)', async ({ page }) => {
  test.skip(step !== 'reconnect');
  test.setTimeout(120_000);
  await open(page);
  const t0 = Date.now();
  const restart = new Promise<void>((resolve, reject) => {
    import('node:child_process').then(({ exec }) =>
      exec('docker compose restart api', { cwd: PLATFORM_DIR }, (e) => (e ? reject(e) : resolve())),
    );
  });
  await expect(offline(page)).toBeVisible({ timeout: 30_000 });
  const tDown = Date.now() - t0;
  await expect(offline(page)).toHaveCount(0, { timeout: 30_000 });
  const tUp = Date.now() - t0;
  await restart;
  const s = await getState();
  await expect
    .poll(async () => Math.abs(toSeconds(await clockTime(page)) - toSeconds((await getState()).sim_time)), {
      timeout: 10_000,
    })
    .toBeLessThanOrEqual(2);
  console.log(`DASH-12 disconnected after ${tDown} ms, reconnected after ${tUp} ms; state ${JSON.stringify(s.clock)}`);
  expect(tUp - tDown).toBeLessThanOrEqual(10_000);
});

test('replay mode: every control is off, with the reason', async ({ page }) => {
  test.skip(step !== 'replay');
  await open(page);
  await expect(chip(page)).toHaveText('Rekaman jam sibuk');
  const controls = page.locator('[data-area=controls]');
  await expect(controls.getByText('Kontrol nonaktif pada mode rekaman')).toBeVisible();
  for (const el of await controls.locator('button, input').all()) await expect(el).toBeDisabled();
});

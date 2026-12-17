import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { DISCLAIMER_EN, DISCLAIMER_ID, expect, setLang, skipSplash, test } from './helpers';

const snapshot = JSON.parse(
  readFileSync(new URL('../public/mock/bhi-weekday-am-peak.ndjson', import.meta.url), 'utf8').split('\n')[0] ?? '',
) as { sim_time: unknown; trains: { state: string }[] };

// Contract drift that the stream parser lets through: a render error in one panel, or in the header.
const CRASHES = {
  panel: { ...snapshot, trains: snapshot.trains.map((t) => ({ ...t, state: 'bogus' })) },
  root: { ...snapshot, sim_time: { bogus: true } },
};

const VIEWPORTS = [
  { width: 1280, height: 800 },
  { width: 720, height: 780 },
];

async function serveFixture(page: Page, body: unknown): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.route('**/mock/*.ndjson', (route) =>
    route.fulfill({ contentType: 'application/x-ndjson', body: `${JSON.stringify(body)}\n` }),
  );
  return errors;
}

async function expectDisclaimer(page: Page): Promise<void> {
  const header = page.getByRole('contentinfo');
  await expect(header.getByText(DISCLAIMER_ID, { exact: true })).toBeInViewport({ ratio: 1 });
  await expect(header.getByText(DISCLAIMER_EN, { exact: true })).toBeInViewport({ ratio: 1 });
}

for (const vp of VIEWPORTS) {
  test(`panel crash keeps disclaimer and other panels ${vp.width}x${vp.height}`, async ({ page }) => {
    await page.setViewportSize(vp);
    await skipSplash(page);
    await setLang(page, 'id');
    const errors = await serveFixture(page, CRASHES.panel);
    await page.goto('/#trains');
    const trains = page.locator('[data-area=trains]');
    await expect(trains.getByRole('alert')).toContainText('Panel ini gagal ditampilkan');
    await expect(trains.getByText('Galat', { exact: true })).toBeVisible();
    await expect(trains.getByRole('button', { name: 'Muat ulang' })).toBeVisible();
    await expect(page.locator('[data-area=headway] table')).toBeVisible();
    await expect(page.locator('.clock-sim')).toHaveText(/\d\d\.\d\d\.\d\d WIB/);
    await expectDisclaimer(page);
    expect(errors).toHaveLength(1);
    await page.screenshot({ path: `test-results/error-panel-${vp.width}.png` });
  });

  test(`root crash fallback keeps header and disclaimer ${vp.width}x${vp.height}`, async ({ page }) => {
    await page.setViewportSize(vp);
    await skipSplash(page);
    await setLang(page, 'id');
    const errors = await serveFixture(page, CRASHES.root);
    await page.goto('/');
    const alert = page.getByRole('main').getByRole('alert');
    await expect(alert).toContainText('Dasbor gagal ditampilkan');
    await expect(alert.getByText('Galat', { exact: true })).toBeVisible();
    await expect(page.getByRole('banner').getByRole('img', { name: 'MRT3D Sim' })).toBeVisible();
    await expectDisclaimer(page);
    const reload = page.getByRole('button', { name: 'Muat ulang' });
    await expect(reload).toBeInViewport({ ratio: 1 });
    expect(errors.length).toBeGreaterThan(0);
    await page.screenshot({ path: `test-results/error-root-${vp.width}.png` });
    await page.unroute('**/mock/*.ndjson');
    await reload.click();
    await expect(page.locator('[data-area=occupancy]')).toBeVisible();
  });
}

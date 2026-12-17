import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { expect, setLang, skipSplash, test, waitPopulated } from './helpers';

// Live build (no mock banner, controls enabled) with one active incident: the demo's clear step.
test.use({ viewport: { width: 1280, height: 800 } });

const first = readFileSync('public/mock/bhi-weekday-am-peak.ndjson', 'utf8').split('\n')[0]!;
const snapshot = JSON.stringify({
  ...JSON.parse(first),
  incidents: [{ id: 'inc-0001', type: 'facility_out_of_service', facility_id: 'ESC-P2', started_at: '06:50:00' }],
});

async function open(page: Page, lang: 'id' | 'en'): Promise<void> {
  await skipSplash(page);
  await setLang(page, lang);
  await page.routeWebSocket('ws://127.0.0.1:9/api/v1/stream', (ws) => ws.send(snapshot));
  await page.goto('/');
  await waitPopulated(page);
  await expect(page.locator('.departure-table tbody tr').first()).toBeVisible();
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
    await expect(panel.locator('.incident-row button')).toBeInViewport({ ratio: 1 });
  });
}

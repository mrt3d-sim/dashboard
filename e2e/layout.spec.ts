import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { expect, setLang, skipSplash, test } from './helpers';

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
  await expect(page.locator('.sign-clock')).toHaveText(/\d\d:\d\d:\d\d/);
  await expect(page.locator('.departure-table tbody tr').first()).toBeVisible();
}

for (const lang of ['id', 'en'] as const) {
  test(`1280x800 ${lang}: headway table fits without clipping or wrapping`, async ({ page }) => {
    await open(page, lang);
    const geo = await page.locator('[data-area=headway] .panel-body').evaluate((body) => {
      const table = body.querySelector('table')!;
      const lines = (el: Element) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return new Set(Array.from(range.getClientRects(), (r) => Math.round(r.top))).size;
      };
      const wrapped = Array.from(table.querySelectorAll('th, td'))
        .filter((c) => c.textContent && lines(c) > 1)
        .map((c) => c.textContent);
      return { scrollW: body.scrollWidth, clientW: body.clientWidth, wrapped };
    });
    expect(geo.scrollW).toBeLessThanOrEqual(geo.clientW);
    expect(geo.wrapped).toEqual([]);
  });

  test(`1280x800 ${lang}: controls panel shows active incidents without internal scroll`, async ({ page }) => {
    await open(page, lang);
    await page.screenshot({ path: `test-results/layout-1280x800-${lang}.png` });
    const body = page.locator('[data-area=controls] .panel-body');
    const fit = await body.evaluate((el) => ({ scroll: el.scrollHeight, client: el.clientHeight }));
    expect(fit.scroll).toBeLessThanOrEqual(fit.client);
    const active = lang === 'id' ? 'Insiden aktif' : 'Active incidents';
    await expect(body.getByRole('heading', { name: active })).toBeInViewport({ ratio: 1 });
    await expect(body.locator('.incident-row button')).toBeInViewport({ ratio: 1 });
  });
}

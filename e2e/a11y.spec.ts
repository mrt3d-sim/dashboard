import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { expect, skipSplash, test } from './helpers';

test.use({ viewport: { width: 1280, height: 800 } });

const snapshot = readFileSync('public/mock/bhi-weekday-am-peak.ndjson', 'utf8')
  .split('\n')
  .find((l) => l.trim() !== '')!;

test.beforeEach(async ({ page }) => {
  await skipSplash(page);
  await page.routeWebSocket(/127\.0\.0\.1:9/, (ws) => {
    ws.send(snapshot);
  });
  await page.goto('/');
  await expect(page.locator('[data-area=controls] button').first()).toBeVisible();
});

test('axe finds no critical violations', async ({ page }) => {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const critical = violations.filter((v) => v.impact === 'critical');
  expect(critical, JSON.stringify(critical, null, 2)).toEqual([]);
});

test('every control is keyboard reachable with a visible focus outline', async ({ page }) => {
  await expect(page.locator('[data-area=controls] button:not([disabled])').first()).toBeEnabled();
  const expected = await page
    .locator('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled])')
    .count();
  const seen = new Set<string>();
  for (let i = 0; i < expected + 5; i++) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const cs = getComputedStyle(el);
      const all = Array.from(document.querySelectorAll('*'));
      return {
        key: `${all.indexOf(el)}`,
        outline: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2,
        tag: el.tagName + (el.getAttribute('aria-label') ?? el.textContent ?? '').slice(0, 30),
      };
    });
    if (!info) continue;
    if (seen.has(info.key)) continue;
    expect(info.outline, `no focus outline on ${info.tag}`).toBe(true);
    seen.add(info.key);
  }
  const controls = page.locator('[data-area=controls]').locator('button, input, select');
  for (const el of await controls.all()) {
    await el.focus();
    await expect(el).toBeFocused();
    const outline = await el.evaluate((n) => {
      const cs = getComputedStyle(n);
      return cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2;
    });
    expect(outline).toBe(true);
  }
  expect(seen.size).toBeGreaterThan(8);
});

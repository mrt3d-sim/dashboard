import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { expect, skipSplash, test } from './helpers';

test.use({ viewport: { width: 1280, height: 800 } });

const snapshot = readFileSync('public/mock/bhi-weekday-am-peak.ndjson', 'utf8')
  .split('\n')
  .find((l) => l.trim() !== '')!;

test.beforeEach(async ({ page }) => {
  await skipSplash(page);
  await page.routeWebSocket('ws://127.0.0.1:9/api/v1/stream', (ws) => {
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

test('every header and control stop is reached by Tab with a visible focus outline', async ({ page }) => {
  const SELECTOR =
    'header a[href], header button, [data-area=controls] :is(button, input, select, a[href]), [data-area=controls] [role=radio]';
  const expected = await page.evaluate((sel) => {
    const stops = Array.from(document.querySelectorAll<HTMLElement>(sel)).filter(
      (el) => el.tabIndex >= 0 && !(el as HTMLButtonElement).disabled,
    );
    stops.forEach((el, i) => el.setAttribute('data-e2e-stop', String(i)));
    return stops.map((el, i) => ({ i, name: `${el.tagName} ${el.getAttribute('aria-label') ?? el.id ?? ''}` }));
  }, SELECTOR);
  expect(expected.length).toBeGreaterThan(10);

  const reached = new Map<string, boolean>();
  for (let n = 0; n < 60 && reached.size < expected.length; n++) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      const id = el?.getAttribute('data-e2e-stop') ?? null;
      if (!el || id === null) return null;
      const cs = getComputedStyle(el);
      return { id, outline: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0 };
    });
    if (!info) continue;
    if (!reached.has(info.id)) reached.set(info.id, info.outline);
    else if (info.outline) reached.set(info.id, true);
  }

  const missing = expected.filter((e) => !reached.has(String(e.i))).map((e) => e.name);
  expect(missing, 'controls never reached by Tab').toEqual([]);
  const noOutline = expected.filter((e) => reached.get(String(e.i)) !== true).map((e) => e.name);
  expect(noOutline, 'controls without a visible focus outline').toEqual([]);
});

import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { expect, signIn, skipSplash, STREAM, test } from './helpers';

test.use({ viewport: { width: 1280, height: 800 } });

const snapshot = readFileSync('public/mock/bhi-weekday-am-peak.ndjson', 'utf8')
  .split('\n')
  .find((l) => l.trim() !== '')!;

/** Known exceptions: the clock's name has no seconds (src/header/Clock.tsx), the account's has the name in place of its initials. */
async function wcagViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return violations.filter((v) => !(v.id === 'label-content-name-mismatch' && v.nodes.every((n) => /header-control (clock|account-button)/.test(n.html))));
}

test.beforeEach(async ({ page }) => {
  await skipSplash(page);
  await signIn(page, 'operator');
  await page.routeWebSocket(STREAM, (ws) => {
    ws.send(snapshot);
  });
  await page.goto('/');
  await expect(page.locator('[data-area=controls] button').first()).toBeVisible();
});

for (const scheme of ['light', 'dark'] as const) {
  for (const view of ['', '#trains', '#facilities', '#incidents', '#controls', '#network']) {
    test(`axe finds no WCAG A/AA violations: ${scheme} ${view || '#station'}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto(`/${view}`);
      await expect(page.locator('main [data-area]').first()).toBeVisible();
      const violations = await wcagViolations(page);
      expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
    });
  }
}

test('axe finds no violations with the mode popover and the alerts center open', async ({ page }) => {
  for (const trigger of ['.station-chip', '.clock', '.bell', '.theme-button', '.help-button', '.account-button']) {
    await page.locator(trigger).click();
    await page.locator('.menu').evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    const violations = await wcagViolations(page);
    expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
    await page.keyboard.press('Escape');
  }
});

for (const scheme of ['light', 'dark'] as const) {
  test(`axe finds no violations with the facility list open, a press to confirm, the shortcuts off and a marked row: ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    const base = JSON.parse(snapshot);
    const live = {
      ...base,
      clock: { ...base.clock, mode: 'simulated' },
      incidents: [{ id: 'inc-0001', type: 'facility_out_of_service', facility_id: 'ESC-P2', started_at: '06:50:00' }],
    };
    await page.routeWebSocket(STREAM, (ws) => ws.send(JSON.stringify(live)));
    const clean = async () => {
      const violations = await wcagViolations(page);
      expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
    };
    await page.goto('/#facilities/ESC-P2');
    await page.reload();
    await expect(page.getByRole('table').getByRole('link', { name: /^Lihat di 3D/ })).toBeVisible();
    await clean();
    await page.getByRole('searchbox', { name: 'Cari fasilitas' }).fill('peron');
    await expect(page.getByText('8 ditemukan')).toBeVisible();
    await clean();
    await page.goto('/#controls');
    await page.getByRole('combobox', { name: 'Fasilitas' }).press('ArrowDown');
    await expect(page.getByRole('listbox')).toBeVisible();
    await clean();
    await page.keyboard.press('Escape');
    for (const control of ['Lompat', 'Akhir pekan/libur']) {
      await page.getByRole(control === 'Lompat' ? 'button' : 'radio', { name: control, exact: true }).click();
      await expect(page.locator('[data-armed]')).toHaveCount(1);
      await clean();
    }
    await page.locator('.help-button').click();
    await page.getByRole('switch').click();
    await page.locator('.menu').evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
    await clean();
  });
}

test('every header and control stop is reached by Tab with a visible focus outline', async ({ page }) => {
  const SELECTOR =
    'header a[href], header button, .rail a, [data-area=controls] :is(button, input, a[href]), [data-area=controls] [role=radio]';
  const expected = await page.evaluate((sel) => {
    const stops = Array.from(document.querySelectorAll<HTMLElement>(sel)).filter(
      (el) => el.checkVisibility() && el.tabIndex >= 0 && !(el as HTMLButtonElement).disabled,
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

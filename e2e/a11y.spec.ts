import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { choose, expect, layoutFaults, signIn, skipSplash, STREAM, test } from './helpers';

test.use({ viewport: { width: 1280, height: 800 } });

const snapshot = readFileSync('public/mock/bhi-weekday-am-peak.ndjson', 'utf8')
  .split('\n')
  .find((l) => l.trim() !== '')!;

/**
 * Known exceptions: the clock's name has no seconds (src/header/Clock.tsx), the account's has the name in place of its initials,
 * and "Insiden, 2 peringatan aktif" says the badge after the label, not before it.
 */
async function wcagViolations(page: Page, rules: Record<string, { enabled: boolean }> = {}) {
  const runOnly = { type: 'tag' as const, values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] };
  const { violations } = await new AxeBuilder({ page }).options({ runOnly, rules }).analyze();
  return violations.filter((v) => !(v.id === 'label-content-name-mismatch' && v.nodes.every((n) => /header-control (clock|account-button)|class="rail-item" href="#incidents"/.test(n.html))));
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
  test.slow();
  for (const trigger of ['.station-chip', '.clock', '.bell', '.theme-button', '.a11y-button', '.help-button', '.account-button']) {
    await page.locator(trigger).click();
    await page.locator('.menu, .a11y-menu:not([hidden])').evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    const violations = await wcagViolations(page);
    expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
    await page.keyboard.press('Escape');
  }
});

for (const prefs of ['theme=dark', 'theme=light&contrast=more', 'theme=dark&contrast=more', 'theme=light&read=easy&text=larger']) {
  test(`axe finds no violations with the accessibility panel open: ${prefs}`, async ({ page }) => {
    await choose(page, prefs);
    await page.reload();
    await page.locator('.a11y-button').click();
    await page.locator('.a11y-menu').evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    const violations = await wcagViolations(page, { 'color-contrast-enhanced': { enabled: prefs.includes('contrast') } });
    expect(violations, JSON.stringify(violations, null, 2)).toEqual([]);
  });
}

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

/** A day with everything at once: a facility down, a crowded and a busy platform, and a refused command. */
async function badDay(page: Page, prefs: string) {
  const base = JSON.parse(snapshot);
  const crowd = [{ occupancy: 0.9, crowd_level: 'crowded' }, { occupancy: 0.7, crowd_level: 'busy' }];
  const live = {
    ...base,
    clock: { ...base.clock, mode: 'simulated', multiplier: 60 },
    facilities: base.facilities.map((f: { id: string }) => (f.id === 'ESC-P2' ? { ...f, status: 'out_of_service' } : f)),
    platforms: base.platforms.map((p: object, i: number) => ({ ...p, ...crowd[i] })),
    incidents: [{ id: 'inc-0001', type: 'facility_out_of_service', facility_id: 'ESC-P2', started_at: '06:50:00' }],
    alerts: [
      { id: 'alr-0001', key: 'alert.facility_out_of_service', params: { facility_id: 'ESC-P2' }, severity: 'warning', subject: { kind: 'facility', id: 'ESC-P2' }, raised_at: '06:50:00', incident_id: 'inc-0001' },
      { id: 'alr-0002', key: 'alert.platform_crowded', params: { track: '1' }, severity: 'critical', subject: { kind: 'platform', id: '1' }, raised_at: '06:51:00' },
    ],
  };
  await page.routeWebSocket(STREAM, (ws) => ws.send(JSON.stringify(live)));
  await page.route('**/api/v1/control/**', (r) =>
    r.fulfill({ status: 409, json: { reason: 'incident_already_active', message: '' }, headers: { 'access-control-allow-origin': new URL(page.url()).origin, 'access-control-allow-credentials': 'true' } }),
  );
  await choose(page, prefs);
  await page.goto('/#controls');
  await page.reload();
  await page.getByRole('button', { name: /^Tunda/ }).click();
  await expect(page.locator('.control-result[data-failed]')).toBeVisible();
}

for (const [scheme, prefs, width, height] of [
  ['light', 'contrast=more', 1280, 800],
  ['dark', 'contrast=more', 1280, 800],
  ['light', 'text=larger', 1280, 800],
  ['light', 'text=larger', 320, 640],
  ['light', 'read=easy', 1280, 800],
  ['light', 'read=easy&text=larger', 320, 640],
] as const) {
  test(`axe and the layout hold in every view on a bad day: ${scheme}, ${prefs}, ${width}x${height}`, async ({ page }) => {
    test.slow();
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ colorScheme: scheme });
    await badDay(page, prefs);
    // High contrast promises 7:1 for text, not only 4.5:1.
    const rules = { 'color-contrast-enhanced': { enabled: prefs === 'contrast=more' } };
    for (const view of ['controls', 'station', 'trains', 'facilities', 'incidents', 'network']) {
      await page.evaluate((v) => (location.hash = v), view);
      await expect(page.locator(`.grid[data-view=${view}]`)).toBeVisible();
      const violations = await wcagViolations(page, rules);
      expect(violations, `${view} ${JSON.stringify(violations, null, 2)}`).toEqual([]);
      expect(await layoutFaults(page), view).toEqual([]);
    }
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

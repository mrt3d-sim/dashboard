import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { expect, setLang, skipSplash, STREAM, test, waitPopulated } from './helpers';

/** A state with the 110 minutes before it, as `GET /api/v1/state?history=true` answers. */
interface Past {
  seq: number;
  sim_time: string;
  clock: object;
  trains: { id: string; [field: string]: unknown }[];
  history: { from: string; platforms: { track: number; occupancy_pct: number[] }[]; stops: { actual?: string }[]; incidents: object[] };
  [field: string]: unknown;
}

// Live build. Every test starts with a new browser profile, and the chart is full as soon as it is there.
const RECORDED = readFileSync('public/mock/bhi-weekday-am-peak.ndjson', 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
const past = (sim_time: string, file: string): Past => {
  const s = RECORDED.find((m) => m.type === 'snapshot' && m.sim_time === sim_time);
  return { ...s, clock: { ...s.clock, mode: 'simulated' }, history: JSON.parse(readFileSync(file, 'utf8')) };
};
const FIRST = past('06:55:00', 'public/mock/bhi-weekday-am-peak.history.json');
const LATER = past('07:04:45', 'test/weekday-070445.history.json');

const chart = (page: Page) => page.locator('[data-area=occupancy]');
const seconds = (t: string) => t.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
/** The people that the simulator counted on both sides at `time`. */
const countsAt = ({ history: { from, platforms } }: Past, time: string) => platforms.map((p) => String(p.occupancy_pct[(seconds(time) - seconds(from)) / 15]));

/** Every chart that was drawn, from the first on: where the line of the people begins, and the words in its empty parts. */
async function charts(page: Page): Promise<() => Promise<{ from: number; words: string[] }[]>> {
  await page.addInitScript(() => {
    const drawn: { from: number; words: string[] }[] = [];
    Object.assign(window, { __charts: drawn });
    new MutationObserver(() => {
      const line = document.querySelector('.g-line')?.getAttribute('d');
      if (line) drawn.push({ from: Number(/^M(-?[\d.]+)/.exec(line)![1]), words: Array.from(document.querySelectorAll('.g-note'), (n) => n.textContent) });
    }).observe(document, { childList: true, subtree: true, attributeFilter: ['d'] });
  });
  return () => page.evaluate(() => (window as unknown as { __charts: { from: number; words: string[] }[] }).__charts);
}

async function expectFull(page: Page, drawn: () => Promise<{ from: number; words: string[] }[]>): Promise<void> {
  for (const range of ['45 mnt', '30 mnt', '2 jam']) {
    await chart(page).getByText(range, { exact: true }).click();
    await expect(chart(page).getByRole('radio', { name: range })).toBeChecked();
  }
  const all = await drawn();
  expect(all.length).toBeGreaterThanOrEqual(3);
  expect(all.filter((c) => c.from > 0 || c.words.length > 0)).toEqual([]);
}

/** The api as the page sees it: the stream, and the state with its history a little later. */
async function open(page: Page, first: Past, answer: (past: Past) => object = (p) => p, view = ''): Promise<(next: Past) => void> {
  let now = first;
  let send!: (message: object) => void;
  await skipSplash(page);
  await setLang(page, 'id');
  await page.routeWebSocket(STREAM, (ws) => {
    send = (m) => ws.send(JSON.stringify(m));
    send({ ...now, history: undefined });
  });
  await page.route('**/api/v1/state?history=true', async (route) => {
    await new Promise((done) => setTimeout(done, 300));
    await route.fulfill({ json: answer(now), headers: { 'access-control-allow-origin': '*' } });
  });
  await page.goto(`/${view}`);
  await waitPopulated(page);
  // A jump as the simulator sends it: a delta with the new clock and all that changed, and a snapshot with the same number.
  return (next) => {
    const { station_id, sim_time, emitted_at, clock, trains, platforms } = next;
    const seq = now.seq + 1;
    const trains_removed = now.trains.map((t) => t.id).filter((id) => !trains.some((t) => t.id === id));
    now = { ...next, seq };
    send({ type: 'delta', seq, station_id, sim_time, emitted_at, clock, trains, trains_removed, platforms });
    send({ ...now, history: undefined });
  };
}

test.use({ viewport: { width: 1280, height: 800 } });

test('live: the line starts at the left edge in every range, and the figures of the last hour are there', async ({ page }) => {
  const drawn = await charts(page);
  await open(page, FIRST);
  await expect(chart(page).getByText('Menunggu data…')).toBeVisible();
  await expect(chart(page).locator('.g-line').first()).toBeVisible();
  await expectFull(page, drawn);

  const { stops, platforms } = FIRST.history;
  const left = stops.filter((s) => s.actual && seconds(s.actual) > seconds('05:55:00')).length;
  const hour = platforms[0]!.occupancy_pct.map((n, i) => n + platforms[1]!.occupancy_pct[i]!).slice(-240);
  const [people, departures] = [page.locator('.kpi').nth(0), page.locator('.kpi').nth(1)];
  await expect(departures.locator('b')).toHaveText(String(left));
  await expect(departures.locator('.kpi-note')).toHaveText('60 menit terakhir');
  await expect(people.locator('.kpi-note')).toContainText(`puncak ${Math.max(...hour)} pukul`);
});

test('live: the same after a jump, near or far, forward or back', async ({ page }) => {
  const drawn = await charts(page);
  const jump = await open(page, FIRST);
  await expect(chart(page).locator('.g-line').first()).toBeVisible();
  for (const [next, time] of [[LATER, '07:00'], [FIRST, '06:50']] as const) {
    jump(next);
    await expect(page.locator('.clock-sim')).toContainText(next.sim_time.replaceAll(':', '.'));
    const row = chart(page).getByRole('row', { name: new RegExp(`^${time.replace(':', '.')}`) });
    await expect(row.getByRole('cell')).toHaveText(countsAt(next, `${time}:00`));
    await expectFull(page, drawn);
  }
});

test('the recording: the same at its start, after its jumps and in its second round', async ({ page }) => {
  const drawn = await charts(page);
  await skipSplash(page);
  await setLang(page, 'id');
  await page.goto(`/?replay=${Math.floor(Date.now() / 1000) - 20}#controls`);
  await waitPopulated(page);
  const panel = page.locator('[data-area=controls]');
  await panel.getByRole('button', { name: 'Jeda' }).click();
  await expectFull(page, drawn);
  for (const time of ['07:40', '07:10', '07:49']) {
    await panel.getByLabel('Lompat ke waktu').fill(time);
    await panel.getByRole('button', { name: 'Lompat' }).click();
    await expect(page.locator('.clock-sim')).toContainText(time.replace(':', '.'));
    await expectFull(page, drawn);
  }
  // Its last minute, and on into the second round.
  await panel.getByText('30×', { exact: true }).click();
  await panel.getByRole('button', { name: 'Lanjutkan' }).click();
  await expect(page.locator('.clock-sim')).toContainText('06.5');
  await panel.getByRole('button', { name: 'Jeda' }).click();
  await expectFull(page, drawn);
});

test('before the opening the chart says that the station is closed', async ({ page }) => {
  const drawn = await charts(page);
  const occupancy_pct = Array.from({ length: 441 }, () => 0);
  const early: Past = {
    ...FIRST,
    sim_time: '05:20:00',
    recent_departures: [],
    trains: [{ id: 'TS-01', state: 'boarding', track: 2, load: 0.1, delay_s: 0, position_m: 150, scheduled_departure: '05:21:30' }],
    history: { from: '03:30:00', platforms: [{ track: 1, occupancy_pct }, { track: 2, occupancy_pct }], stops: [], incidents: [] },
  };
  await open(page, early);
  await chart(page).getByText('2 jam', { exact: true }).click();
  await expect(chart(page).locator('.g-note')).toHaveText(['Stasiun tutup', 'Stasiun tutup']);
  expect((await drawn()).filter((c) => c.words.includes('Belum terekam'))).toEqual([]);
});

for (const [name, answer] of [['older than contract 0.5.0', (p: Past) => ({ ...p, history: undefined })], ['with no answer', () => ({ reason: 'internal_error', message: '' })]] as const) {
  test(`an api ${name}: the page counts by itself and says since when, without an error`, async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));
    await open(page, FIRST, answer);
    // The trains are there all the same: ten departures come with the state.
    await expect(chart(page).locator('.g-note')).toHaveText(['Belum terekam']);
    expect(errors).toEqual([]);
  });
}

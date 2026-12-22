import { readFileSync } from 'node:fs';
import { clockTime, expect, setLang, skipSplash, test, waitPopulated } from './helpers';

type FixtureAlert = { id: string; key: string; subject: { id: string } };

test.use({ viewport: { width: 1280, height: 800 } });

const toSeconds = (t: string) => {
  const [h, m, s] = t.split(':').map(Number);
  return h! * 3600 + m! * 60 + s!;
};

const fixtureAlerts = new Map(
  readFileSync('public/mock/bhi-weekday-am-peak.ndjson', 'utf8')
    .split('\n')
    .filter((l) => l.trim() !== '')
    .flatMap((l) => (JSON.parse(l) as { alerts?: FixtureAlert[] }).alerts ?? [])
    .map((a) => [a.id, a]),
);
const countAlerts = (key: string, subjectId: string) =>
  [...fixtureAlerts.values()].filter((a) => a.key === key && a.subject.id === subjectId).length;

test('mock mode replays the recording; cleared alerts stay', async ({ page }) => {
  test.setTimeout(75_000);
  await skipSplash(page);
  await setLang(page, 'id');
  await page.goto('/?mockRate=600');
  await waitPopulated(page);
  await expect(page.locator('.mode-chip')).toHaveText('Rekaman jam sibuk');
  const first = toSeconds(await clockTime(page));

  const alerts = page.locator('[data-area=alerts]');
  await alerts.getByRole('tab', { name: /^Semua/ }).click();
  await expect
    .poll(
      async () => {
        const t = toSeconds(await clockTime(page));
        return t >= toSeconds('07:47:00') || t < first;
      },
      { timeout: 45_000, intervals: [100] },
    )
    .toBe(true);

  await expect(alerts.getByText('Eskalator 2, peron tidak beroperasi')).toHaveCount(
    countAlerts('alert.facility_out_of_service', 'ESC-P2'),
  );
  for (const track of ['1', '2']) {
    await expect(alerts.getByText(`Peron jalur ${track} padat`)).toHaveCount(countAlerts('alert.platform_crowded', track));
  }
  await expect(alerts.getByText('Selesai', { exact: true })).toHaveCount(fixtureAlerts.size);

  const last = toSeconds(await clockTime(page));
  expect(last).not.toBe(first);
});

test('mock mode: the controls act on the playback, with no live stream or account to go to (DASH-11)', async ({ page }) => {
  await skipSplash(page);
  await setLang(page, 'id');
  await page.goto('/#controls');
  await waitPopulated(page);
  const panel = page.locator('[data-area=controls]');
  await expect(panel).toContainText('Rekaman diputar hanya di browser ini');
  await panel.getByRole('button', { name: 'Jeda' }).click();
  await panel.getByLabel('Lompat ke waktu').fill('07:40');
  await panel.getByRole('button', { name: 'Lompat' }).click();
  expect(await clockTime(page)).toBe('07:40:00');
  await panel.getByRole('button', { name: 'Insiden' }).click();
  expect(await clockTime(page)).toMatch(/^07:04:5/);
  await expect(panel.getByRole('button', { name: 'Jeda' })).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Lihat waktu nyata' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Masuk' })).toHaveCount(0);
});

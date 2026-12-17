import { readFileSync } from 'node:fs';
import { expect, setLang, skipSplash, test } from './helpers';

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

test('mock mode replays fixture, controls disabled, cleared alerts stay', async ({ page }) => {
  test.setTimeout(75_000);
  await skipSplash(page);
  await setLang(page, 'id');
  await page.goto('/?mockRate=600');
  const clock = page.locator('.sign-clock');
  await expect(clock).toHaveText(/\d\d:\d\d:\d\d/);
  const first = toSeconds((await clock.textContent())!);

  await expect(page.getByText('Mode rekaman: data diputar ulang dari berkas, kontrol nonaktif')).toBeVisible();

  const controls = page.locator('[data-area=controls]');
  const fields = controls.locator('button, input, select');
  expect(await fields.count()).toBeGreaterThan(0);
  for (const el of await fields.all()) await expect(el).toBeDisabled();

  const alerts = page.locator('[data-area=alerts]');
  await expect
    .poll(
      async () => {
        const t = toSeconds((await clock.textContent())!);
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

  const last = toSeconds((await clock.textContent())!);
  expect(last).not.toBe(first);
});

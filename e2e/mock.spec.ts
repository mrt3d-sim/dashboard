import { expect, setLang, skipSplash, test } from './helpers';

test.use({ viewport: { width: 1280, height: 800 } });

const toSeconds = (t: string) => {
  const [h, m, s] = t.split(':').map(Number);
  return h! * 3600 + m! * 60 + s!;
};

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

  await expect(alerts.getByText('Eskalator 2, peron tidak beroperasi')).toHaveCount(1);
  await expect(alerts.getByText('Peron jalur 1 padat')).toHaveCount(2);
  await expect(alerts.getByText('Peron jalur 2 padat')).toHaveCount(1);
  await expect(alerts.getByText('Selesai', { exact: true })).toHaveCount(4);

  const last = toSeconds((await clock.textContent())!);
  expect(last).not.toBe(first);
});

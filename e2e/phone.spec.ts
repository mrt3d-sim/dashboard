import { readFileSync } from 'node:fs';
import { devices } from '@playwright/test';
import { expect, expectDisclaimer, setLang, skipSplash, test, waitPopulated } from './helpers';

// The phone's size, touch and agent on the project's Chromium; emulation has no safe-area inset (test/redesign.test.ts checks the CSS uses it).
const phone = (name: string) => {
  const { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch } = devices[name]!;
  return { viewport, userAgent, deviceScaleFactor, isMobile, hasTouch };
};

// Not the 320 px iPhone SE: the one-line disclaimer is designed down to 360 px (decision 142).
for (const name of ['iPhone 15', 'Pixel 7']) {
  test.describe(name, () => {
    test.use(phone(name));

    for (const lang of ['id', 'en'] as const) {
      test(`tab bar sits above the disclaimer, every label whole (${lang})`, async ({ page }) => {
        await skipSplash(page);
        await setLang(page, lang);
        await page.goto('/');
        await waitPopulated(page);
        await expectDisclaimer(page.getByRole('contentinfo'), lang);
        const rail = page.getByRole('navigation', { name: lang === 'id' ? 'Navigasi' : 'Navigation' });
        await expect(rail).toBeInViewport({ ratio: 1 });
        const geo = await rail.evaluate((nav) => {
          const bar = nav.getBoundingClientRect();
          const disc = document.querySelector('.disclaimer-fixed')!.getBoundingClientRect();
          return {
            railOverDisc: bar.bottom <= disc.top + 0.5,
            discAtBottom: Math.abs(disc.bottom - innerHeight) < 0.5,
            labels: Array.from(nav.querySelectorAll<HTMLElement>('.rail-item')).map((item) => {
              const label = item.querySelector<HTMLElement>('.rail-label')!;
              const r = label.getBoundingClientRect();
              const c = item.getBoundingClientRect();
              const top = document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2);
              return {
                text: label.textContent,
                whole: label.scrollWidth <= label.clientWidth && label.scrollHeight <= label.clientHeight,
                inside: r.top >= bar.top && r.bottom <= Math.min(bar.bottom, disc.top) + 0.5 && r.left >= c.left && r.right <= c.right,
                hit: top !== null && item.contains(top),
              };
            }),
          };
        });
        expect(geo.railOverDisc).toBe(true);
        expect(geo.discAtBottom).toBe(true);
        for (const l of geo.labels) expect(l, l.text ?? '').toMatchObject({ whole: true, inside: true, hit: true });
        await page.screenshot({ path: `test-results/phone-${name.replaceAll(' ', '-')}-${lang}.png` });
      });
    }

    test('occupancy chart: no label cut at the edge of the scrolled view', async ({ page }) => {
      await skipSplash(page);
      await page.goto('/');
      await waitPopulated(page);
      const chart = page.locator('[data-area=occupancy]');
      await chart.getByRole('radio', { name: '2 jam' }).click();
      await expect(chart.locator('.g-head').first()).toBeAttached();
      const scroller = chart.locator('.chart-scroll');
      const cut = (labels: string) =>
        scroller.evaluate((sc, sel) => {
          const view = sc.getBoundingClientRect();
          return Array.from(sc.querySelectorAll(sel))
            .filter((t) => {
              const r = t.getBoundingClientRect();
              return r.left < view.left - 0.5 || r.right > view.right + 0.5;
            })
            .map((t) => t.textContent);
        }, labels);
      expect(await scroller.evaluate((sc) => sc.scrollWidth > sc.clientWidth)).toBe(true);
      await expect.poll(() => cut('.g-head, .g-axis, .g-now-lbl, .g-inc-lbl')).toEqual([]);
      const onNow = () =>
        scroller.evaluate((sc) => {
          const now = sc.querySelector('.g-now')!.getBoundingClientRect().left;
          return Array.from(sc.querySelectorAll('.g-head, .g-inc-lbl'))
            .filter((t) => t.getBoundingClientRect().left < now && t.getBoundingClientRect().right > now)
            .map((t) => t.textContent);
        });
      await expect.poll(onNow).toEqual([]);
      // Scrolled back in time the now label may run off the right; headways and times never get cut.
      await scroller.evaluate((sc) => sc.scrollBy(-97, 0));
      await expect.poll(() => cut('.g-head, .g-axis, .g-inc-lbl')).toEqual([]);
    });
  });
}

for (const width of [390, 360]) {
  for (const lang of ['id', 'en'] as const) {
    test(`${width} px: the mode chip shows the whole word and the speed (${lang})`, async ({ page }) => {
      await page.setViewportSize({ width, height: 780 });
      await skipSplash(page);
      await setLang(page, lang);
      await page.goto('/');
      await waitPopulated(page);
      const t = JSON.parse(readFileSync(`src/i18n/${lang}.json`, 'utf8')) as Record<string, string>;
      for (const text of [t['mode.recording']!, t['mode.realtime']!, t['mode.paused']!, t['mode.disconnected']!, t['mode.simulated']!.replace('{n}', '60')]) {
        const label = page.locator('.mode-label');
        const whole = await label.evaluate((el, word) => {
          el.textContent = word;
          return el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight;
        }, text);
        expect(whole, text).toBe(true);
      }
      expect(await page.locator('.header').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    });
  }
}

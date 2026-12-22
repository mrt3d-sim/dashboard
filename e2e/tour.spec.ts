import AxeBuilder from '@axe-core/playwright';
import { expect, expectDisclaimer, setLang, skipSplash, test, waitPopulated } from './helpers';

/** What each step is about; the outline has to be on something that is there. */
const ABOUT = {
  desktop: ['.kpis', '[data-area=occupancy]', '[data-area=alerts]', '[data-area=controls]', '.clock', '.rail'],
  phone: ['.kpis', '[data-area=occupancy]', '[data-area=alerts]', '.rail-item[href="#controls"]', '.clock', '.rail'],
};

for (const [name, viewport, lang] of [
  ['desktop', { width: 1280, height: 800 }, 'id'],
  ['phone', { width: 390, height: 844 }, 'en'],
] as const) {
  test(`first visit, ${name}: six steps, each outlines what it is about, in view and clear of the card and the disclaimer`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await skipSplash(page);
    await setLang(page, lang);
    // A person's browser: the tour does not open for a script.
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));
    await page.goto('/');
    await waitPopulated(page);
    const card = page.locator('.tour');
    await expect(card).toBeVisible();
    for (const [i, sel] of ABOUT[name].entries()) {
      await expect(card).toContainText(lang === 'id' ? `Langkah ${i + 1} dari 6` : `Step ${i + 1} of 6`);
      const target = page.locator(sel).first();
      await expect(target).toHaveCSS('outline-style', 'solid');
      await expect(target).toHaveCSS('outline-width', '3px');
      await expect(target).toBeInViewport();
      await expect(card).toBeInViewport({ ratio: 1 });
      await expectDisclaimer(page.getByRole('contentinfo'), lang);
      const seen = await target.evaluate((el) => {
        const box = el.getBoundingClientRect();
        const over = document.querySelector('.tour')!.getBoundingClientRect();
        // The top of the thing stands clear of the card.
        return box.top < over.top - 24 || box.top >= over.bottom || box.left >= over.right || box.right <= over.left;
      });
      expect(seen, `step ${i + 1} is behind the card`).toBe(true);
      await page.screenshot({ path: `test-results/tour-${name}-${i + 1}.png` });
      if (i === 0) {
        const { violations } = await new AxeBuilder({ page }).include('.tour').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
        expect(violations).toEqual([]);
      }
      await card.locator('.btn-primary').click();
    }
    await expect(card).toHaveCount(0);
    await page.reload();
    await waitPopulated(page);
    await page.waitForTimeout(1200);
    await expect(card).toHaveCount(0);
  });
}

test('Bantuan opens the tour again from any view, and not by itself for a script', async ({ page }) => {
  await skipSplash(page);
  await page.goto('/#facilities');
  await waitPopulated(page);
  await expect(page.locator('.tour')).toHaveCount(0);
  await page.getByRole('button', { name: 'Bantuan' }).click();
  await page.getByRole('button', { name: 'Buka tur' }).click();
  await expect(page.getByRole('dialog', { name: 'Angka utama stasiun' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: 'Stasiun' })).toBeVisible();
  // The recording starts the page afresh; the tour stays where it was.
  await page.getByRole('button', { name: 'Lanjut' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.tour')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Bantuan' })).toBeFocused();
});

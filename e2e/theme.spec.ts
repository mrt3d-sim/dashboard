import { expect, skipSplash, test } from './helpers';

const bg = { light: 'rgb(242, 244, 243)', dark: 'rgb(16, 21, 20)' } as const;

test('theme: follows the system, then the menu choice, and paints it before the app starts', async ({ page }) => {
  await skipSplash(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  const body = page.locator('body');
  await expect(body).toHaveCSS('background-color', bg.dark);
  await expect(page.locator('.brand-logo img')).toHaveAttribute('src', /logo-dark/);

  await page.getByRole('button', { name: /^Tema/ }).click();
  await page.getByRole('menuitemradio', { name: 'Terang' }).click();
  await expect(body).toHaveCSS('background-color', bg.light);
  await expect(page.locator('.brand-logo img')).toHaveAttribute('src', /logo-light/);

  // No flash: the stored theme is on <html> with the app's script held back.
  await page.route('**/assets/*.js', (r) => r.abort());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

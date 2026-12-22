import { expect, test } from './helpers';

// The hosted page may run scripts from its own files only, plus the splash's wasm (platform/deploy/Caddyfile).
test('nothing on the page needs an inline script: splash, theme, views', async ({ page }) => {
  await page.route((url) => url.pathname === '/', async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': "script-src 'self' 'wasm-unsafe-eval'" } });
  });
  await page.addInitScript(() => {
    const w = window as Window & { __refused?: string[] };
    w.__refused = [];
    document.addEventListener('securitypolicyviolation', (e) => w.__refused!.push(`${e.effectiveDirective} ${e.blockedURI} ${e.sourceFile}`));
  });
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));

  await page.goto('/?theme=dark&lang=en');
  await expect(page.locator('.splash canvas')).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('.splash')).toHaveCount(0, { timeout: 5000 });
  await page.keyboard.press('6');
  await expect(page.getByRole('heading', { level: 1, name: 'Controls' })).toBeVisible();
  expect(errors).toEqual([]);
  expect(await page.evaluate(() => (window as Window & { __refused?: string[] }).__refused)).toEqual([]);
  // The policy is on: the browser refuses an inline script.
  await page.evaluate(() => {
    const s = document.createElement('script');
    s.textContent = 'window.__inline = true';
    document.head.append(s);
  });
  expect(await page.evaluate(() => '__inline' in window)).toBe(false);
});

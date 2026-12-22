import type { Page } from '@playwright/test';
import { expect, skipSplash, test } from './helpers';

const bg = { light: 'rgb(255, 255, 255)', dark: 'rgb(16, 21, 20)' } as const;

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

test('?theme=&lang= from another app: stored, painted first, stripped; focus and the hash stay (decision 144)', async ({ page }) => {
  await skipSplash(page);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.route('**/assets/*.js', (r) => r.abort());
  await page.goto('/?theme=dark&focus=ESC-P2&lang=en#trains', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  expect(new URL(page.url()).search + new URL(page.url()).hash).toBe('?focus=ESC-P2#trains');
  expect(await page.evaluate(() => [localStorage.getItem('theme'), localStorage.getItem('lang')])).toEqual(['dark', 'en']);

  await page.unroute('**/assets/*.js');
  await page.goto('/?theme=neon&lang=fr');
  await expect(page.locator('body')).toHaveCSS('background-color', bg.dark);
  await expect(page.getByRole('button', { name: 'Language: English' })).toBeVisible();
  expect(new URL(page.url()).search).toBe('');
});

test('links to the viewer and the landing page carry the current theme and language (decision 144)', async ({ page }) => {
  await skipSplash(page);
  await page.goto('/');
  const viewer = page.getByRole('link', { name: 'Buka tampilan 3D' });
  const web = page.locator('a.brand');
  await expect(viewer).toHaveAttribute('href', /^http:\/\/localhost:5174\/\?replay=\d+&theme=system&lang=id$/);
  await expect(viewer).toHaveAttribute('target', 'mrt3d-viewer');
  await page.getByRole('button', { name: /^Tema/ }).click();
  await page.getByRole('menuitemradio', { name: 'Gelap' }).click();
  await page.getByRole('button', { name: 'Bahasa: Bahasa Indonesia' }).click();
  await page.getByRole('menuitemradio', { name: 'English' }).click();
  await expect(page.getByRole('link', { name: 'Open 3D view' })).toHaveAttribute('href', /^http:\/\/localhost:5174\/\?replay=\d+&theme=dark&lang=en$/);
  await expect(web).toHaveAttribute('href', 'http://localhost:4321/?theme=dark&lang=en');
  await page.goto('/#facilities/ESC-P2');
  await expect(page.getByRole('link', { name: /^Show in 3D/ }).first()).toHaveAttribute('href', /^http:\/\/localhost:5174\/\?focus=[\w-]+&replay=\d+&theme=dark&lang=en$/);
});

/** Records each view transition and the durations of its animations once they start. */
const watchFades = (page: Page) =>
  page.evaluate(() => {
    const w = window as Window & { __fades?: number[][] };
    w.__fades = [];
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = ((cb: () => void) => {
      const vt = start(cb);
      const seen: number[] = [];
      w.__fades!.push(seen);
      void vt.ready.then(() => {
        for (const a of document.getAnimations()) {
          if ((a.effect as KeyframeEffect | null)?.pseudoElement?.startsWith('::view-transition')) seen.push(Number(a.effect!.getTiming().duration));
        }
      });
      return vt;
    }) as typeof document.startViewTransition;
  });
const fades = (page: Page) => page.evaluate(() => (window as Window & { __fades?: number[][] }).__fades);

test('a theme change cross-fades over 200 ms; the first paint does not', async ({ page }) => {
  await skipSplash(page);
  await page.goto('/');
  await expect(page.locator('main [data-area]').first()).toBeVisible();
  expect(await page.evaluate(() => document.getAnimations().filter((a) => (a.effect as KeyframeEffect | null)?.pseudoElement?.startsWith('::view-transition')).length)).toBe(0);
  await watchFades(page);
  await page.getByRole('button', { name: /^Tema/ }).click();
  await page.getByRole('menuitemradio', { name: 'Gelap' }).click();
  await expect.poll(async () => (await fades(page))?.[0]?.length ?? 0).toBeGreaterThan(0);
  const [only, ...more] = (await fades(page))!;
  expect(more).toEqual([]);
  expect(new Set(only)).toEqual(new Set([200]));
  await expect(page.locator('body')).toHaveCSS('background-color', bg.dark);
});

test('under reduced motion the theme switches at once', async ({ page }) => {
  await skipSplash(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await watchFades(page);
  await page.getByRole('button', { name: /^Tema/ }).click();
  await page.getByRole('menuitemradio', { name: 'Gelap' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(await fades(page)).toEqual([]);
});

import { test as base, expect, type Page } from '@playwright/test';

export async function skipSplash(page: Page): Promise<void> {
  await page.addInitScript(() => sessionStorage.setItem('splashSeen', '1'));
}

export async function setLang(page: Page, lang: 'id' | 'en'): Promise<void> {
  await page.addInitScript((l) => localStorage.setItem('lang', l), lang);
}

export const DISCLAIMER_EN = 'Concept/demo — not an official MRT Jakarta product; data simulated.';
export const DISCLAIMER_ID = 'Konsep/demo — bukan produk resmi MRT Jakarta; data disimulasikan.';

const LOCAL = new Set(['localhost', '127.0.0.1']);

export const test = base.extend<{ external: string[] }>({
  external: [
    async ({ page }, use) => {
      const blocked: string[] = [];
      await page.route(
        (url) => url.protocol.startsWith('http') && !LOCAL.has(url.hostname),
        async (route) => {
          blocked.push(route.request().url());
          await route.abort();
        },
      );
      await use(blocked);
      expect(blocked, 'requests to non-local hosts').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

import { test as base, expect, type Locator, type Page } from '@playwright/test';

export async function skipSplash(page: Page): Promise<void> {
  await page.addInitScript(() => sessionStorage.setItem('splashSeen', '1'));
}

export async function setLang(page: Page, lang: 'id' | 'en'): Promise<void> {
  await page.addInitScript((l) => localStorage.setItem('lang', l), lang);
}

/** The live build's stream; a page that does not route it has no connection. */
export const STREAM = /\/api\/v1\/stream$/;

type Login = 'operator' | 'owner' | 'viewer';

/** Cookies as auth sets them (e2e/fake-auth.ts); `expired`: the access token has run out, `gone`: the refresh has too. */
export async function signIn(page: Page, login: Login, state: 'valid' | 'expired' | 'gone' = 'valid'): Promise<void> {
  const cookie = { domain: 'localhost', httpOnly: true, sameSite: 'Lax' } as const;
  await page.context().clearCookies();
  await page.context().addCookies([
    ...(state === 'valid' ? [{ ...cookie, name: 'mrt3d_access', value: login, path: '/' }] : []),
    { ...cookie, name: 'mrt3d_refresh', value: state === 'gone' ? 'gone' : login, path: '/v1/session' },
  ]);
}

/** The clock as `HH:MM:SS`, whatever the language's separator. */
export async function clockTime(page: Page): Promise<string> {
  return (await page.locator('.clock-sim').textContent())!.replace(' WIB', '').replaceAll('.', ':');
}

export async function waitPopulated(page: Page): Promise<void> {
  await expect(page.locator('.clock-sim')).toHaveText(/^\d\d([.:]\d\d){2} WIB$/);
  await expect(page.locator('main [data-area]').first()).toBeVisible();
}

export const DISCLAIMER_EN = 'Concept/demo — not an official MRT Jakarta product; data simulated.';
export const DISCLAIMER_ID = 'Konsep/demo — bukan produk resmi MRT Jakarta; data disimulasikan.';

/** NFR-10, decision 142: the active language's line only, in full view, on one line in a 32 px bar, nothing cut off. */
export async function expectDisclaimer(scope: Locator, lang: 'id' | 'en'): Promise<void> {
  const [shown, other] = lang === 'id' ? [DISCLAIMER_ID, DISCLAIMER_EN] : [DISCLAIMER_EN, DISCLAIMER_ID];
  const line = scope.getByText(shown, { exact: true });
  await expect(line).toBeInViewport({ ratio: 1 });
  await expect(line).toHaveAttribute('lang', lang);
  await expect(scope.page().getByText(other)).toHaveCount(0);
  const geo = await line.evaluate((p) => {
    const bar = p.closest('.disclaimer-bar')!;
    const text = document.createRange();
    text.selectNodeContents(p);
    const box = bar.getBoundingClientRect();
    return {
      height: box.height,
      lines: new Set(Array.from(text.getClientRects()).map((r) => Math.round(r.top))).size,
      inside: text.getBoundingClientRect().right <= box.right && bar.scrollWidth <= bar.clientWidth,
    };
  });
  expect(geo).toEqual({ height: 32, lines: 1, inside: true });
}

/** Choices of the accessibility panel, as another app left them in the cookie of all apps. */
export async function choose(page: Page, prefs: string): Promise<void> {
  await page.context().addCookies([{ name: 'mrt3d_prefs', value: prefs, domain: 'localhost', path: '/' }]);
}

/** Text that is cut off, broken inside a word, out of its box or over other text, and a page wider than the window: one line each. */
export async function layoutFaults(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out = new Set<string>();
    const over = document.documentElement.scrollWidth - innerWidth;
    if (over > 0) out.add(`the page is ${over} px too wide`);
    const seen: { text: string; layer: Element | null; l: number; r: number; t: number; b: number }[] = [];
    const nodes = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
      const el = node.parentElement!;
      const text = node.nodeValue!.trim().slice(0, 40);
      if (!text || el.closest('.sr-only, title, script, style') || !el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const svg = el instanceof SVGElement;
      const lines = new Set(Array.from(range.getClientRects()).map((r) => Math.round(r.top))).size;
      if (!svg && lines > node.nodeValue!.trim().split(/\s+/).length) out.add(`"${text}" broken inside a word`);
      for (const rect of svg ? [el.getBoundingClientRect()] : Array.from(range.getClientRects())) {
        // The letters, not the line they stand on.
        const half = svg ? rect.height * 0.35 : parseFloat(getComputedStyle(el).fontSize) * 0.4;
        const middle = (rect.top + rect.bottom) / 2;
        const box = { text, layer: null as Element | null, l: rect.left, r: rect.right, t: middle - half, b: middle + half };
        for (let a: Element | null = el; a && a !== document.body; a = a.parentElement) {
          const { position, overflowX, overflowY } = getComputedStyle(a);
          const edge = a.getBoundingClientRect();
          if (/auto|scroll/.test(overflowX + overflowY)) {
            // What is out of view here can be scrolled to.
            box.l = Math.max(box.l, edge.left);
            box.r = Math.min(box.r, edge.right);
            box.t = Math.max(box.t, edge.top);
            box.b = Math.min(box.b, edge.bottom);
          } else if (box.r > box.l && box.b > box.t) {
            const x = Math.max(edge.left - box.l, box.r - edge.right);
            const y = Math.max(edge.top - box.t, box.b - edge.bottom);
            const hides = overflowX !== 'visible' || overflowY !== 'visible';
            const framed = a.matches('button, a, th, td, .status-badge, .control-result, .toast, .select, .disclaimer-bar');
            // The scale of the chart is drawn over the edge of its row.
            if ((hides || framed) && Math.max(x, y) > 1 && !el.closest('.chart-scale')) out.add(`"${text}" out of ${a.tagName} ${a.getAttribute('class')}`);
          }
          if (!box.layer && (/fixed|sticky/.test(position) || a.matches('.menu, .chart-readout'))) box.layer = a;
        }
        if (box.r - box.l > 1 && box.b - box.t > 1) seen.push(box);
      }
    }
    for (const [i, a] of seen.entries()) {
      for (const b of seen.slice(i + 1)) {
        if (a.layer === b.layer && Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1) out.add(`"${a.text}" over "${b.text}"`);
      }
    }
    return Array.from(out);
  });
}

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

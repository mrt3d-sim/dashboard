import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppContextProvider } from '../AppContext';
import { A11yMenu } from '../header/A11yMenu';
import { CHOICES, WORDS } from '../header/a11y.js';
import { I18nProvider } from '../i18n/I18nProvider';
import { makeApp } from '../testApp';
import { setTheme } from '../theme/theme';
import { lessMotion } from './a11y';

const { dataset } = document.documentElement;
const CONTRAST = '(prefers-contrast: more)';
const MOTION = '(prefers-reduced-motion: reduce)';

/** public/head.js, which index.html loads before first paint. */
const runHeadScript = () => new Function(readFileSync(resolve(__dirname, '../../public/head.js'), 'utf8'))();
/** The cookie of all apps, as another one of them left it. */
const setCookie = (value: string, maxAge = 60) => {
  document.cookie = `mrt3d_prefs=${value}; path=/; max-age=${maxAge}`;
};

/** What the visitor's system asks for; the result changes it while the page is open. */
function systemAsks(...queries: string[]) {
  const lists = new Map<string, MediaQueryList>();
  vi.stubGlobal('matchMedia', (query: string) => {
    if (!lists.has(query)) lists.set(query, Object.assign(new EventTarget(), { matches: queries.includes(query) }) as MediaQueryList);
    return lists.get(query);
  });
  return (query: string, matches: boolean) => act(() => void Object.assign(lists.get(query)!, { matches }).dispatchEvent(new Event('change')));
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
  setCookie('', 0);
  runHeadScript();
});

describe('head script: accessibility choices (decision 635)', () => {
  it.each(Object.entries(CHOICES).flatMap(([name, values]) => values.map((value) => [name, value])))('puts %s=%s of the shared panel on <html> before the first paint', (name, value) => {
    setCookie(`theme=sim&${name}=${value}`);
    runHeadScript();
    expect({ ...dataset }).toEqual({ [name!]: value });
  });

  it('puts nothing there that it does not know', () => {
    setCookie('text=huge&contrast=less&motion=1&links=&extra=1');
    runHeadScript();
    expect({ ...dataset }).toEqual({});
  });

  it('what the system asks for counts without a choice, writes no cookie, and no choice switches it off', () => {
    const change = systemAsks(CONTRAST, MOTION);
    setCookie('contrast=less');
    runHeadScript();
    expect({ ...dataset }).toEqual({ contrast: 'more', motion: 'less' });
    expect(document.cookie).toBe('mrt3d_prefs=contrast=less');
    window.sharePref('contrast', '');
    window.sharePref('motion', '');
    expect({ ...dataset }).toEqual({ contrast: 'more', motion: 'less' });
    change(MOTION, false);
    expect({ ...dataset }).toEqual({ contrast: 'more' });
  });

  it('keeps the keys of the others: theme, language, and what this app does not know', () => {
    setCookie('theme=dark&lang=en&rate=125');
    window.sharePref('text', 'large');
    expect(document.cookie).toBe('mrt3d_prefs=theme=dark&lang=en&rate=125&text=large');
    act(() => setTheme('light'));
    expect(document.cookie).toBe('mrt3d_prefs=theme=light&lang=en&rate=125&text=large');
    expect(dataset['text']).toBe('large');
    window.sharePref('text', '');
    expect(document.cookie).toBe('mrt3d_prefs=theme=light&lang=en&rate=125');
    expect(dataset['text']).toBeUndefined();
    act(() => setTheme('system'));
  });

  it('holds for the open page in a browser that keeps no cookies, and is not kept elsewhere', () => {
    vi.spyOn(document, 'cookie', 'get').mockReturnValue('');
    window.sharePref('text', 'large');
    window.sharePref('links', 'underline');
    act(() => void window.dispatchEvent(new Event('focus')));
    expect({ ...dataset }).toEqual({ text: 'large', links: 'underline' });
    expect(localStorage.getItem('text')).toBeNull();
  });
});

describe('A11yMenu: the shared panel under its button', () => {
  const { title, motion, more } = WORDS.id;
  const show = async (lang: 'id' | 'en' = 'id') => {
    document.documentElement.lang = lang;
    render(
      <I18nProvider initialLang={lang}>
        <AppContextProvider value={makeApp({ config: { ...makeApp().config, webUrl: 'http://web.test/' } })}>
          <A11yMenu />
        </AppContextProvider>
      </I18nProvider>,
    );
    const button = screen.getByRole('button', { name: WORDS[lang].title });
    expect(screen.queryByRole('dialog')).toBeNull();
    await userEvent.click(button);
    return button;
  };

  it('opens with the focus on it, a choice counts at once, and Escape leads back to the button', async () => {
    const button = await show();
    expect(screen.getByRole('dialog', { name: title! })).toHaveFocus();
    expect(button).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(screen.getByRole('switch', { name: motion! }));
    expect(lessMotion()).toBe(true);
    expect(document.cookie).toBe('mrt3d_prefs=motion=less');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(button).toHaveFocus();
  });

  it('leads to the page about accessibility in the language and theme of the moment', async () => {
    await show('en');
    const link = screen.getByRole('link', { name: WORDS.en.more! });
    expect(link).toHaveAttribute('href', 'http://web.test/en/accessibility/?theme=system&lang=en');
    act(() => setTheme('dark'));
    expect(screen.getByRole('link', { name: WORDS.en.more! })).toHaveAttribute('href', 'http://web.test/en/accessibility/?theme=dark&lang=en');
    act(() => setTheme('system'));
    document.documentElement.lang = 'id';
    expect(await screen.findByRole('link', { name: more! })).toHaveAttribute('href', 'http://web.test/aksesibilitas/?theme=system&lang=id');
  });
});

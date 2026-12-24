import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppContextProvider } from '../AppContext';
import { A11yMenu } from '../header/A11yMenu';
import en from '../i18n/en.json';
import id from '../i18n/id.json';
import { I18nProvider, type Lang } from '../i18n/I18nProvider';
import { makeApp } from '../testApp';
import { setTheme } from '../theme/theme';
import { lessMotion, setA11y } from './a11y';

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
  it('puts each known choice on <html> before the first paint, and nothing it does not know', () => {
    setCookie('theme=sim&text=larger&contrast=more&motion=less&links=underline&focus=strong&view=text');
    runHeadScript();
    expect({ ...dataset }).toEqual({ text: 'larger', contrast: 'more', motion: 'less', links: 'underline', focus: 'strong', view: 'text' });
    setCookie('text=huge&contrast=less&motion=1&links=&announce=off&extra=1');
    runHeadScript();
    expect({ ...dataset }).toEqual({});
  });

  it('what the system asks for counts without a choice, writes no cookie, and no choice switches it off', () => {
    const change = systemAsks(CONTRAST, MOTION);
    setCookie('contrast=less');
    runHeadScript();
    expect({ ...dataset }).toEqual({ contrast: 'more', motion: 'less' });
    expect(document.cookie).toBe('mrt3d_prefs=contrast=less');
    act(() => setA11y({ contrast: '', motion: '' }));
    expect({ ...dataset }).toEqual({ contrast: 'more', motion: 'less' });
    change(MOTION, false);
    expect({ ...dataset }).toEqual({ contrast: 'more' });
  });

  it('keeps the keys of the others: theme, language, and what this app does not know', () => {
    setCookie('theme=dark&lang=en&announce=off');
    act(() => setA11y({ text: 'large' }));
    expect(document.cookie).toBe('mrt3d_prefs=theme=dark&lang=en&announce=off&text=large');
    act(() => setTheme('light'));
    expect(document.cookie).toBe('mrt3d_prefs=theme=light&lang=en&announce=off&text=large');
    expect(dataset['text']).toBe('large');
    act(() => setA11y({ text: '' }));
    expect(document.cookie).toBe('mrt3d_prefs=theme=light&lang=en&announce=off');
    expect(dataset['text']).toBeUndefined();
    act(() => setTheme('system'));
  });

  it('holds for the open page in a browser that keeps no cookies, and is not kept elsewhere', () => {
    vi.spyOn(document, 'cookie', 'get').mockReturnValue('');
    act(() => setA11y({ text: 'large' }));
    act(() => setA11y({ links: 'underline' }));
    act(() => void window.dispatchEvent(new Event('focus')));
    expect({ ...dataset }).toEqual({ text: 'large', links: 'underline' });
    expect(localStorage.getItem('text')).toBeNull();
  });
});

function openMenu(lang: Lang = 'id') {
  render(
    <I18nProvider initialLang={lang}>
      <AppContextProvider value={makeApp({ config: { ...makeApp().config, webUrl: 'http://web.test/' } })}>
        <A11yMenu />
      </AppContextProvider>
    </I18nProvider>,
  );
  return userEvent.click(screen.getByRole('button', { name: (lang === 'id' ? id : en)['a11y.title'] }));
}

describe('A11yMenu', () => {
  it('every choice is a named switch or size, shown and kept at once', async () => {
    await openMenu();
    await userEvent.click(screen.getByRole('radio', { name: id['a11y.text.larger'] }));
    expect(screen.getByRole('radio', { name: id['a11y.text.larger'] })).toBeChecked();
    for (const key of ['contrast', 'motion', 'links', 'focus', 'view'] as const) {
      const choice = screen.getByRole('switch', { name: id[`a11y.${key}`] });
      expect(choice).not.toBeChecked();
      await userEvent.click(choice);
      expect(choice).toBeChecked();
    }
    expect(document.cookie).toBe('mrt3d_prefs=text=larger&contrast=more&motion=less&links=underline&focus=strong&view=text');
    expect(lessMotion()).toBe(true);
    await userEvent.click(screen.getByRole('switch', { name: id['a11y.motion'] }));
    expect(lessMotion()).toBe(false);
    expect(screen.getByRole('switch', { name: id['a11y.view'] })).toHaveAccessibleDescription(id['a11y.view.hint']);
  });

  it('a switch that the device asks for is on, says why, and does nothing', async () => {
    const change = systemAsks(CONTRAST);
    runHeadScript();
    await openMenu();
    const contrast = screen.getByRole('switch', { name: id['a11y.contrast'] });
    expect(contrast).toBeChecked();
    expect(contrast).toHaveAttribute('aria-disabled', 'true');
    expect(contrast).toHaveAccessibleDescription(id['a11y.system']);
    await userEvent.click(contrast);
    expect(contrast).toBeChecked();
    expect(document.cookie).toBe('');
    change(CONTRAST, false);
    expect(contrast).not.toBeChecked();
    expect(contrast).not.toHaveAttribute('aria-disabled');
  });

  it('chosen here and asked for by the device: once the device stops, the switch works again', async () => {
    setCookie('contrast=more');
    const change = systemAsks(CONTRAST);
    runHeadScript();
    await openMenu();
    const contrast = screen.getByRole('switch', { name: id['a11y.contrast'] });
    expect(contrast).toHaveAttribute('aria-disabled', 'true');
    change(CONTRAST, false);
    expect(contrast).toBeChecked();
    await userEvent.click(contrast);
    expect(contrast).not.toBeChecked();
  });

  it('follows another tab, and "Reset all" leaves theme, language and the announcements of the 3D view alone', async () => {
    await openMenu();
    setCookie('theme=dark&lang=id&announce=off&text=large&view=text');
    act(() => void window.dispatchEvent(new Event('focus')));
    expect(screen.getByRole('radio', { name: id['a11y.text.large'] })).toBeChecked();
    expect(screen.getByRole('switch', { name: id['a11y.view'] })).toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: id['a11y.reset'] }));
    expect(document.cookie).toBe('mrt3d_prefs=theme=dark&lang=id&announce=off');
    expect(screen.getByRole('radio', { name: id['a11y.text.normal'] })).toBeChecked();
    act(() => setTheme('system'));
  });

  it.each([
    ['id', id, 'http://web.test/aksesibilitas/?theme=system&lang=id'],
    ['en', en, 'http://web.test/en/accessibility/?theme=system&lang=en'],
  ] as const)('leads to the page about accessibility: %s', async (lang, catalog, href) => {
    await openMenu(lang);
    expect(screen.getByRole('link', { name: catalog['a11y.page'] })).toHaveAttribute('href', href);
  });
});

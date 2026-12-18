import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyTheme, readTheme, setTheme, useTheme } from './theme';

function Probe() {
  const { pref, resolved } = useTheme();
  return <p>{`${pref}/${resolved}`}</p>;
}

describe('theme', () => {
  afterEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset['theme'];
  });

  it('defaults to system and ignores junk in storage', () => {
    expect(readTheme()).toBe('system');
    localStorage.setItem('theme', 'neon');
    expect(readTheme()).toBe('system');
  });

  it('sets data-theme only for light and dark', () => {
    applyTheme('dark');
    expect(document.documentElement.dataset['theme']).toBe('dark');
    applyTheme('system');
    expect(document.documentElement.dataset['theme']).toBeUndefined();
  });

  it('persists the choice and re-renders readers', () => {
    render(<Probe />);
    act(() => setTheme('dark'));
    expect(screen.getByText('dark/dark')).toBeInTheDocument();
    expect(localStorage.getItem('theme')).toBe('dark');
    act(() => setTheme('system'));
    // jsdom has no matchMedia: system resolves to light.
    expect(screen.getByText('system/light')).toBeInTheDocument();
  });
});

describe('theme cross-fade (decision 144)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(document, 'startViewTransition');
    localStorage.clear();
    delete document.documentElement.dataset['theme'];
  });

  const stub = (reduce: boolean) => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: reduce && q.includes('reduced-motion'), addEventListener() {}, removeEventListener() {} }));
    const start = vi.fn((update: () => void) => update());
    Object.defineProperty(document, 'startViewTransition', { value: start, configurable: true });
    return start;
  };

  it('a choice runs in a view transition', () => {
    const start = stub(false);
    setTheme('dark');
    expect(start).toHaveBeenCalledOnce();
    expect(document.documentElement.dataset['theme']).toBe('dark');
  });

  it('switches at once under reduced motion', () => {
    const start = stub(true);
    setTheme('dark');
    expect(start).not.toHaveBeenCalled();
    expect(document.documentElement.dataset['theme']).toBe('dark');
  });
});

/** The inline head script of index.html, run as the browser runs it before first paint. */
function runHeadScript(url: string): void {
  const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf8');
  const code = /<script>([\s\S]*?)<\/script>/.exec(html)![1]!;
  history.replaceState(null, '', url);
  new Function(code)();
}

describe('index.html head script (decision 144)', () => {
  afterEach(() => {
    localStorage.clear();
    delete document.documentElement.dataset['theme'];
    document.documentElement.lang = 'id';
    history.replaceState(null, '', '/');
  });

  it('stores ?theme=&lang=, applies them, and strips only those two', () => {
    localStorage.setItem('theme', 'light');
    runHeadScript('/?mockRate=10&theme=dark&focus=ESC-P2&lang=en#trains');
    expect(localStorage.getItem('theme')).toBe('dark');
    expect(localStorage.getItem('lang')).toBe('en');
    expect(document.documentElement.dataset['theme']).toBe('dark');
    expect(document.documentElement.lang).toBe('en');
    expect(location.pathname + location.search + location.hash).toBe('/?mockRate=10&focus=ESC-P2#trains');
    expect(readTheme()).toBe('dark');
  });

  it('system is stored and leaves data-theme off', () => {
    localStorage.setItem('theme', 'dark');
    runHeadScript('/?theme=system');
    expect(localStorage.getItem('theme')).toBe('system');
    expect(document.documentElement.dataset['theme']).toBeUndefined();
    expect(location.search).toBe('');
  });

  it('ignores invalid values, keeps the stored ones, and still cleans the address bar', () => {
    localStorage.setItem('theme', 'light');
    localStorage.setItem('lang', 'en');
    runHeadScript('/?theme=neon&lang=fr#controls');
    expect(localStorage.getItem('theme')).toBe('light');
    expect(localStorage.getItem('lang')).toBe('en');
    expect(document.documentElement.dataset['theme']).toBe('light');
    expect(document.documentElement.lang).toBe('en');
    expect(location.search + location.hash).toBe('#controls');
  });

  it('without parameters it only applies what is stored', () => {
    localStorage.setItem('theme', 'dark');
    runHeadScript('/?mockRate=10');
    expect(document.documentElement.dataset['theme']).toBe('dark');
    expect(location.search).toBe('?mockRate=10');
  });
});

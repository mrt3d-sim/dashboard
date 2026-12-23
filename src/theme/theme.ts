import { useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

export type ThemePref = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

declare global {
  interface Window {
    /** public/head.js: keeps a choice in the cookie that every app reads (decision 580). */
    sharePref(name: 'theme' | 'lang', value: string): void;
  }
}

const KEY = 'theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

export function readTheme(): ThemePref {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'light' || v === 'dark' || v === 'system') return v;
  } catch {
    // Nothing is kept here: public/head.js has put on the page what the address or the cookie says.
    const { theme } = document.documentElement.dataset;
    if (theme === 'light' || theme === 'dark') return theme;
  }
  return 'system';
}

/** Same rule as public/head.js: an attribute only for light/dark, none for system (tokens.css follows the OS). */
export function applyTheme(pref: ThemePref): void {
  if (pref === 'system') delete document.documentElement.dataset['theme'];
  else document.documentElement.dataset['theme'] = pref;
}

function media(): MediaQueryList | null {
  return typeof window.matchMedia === 'function' ? window.matchMedia(DARK_QUERY) : null;
}

let pref: ThemePref = readTheme();
// While this file was on its way, a tab that came to the front may have taken over a newer choice (public/head.js).
applyTheme(pref);
const listeners = new Set<() => void>();

export function setTheme(next: ThemePref): void {
  try {
    window.sharePref(KEY, next);
    localStorage.setItem(KEY, next);
  } catch {
    // storage unavailable
  }
  pref = next;
  // Decision 144: a choice cross-fades (200 ms, app.css); at once under reduced motion. The first paint never comes through here.
  const still = typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still || typeof document.startViewTransition !== 'function') swap();
  else document.startViewTransition(() => flushSync(swap));
}

function swap(): void {
  applyTheme(pref);
  for (const fn of [...listeners]) fn();
}

/**
 * public/head.js: something else may have been chosen in another tab (decision 588). At once: a cross-fade would swallow the
 * click that brought this window to the front.
 */
window.addEventListener('prefs', () => {
  const next = readTheme();
  if (next === pref) return;
  pref = next;
  swap();
});

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  const mq = media();
  mq?.addEventListener('change', fn);
  return () => {
    listeners.delete(fn);
    mq?.removeEventListener('change', fn);
  };
}

function resolve(): ResolvedTheme {
  return pref === 'dark' || (pref === 'system' && media()?.matches === true) ? 'dark' : 'light';
}

export function useTheme(): { pref: ThemePref; resolved: ResolvedTheme; setPref(p: ThemePref): void } {
  const current = useSyncExternalStore(subscribe, () => pref);
  const resolved = useSyncExternalStore(subscribe, resolve);
  return { pref: current, resolved, setPref: setTheme };
}

import { useSyncExternalStore } from 'react';

/** Decision 635: keys of the cookie of all apps. public/head.js checks them and puts them on <html> as `data-<key>`, also where the system asks for one. */
export type A11yKey = 'text' | 'contrast' | 'motion' | 'links' | 'focus' | 'view';

const { dataset } = document.documentElement;

function subscribe(fn: () => void): () => void {
  window.addEventListener('prefs', fn);
  return () => window.removeEventListener('prefs', fn);
}

/** What holds now, chosen here, in another app or by the system; '' for none. */
export function useA11y(key: A11yKey): string {
  return useSyncExternalStore(subscribe, () => dataset[key] ?? '');
}

/** Whether the device asks for it: then it is on, and no choice here switches it off. */
export function useAsked(query: string): boolean {
  return useSyncExternalStore(subscribe, () => query !== '' && matchMedia(query).matches);
}

/** An empty value takes the choice back. */
export function setA11y(choices: Partial<Record<A11yKey, string>>): void {
  for (const [key, value] of Object.entries(choices)) window.sharePref(key as A11yKey, value);
  window.dispatchEvent(new Event('prefs'));
}

/** The one question for "less motion": the visitor's choice or the system's. */
export function lessMotion(): boolean {
  return dataset['motion'] === 'less';
}

const rootScale = () => parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;

/** How much larger than 16 px the type scale's 1rem is, for what is drawn in pixels. */
export function useTextScale(): number {
  return useSyncExternalStore(subscribe, rootScale);
}

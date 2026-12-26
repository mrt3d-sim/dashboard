import { useSyncExternalStore } from 'react';

const html = document.documentElement;

/** The one question for "less motion": the visitor's choice or the system's (public/head.js). */
export function lessMotion(): boolean {
  return html.dataset['motion'] === 'less';
}

/** Told when a text size is chosen, here, in another tab or in another app. */
function subscribe(fn: () => void): () => void {
  const seen = new MutationObserver(fn);
  seen.observe(html, { attributeFilter: ['data-text'] });
  return () => seen.disconnect();
}

const rootScale = () => parseFloat(getComputedStyle(html).fontSize) / 16 || 1;

/** How much larger than 16 px the type scale's 1rem is, for what is drawn in pixels. */
export function useTextScale(): number {
  return useSyncExternalStore(subscribe, rootScale);
}

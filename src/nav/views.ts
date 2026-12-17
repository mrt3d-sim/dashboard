import { useSyncExternalStore } from 'react';

/** DESIGN "Navigation rail": Stasiun / Kereta / Fasilitas / Insiden / Kontrol. */
export const VIEWS = ['station', 'trains', 'facilities', 'incidents', 'controls'] as const;
export type ViewId = (typeof VIEWS)[number];

function viewFromHash(): ViewId {
  const id = location.hash.slice(1);
  return VIEWS.find((v) => v === id) ?? 'station';
}

function subscribe(fn: () => void): () => void {
  window.addEventListener('hashchange', fn);
  return () => window.removeEventListener('hashchange', fn);
}

/** The view lives in the URL hash: reload, back and a shared link keep it; an unknown hash is the station view. */
export function useView(): ViewId {
  return useSyncExternalStore(subscribe, viewFromHash);
}

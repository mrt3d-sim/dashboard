import { useSyncExternalStore } from 'react';
import type { Schemas } from '../contracts/types';

/** DESIGN "Navigation rail": Stasiun / Kereta / Fasilitas / Insiden / Kontrol, then the network overview (decision 134). */
export const VIEWS = ['station', 'trains', 'facilities', 'incidents', 'controls', 'network'] as const;
export type ViewId = (typeof VIEWS)[number];

const ROW_VIEW = { platform: 'station', train: 'trains', facility: 'facilities' } as const;

/** Link to the table row of a platform, train or facility: `#facilities/ESC-P2`. */
export function rowHash({ kind, id }: Schemas['AlertSubject']): string {
  return `#${ROW_VIEW[kind]}/${id}`;
}

const viewFromHash = (): ViewId => VIEWS.find((v) => v === location.hash.slice(1).split('/')[0]) ?? 'station';
const rowFromHash = (): string | null => (location.hash.includes('/') ? location.hash.slice(1) : null);

function subscribe(fn: () => void): () => void {
  window.addEventListener('hashchange', fn);
  return () => window.removeEventListener('hashchange', fn);
}

/** The view lives in the URL hash: reload, back and a shared link keep it; an unknown hash is the station view. */
export function useView(): ViewId {
  return useSyncExternalStore(subscribe, viewFromHash);
}

/** The row the hash points at, as `facilities/ESC-P2`. */
export function useRowTarget(): string | null {
  return useSyncExternalStore(subscribe, rowFromHash);
}

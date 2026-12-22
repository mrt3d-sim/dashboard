import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { StationStore } from '../state/store';

const KEY = 'tour';
/** The page is seen for a moment before the card asks for attention. */
const DELAY_MS = 600;

export interface TourState {
  open: boolean;
  start(): void;
  close(): void;
}

/**
 * True once per browser: a person's first visit to the plain station view. Not for a link to another view or a row, not
 * where storage is blocked (it would come back every time), not for a script (tests, pictures, the video).
 */
function firstVisit(): boolean {
  if (navigator.webdriver || !['', '#station'].includes(location.hash)) return false;
  try {
    if (localStorage.getItem(KEY) !== null) return false;
    localStorage.setItem(KEY, 'seen');
    return true;
  } catch {
    return false;
  }
}

/** The guided tour opens by itself on the first visit, once the page (`shown`) and its first data are there; Bantuan opens it again. */
export function useTour(store: StationStore, shown: boolean): TourState {
  const [open, setOpen] = useState(false);
  const ready = useSyncExternalStore(store.subscribe, () => store.getState().station !== null) && shown;
  useEffect(() => {
    if (!ready) return;
    const timer = setTimeout(() => {
      if (firstVisit()) setOpen(true);
    }, DELAY_MS);
    return () => clearTimeout(timer);
  }, [ready]);
  const start = useCallback(() => setOpen(true), []);
  const close = useCallback(() => setOpen(false), []);
  return useMemo(() => ({ open, start, close }), [open, start, close]);
}

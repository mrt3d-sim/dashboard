import { useCallback, useState } from 'react';
import { lessMotion } from '../a11y/a11y';

const KEY = 'splashSeen';

function wasSeen(): boolean {
  try {
    return sessionStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function useSplashGate() {
  const [open, setOpen] = useState(() => !wasSeen());
  const [reducedMotion] = useState(lessMotion);
  const done = useCallback(() => {
    try {
      sessionStorage.setItem(KEY, '1');
    } catch {
      // storage unavailable: splash may show again next load
    }
    setOpen(false);
  }, []);
  return { open, reducedMotion, done };
}

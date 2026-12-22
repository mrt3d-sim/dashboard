import { useCallback, useState } from 'react';

const KEY = 'splashSeen';

function wasSeen(): boolean {
  try {
    return sessionStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function useSplashGate() {
  const [open, setOpen] = useState(() => !wasSeen());
  const [reducedMotion] = useState(prefersReducedMotion);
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

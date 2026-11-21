import { useCallback, useEffect, useRef, useState } from 'react';
import type { ControlOutcome } from '../api/client';

export const OUTCOME_VISIBLE_MS = 4000;

export interface UseControl {
  run(fn: () => Promise<ControlOutcome>): Promise<void>;
  pending: boolean;
  outcome: ControlOutcome | null;
}

export function useControl(): UseControl {
  const [pending, setPending] = useState(false);
  const [outcome, setOutcome] = useState<ControlOutcome | null>(null);
  const busy = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimeout(timer.current);
    };
  }, []);

  const run = useCallback(async (fn: () => Promise<ControlOutcome>) => {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    clearTimeout(timer.current);
    setOutcome(null);
    let result: ControlOutcome;
    try {
      result = await fn();
    } catch {
      result = { kind: 'unreachable' };
    }
    busy.current = false;
    if (!mounted.current) return;
    setPending(false);
    setOutcome(result);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOutcome(null), OUTCOME_VISIBLE_MS);
  }, []);

  return { run, pending, outcome };
}

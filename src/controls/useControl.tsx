import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ControlOutcome } from '../api/client';
import { useAppContext } from '../AppContext';
import type { Translate } from '../i18n/I18nProvider';

export const OUTCOME_VISIBLE_MS = 4000;

/** Commands that share one result line and wait for each other. */
export type ControlGroup = 'time' | 'realtime' | 'incident' | 'clear' | 'shortcut';
/** Names the command; a function, so a language switch renames a result still on screen. */
type What = (t: Translate) => string;
type Send = () => Promise<ControlOutcome>;

interface Entry {
  what: What;
  send: Send;
  /** null while the command is under way. */
  outcome: ControlOutcome | null;
  /** What had the focus when it was sent; the focus goes back there when "Coba lagi" or the close button goes. */
  from: Element | null;
  retried: boolean;
  /** Builds the day anew and so clears incidents (decision 115). */
  rebuilds: boolean;
}

interface ControlsState {
  entries: Partial<Record<ControlGroup, Entry>>;
  run(group: ControlGroup, what: What, send: Send, rebuilds: boolean, retryOf?: Entry): Promise<void>;
  dismiss(group: ControlGroup): void;
}

/** The results minus those of the same command sent from elsewhere: the new one replaces them. */
const without = (entries: ControlsState['entries'], what: What): ControlsState['entries'] =>
  Object.fromEntries(Object.entries(entries).filter(([, e]) => e?.what !== what));

const ControlsContext = createContext<ControlsState | null>(null);

/** Above the views: a result outlives the panel it came from. An ack goes after 4 s; a failure stays until dismissed or replaced. */
export function ControlsProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<ControlsState['entries']>({});
  const { reload, end } = useAppContext().session;
  const busy = useRef(new Set<ControlGroup>());
  const timers = useRef(new Map<ControlGroup, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const running = timers.current;
    return () => running.forEach(clearTimeout);
  }, []);

  const dismiss = useCallback((group: ControlGroup) => setEntries((e) => ({ ...e, [group]: undefined })), []);

  const run = useCallback(
    async (group: ControlGroup, what: What, send: Send, rebuilds: boolean, retryOf?: Entry) => {
      if (busy.current.has(group)) return;
      busy.current.add(group);
      clearTimeout(timers.current.get(group));
      const entry = { what, send, from: retryOf ? retryOf.from : document.activeElement, retried: retryOf !== undefined, rebuilds };
      setEntries((e) => ({ ...without(e, what), [group]: { ...entry, outcome: null } }));
      let outcome: ControlOutcome;
      try {
        outcome = await send();
      } catch {
        outcome = { kind: 'unreachable' };
      }
      busy.current.delete(group);
      if (outcome.kind === 'unauthorized') end();
      else if (outcome.kind === 'reject' && outcome.status === 403) reload();
      setEntries((e) => ({ ...e, [group]: { ...entry, outcome } }));
      if (outcome.kind === 'ack') timers.current.set(group, setTimeout(() => dismiss(group), OUTCOME_VISIBLE_MS));
    },
    [dismiss, reload, end],
  );

  const value = useMemo(() => ({ entries, run, dismiss }), [entries, run, dismiss]);
  return <ControlsContext value={value}>{children}</ControlsContext>;
}

export function useControl(group: ControlGroup) {
  const ctx = useContext(ControlsContext);
  if (!ctx) throw new Error('useControl requires ControlsProvider');
  const { entries, run, dismiss } = ctx;
  const entry = entries[group];
  return {
    entry,
    pending: entry?.outcome === null,
    run: (what: What, send: Send) => void run(group, what, send, false),
    rebuild: (what: What, send: Send) => void run(group, what, send, true),
    retry: () => void (entry && run(group, entry.what, entry.send, entry.rebuilds, entry)),
    dismiss: () => dismiss(group),
  };
}

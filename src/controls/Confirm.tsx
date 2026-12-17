import { TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Incident } from '../contracts/types';
import { useDismiss } from '../header/Menu';
import { useControlsOff } from '../header/mode';
import { useI18n } from '../i18n/I18nProvider';
import { useStation } from '../state/StoreProvider';

const NONE: readonly Incident[] = [];
/** A press this soon after the last one is the second half of a double click, not an answer. */
export const CONFIRM_GAP_MS = 600;

/**
 * Decision 115: what rebuilds the day clears incidents, so while one is active it takes a second press; without one the
 * first press acts. Armed, the control waits without a time limit: its words stay true. Esc, a press or focus elsewhere,
 * another view, a lost connection, an incident it did not count and the end of the last one all call it off.
 */
export function useConfirm() {
  const off = useControlsOff() !== null;
  const incidents = useStation((s) => s.station?.snapshot.incidents) ?? NONE;
  const [armed, setArmed] = useState<{ target: string; ids: string[] } | null>(null);
  const root = useRef<HTMLElement>(null);
  const last = useRef(-Infinity);
  const disarm = useCallback(() => setArmed(null), []);
  const valid = armed !== null && !off && incidents.length > 0 && incidents.every((i) => armed.ids.includes(i.id));
  if (armed && !valid) setArmed(null);
  useDismiss(valid, disarm, root, root);
  useEffect(() => {
    if (!valid) return;
    // Enter held down presses again and again: one press, one answer.
    const held = (e: KeyboardEvent) => {
      if (e.repeat && e.key === 'Enter') e.preventDefault();
    };
    document.addEventListener('keydown', held);
    return () => document.removeEventListener('keydown', held);
  }, [valid]);

  /** `target` names the command with its value, `from` is the control the second press has to land on. */
  const press = (target: string, from: HTMLElement, act: () => void) => {
    const now = performance.now();
    const double = now - last.current < CONFIRM_GAP_MS;
    last.current = now;
    const again = valid && armed.target === target;
    if (again && double) return;
    if (again || incidents.length === 0) {
      setArmed(null);
      act();
      return;
    }
    root.current = from;
    setArmed({ target, ids: incidents.map((i) => i.id) });
  };
  return { armed: valid ? armed.target : null, press, disarm };
}

/** The label and "Tekan lagi" in one cell, so the button keeps its size and stays under the pointer. */
export function ConfirmLabel({ armed, children }: { armed: boolean; children: string }) {
  const { t } = useI18n();
  return (
    <span className="confirm-label">
      <span aria-hidden={armed || undefined}>{children}</span>
      <span aria-hidden={!armed || undefined}>{t('control.confirm')}</span>
    </span>
  );
}

/**
 * What the second press will do, in the place of the hint it takes over, so nothing moves from under the pointer. Always
 * mounted: a screen reader hears it when it appears.
 */
export function ConfirmNote({ action, children }: { action: string | null; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="confirm-slot">
      <div aria-hidden={action !== null || undefined}>{children}</div>
      <p className="confirm-note" role="status">
        {action === null ? null : (
          <>
            <TriangleAlert size={16} aria-hidden="true" />
            <span>
              <span className="sr-only">{t('control.confirm')}: </span>
              {t('control.confirm.effect', { action })}
              <span className="confirm-esc"> {t('control.confirm.cancel')}</span>
            </span>
          </>
        )}
      </p>
    </div>
  );
}

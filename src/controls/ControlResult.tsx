import { Check, OctagonX, RotateCw, TriangleAlert, X, type LucideIcon } from 'lucide-react';
import { useCallback, useEffect, useRef } from 'react';
import type { ControlOutcome } from '../api/client';
import { SignInLink } from '../header/Account';
import { useControlsOff } from '../header/mode';
import { useI18n, type Translate } from '../i18n/I18nProvider';
import { useStation } from '../state/StoreProvider';
import { useControl, type ControlGroup } from './useControl';

const LOOK: Record<ControlOutcome['kind'], { tone: string; icon: LucideIcon }> = {
  ack: { tone: 'ok', icon: Check },
  reject: { tone: 'bad', icon: OctagonX },
  timeout: { tone: 'warn', icon: TriangleAlert },
  unreachable: { tone: 'bad', icon: OctagonX },
  unauthorized: { tone: 'warn', icon: TriangleAlert },
};

function words(t: Translate, o: ControlOutcome): string {
  switch (o.kind) {
    case 'ack':
      return t('control.ack');
    case 'reject':
      return t(`reason.${o.reason}`);
    case 'timeout':
      return t('control.timeout');
    case 'unreachable':
      return t('control.unreachable');
    case 'unauthorized':
      return t('control.unauthorized');
  }
}

/** What came of the group's last command, with its name; a failure keeps "Coba lagi" and a close button. */
export function ControlResult({ group }: { group: ControlGroup }) {
  const { t } = useI18n();
  const off = useControlsOff();
  const { entry, pending, retry, dismiss } = useControl(group);
  const outcome = entry?.outcome ?? null;
  const look = outcome ? LOOK[outcome.kind] : null;
  const failed = outcome !== null && outcome.kind !== 'ack';
  const incident = useStation((s) => (s.station?.snapshot.incidents.length ?? 0) > 0);
  // A refusal for a reason (already active, out of range) would only be refused again, except for too many at once. While an
  // incident is active a command that clears it goes through its own button, which asks first (decision 115).
  const again = pending ? entry!.retried : failed && !(entry!.rebuilds && incident) && outcome.kind !== 'unauthorized' && (outcome.kind !== 'reject' || outcome.reason === 'internal_error' || outcome.reason === 'rate_limited');
  const from = useRef<Element | null>(null);
  useEffect(() => {
    if (entry) from.current = entry.from;
  }, [entry]);
  const box = useRef<HTMLDivElement>(null);
  const waited = useRef(false);
  useEffect(() => {
    // A failure that arrives out of sight (under the phone's bottom bar) comes into view where it was sent from.
    if (failed && waited.current && box.current?.parentElement?.contains(entry!.from)) box.current.scrollIntoView({ block: 'nearest' });
    waited.current = pending;
  }, [failed, pending, entry]);
  const keepFocus = useCallback(
    (el: HTMLElement | null) => () => {
      if (!el?.contains(document.activeElement)) return;
      const back = from.current;
      (back instanceof HTMLElement && back !== document.body && back.isConnected ? back : document.querySelector('main'))?.focus();
    },
    [],
  );
  return (
    <div ref={box} className="control-result" data-tone={look?.tone} data-failed={failed || undefined}>
      <p role="status">
        {entry ? (
          <>
            {look ? <look.icon size={16} aria-hidden="true" /> : null}
            <span className="control-what">{entry.what(t)}</span>
            <span className="sr-only">: </span>
            <span>{outcome ? words(t, outcome) : t('control.pending')}</span>
          </>
        ) : null}
      </p>
      {again ? (
        <button ref={keepFocus} type="button" className="btn" disabled={off !== null} aria-disabled={pending || undefined} onClick={retry}>
          <RotateCw size={14} aria-hidden="true" />
          {t('control.retry')}
        </button>
      ) : null}
      {outcome?.kind === 'unauthorized' ? <SignInLink className="btn" /> : null}
      {failed ? (
        <button ref={keepFocus} type="button" className="icon-btn" aria-label={t('control.dismiss')} title={t('control.dismiss')} onClick={dismiss}>
          <X size={16} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}

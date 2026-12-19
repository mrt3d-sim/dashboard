import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useAppContext } from '../AppContext';
import { ConfirmLabel, ConfirmNote, useConfirm } from '../controls/Confirm';
import { ControlResult } from '../controls/ControlResult';
import { PauseButton } from '../controls/Pause';
import { BackToLive } from '../controls/RecordingControls';
import { useControl } from '../controls/useControl';
import { useI18n } from '../i18n/I18nProvider';
import { useStation } from '../state/StoreProvider';
import { useControlsOff, useMode, usePlayback } from './mode';

interface ModePopoverState {
  id: string;
  open: boolean;
  close(): void;
  toggle(from: HTMLElement): void;
  /** Makes `from` the trigger before the press reaches useDismiss, so a press on an open trigger closes it once. */
  press(from: HTMLElement): void;
  trigger: RefObject<HTMLElement | null>;
  clock: RefObject<HTMLButtonElement | null>;
  /** Ref for anything that can go while focused: focus then moves to the clock, never to the page body. */
  keepFocus(el: HTMLElement | null): () => void;
}

const ModePopoverContext = createContext<ModePopoverState | null>(null);

/** One popover for the clock and the mode chip (decision 113). */
export function ModePopoverProvider({ children }: { children: ReactNode }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLElement>(null);
  const clock = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  const press = useCallback((from: HTMLElement) => {
    trigger.current = from;
  }, []);
  const toggle = useCallback(
    (from: HTMLElement) => {
      press(from);
      setOpen((o) => !o);
    },
    [press],
  );
  const keepFocus = useCallback(
    (el: HTMLElement | null) => () => {
      if (el?.contains(document.activeElement)) clock.current?.focus();
    },
    [],
  );
  const value = useMemo(() => ({ id, open, close, toggle, press, trigger, clock, keepFocus }), [id, open, close, toggle, press, keepFocus]);
  return <ModePopoverContext value={value}>{children}</ModePopoverContext>;
}

export function useModePopover(): ModePopoverState {
  const state = useContext(ModePopoverContext);
  if (!state) throw new Error('useModePopover requires ModePopoverProvider');
  return state;
}

/** "Kembali ke waktu nyata" with its result; once the clock follows real time only the result is left. */
function ReturnAction({ done }: { done: boolean }) {
  const { t } = useI18n();
  const { client } = useAppContext();
  const { keepFocus } = useModePopover();
  const { rebuild, pending } = useControl('realtime');
  const { armed, press } = useConfirm();
  const confirming = armed !== null && !done;
  return (
    <div className="mode-return">
      <PauseButton group="realtime" />
      {done ? null : (
        <button
          ref={keepFocus}
          type="button"
          className="btn"
          aria-describedby="return-effect"
          aria-disabled={pending || undefined}
          data-armed={confirming || undefined}
          aria-label={confirming ? `${t('control.confirm')}: ${t('control.realtime')}` : undefined}
          onClick={(e) => {
            if (!pending) press('realtime', e.currentTarget, () => rebuild((tr) => tr('control.realtime'), () => client.returnToRealtime()));
          }}
        >
          <ConfirmLabel armed={confirming}>{t('control.realtime')}</ConfirmLabel>
        </button>
      )}
      <ControlResult group="realtime" />
      {done ? null : (
        <ConfirmNote action={confirming ? t('control.realtime') : null}>
          <span id="return-effect" className="control-hint">
            {t('control.realtime.effect')}
          </span>
        </ConfirmNote>
      )}
    </div>
  );
}

/** Explains the mode, the day type and that the data is simulated (DESIGN "Mode chip + explainer"). */
export function ModePopover() {
  const { t } = useI18n();
  const { id, keepFocus } = useModePopover();
  const clock = useStation((s) => s.station?.snapshot.clock ?? null);
  const { config, player } = useAppContext();
  const { kind, label, speed } = useMode();
  const denied = useControlsOff() === 'denied';
  const held = usePlayback().paused;
  const rate = t('mode.rate', { n: speed });
  useEffect(() => document.getElementById(id)?.focus(), [id]);
  return (
    <div className="menu mode-explainer" role="dialog" id={id} aria-labelledby={`${id}-title`} tabIndex={-1} ref={keepFocus}>
      <h2 id={`${id}-title`} className="popover-title">
        {label}
      </h2>
      <p>{t(player ? 'mode.playback.body' : `mode.${kind}.body`, { speed: rate })}</p>
      {clock ? (
        <dl className="mode-facts">
          <dt>{t('control.speed')}</dt>
          <dd>{kind === 'paused' || held ? `${rate} · ${t('mode.paused')}` : rate}</dd>
          <dt>{t('control.daytype')}</dt>
          <dd>{t(`daytype.${clock.day_type}`)}</dd>
        </dl>
      ) : null}
      {kind === 'recording' && (!player || config.mockMode) ? <p>{t('mode.golive')}</p> : null}
      {player ? (
        <div className="mode-return">
          <PauseButton group="realtime" />
          <BackToLive />
        </div>
      ) : denied ? null : kind === 'simulated' || kind === 'paused' || kind === 'realtime' ? <ReturnAction done={kind === 'realtime'} /> : null}
      <p className="mode-note">{t('mode.note')}</p>
    </div>
  );
}

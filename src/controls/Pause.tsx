import { useEffect, useEffectEvent } from 'react';
import { useAppContext } from '../AppContext';
import { useControlsOff, usePlayback } from '../header/mode';
import { useI18n, type Translate } from '../i18n/I18nProvider';
import { VIEWS } from '../nav/views';
import { useStation } from '../state/StoreProvider';
import { shortcutsOn, useShortcutsOn } from './shortcuts';
import { useControl, type ControlGroup } from './useControl';

export const PAUSE_KEY = 'P';
export const VIEW_KEYS = `1–${VIEWS.length}`;
/** One function per command, so a new result replaces an old one of the same command wherever it was sent from. */
const PAUSE = (t: Translate) => t('control.pause');
const RESUME = (t: Translate) => t('control.resume');

function usePause(group: ControlGroup) {
  const { client, player } = useAppContext();
  const off = useControlsOff();
  const ready = useStation((s) => s.station !== null);
  const simPaused = useStation((s) => s.station?.snapshot.clock.paused ?? false);
  const playback = usePlayback();
  const { run, pending } = useControl(group);
  const paused = player ? playback.paused : simPaused;
  const key = paused ? 'control.resume' : 'control.pause';
  if (player) return { label: key, pending: false, enabled: ready, toggle: paused ? player.resume : player.pause } as const;
  return { label: key, pending, enabled: off === null && ready, toggle: () => run(paused ? RESUME : PAUSE, () => (paused ? client.resume() : client.pause())) } as const;
}

export function PauseButton({ group, primary = false }: { group: ControlGroup; primary?: boolean }) {
  const { t } = useI18n();
  const { label, pending, enabled, toggle } = usePause(group);
  const keysOn = useShortcutsOn();
  return (
    <button
      type="button"
      className={primary ? 'btn btn-primary' : 'btn'}
      title={keysOn ? t('control.shortcut', { action: t(label), key: PAUSE_KEY }) : undefined}
      aria-keyshortcuts={keysOn ? PAUSE_KEY : undefined}
      disabled={!enabled}
      aria-disabled={pending || undefined}
      onClick={toggle}
    >
      {t(label)}
      {keysOn ? (
        <kbd className="key" aria-hidden="true">
          {PAUSE_KEY}
        </kbd>
      ) : null}
    </button>
  );
}

const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || el.closest('input, textarea, [role=combobox], [role=menu]') !== null);

/** `P` pauses and resumes, `1` to `6` open a view; never with single-key shortcuts off (WCAG 2.1.4), while typing or in a menu, held down, or as part of a browser shortcut. */
export function Shortcuts() {
  const { enabled, toggle } = usePause('shortcut');
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (!shortcutsOn() || e.repeat || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
    // On the speed control a digit reads as a speed, not as a view.
    const view = (e.target as Element).closest?.('[role=radiogroup]') ? undefined : VIEWS[Number(e.key) - 1];
    if (view) location.hash = view;
    else if (e.key.toUpperCase() === PAUSE_KEY && enabled) toggle();
  });
  useEffect(() => {
    const listen = (e: KeyboardEvent) => onKey(e);
    document.addEventListener('keydown', listen);
    return () => document.removeEventListener('keydown', listen);
  }, []);
  return null;
}

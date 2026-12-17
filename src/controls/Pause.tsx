import { useEffect, useEffectEvent } from 'react';
import { useAppContext } from '../AppContext';
import { useControlsOff } from '../header/mode';
import { useI18n } from '../i18n/I18nProvider';
import { useStation } from '../state/StoreProvider';
import { useControl, type ControlGroup } from './useControl';

const KEY = 'P';

function usePause(group: ControlGroup) {
  const { client } = useAppContext();
  const off = useControlsOff();
  const ready = useStation((s) => s.station !== null);
  const paused = useStation((s) => s.station?.snapshot.clock.paused ?? false);
  const { run, pending } = useControl(group);
  const key = paused ? 'control.resume' : 'control.pause';
  return { label: key, pending, enabled: off === null && ready, toggle: () => run((t) => t(key), () => (paused ? client.resume() : client.pause())) } as const;
}

export function PauseButton({ group, primary = false }: { group: ControlGroup; primary?: boolean }) {
  const { t } = useI18n();
  const { label, pending, enabled, toggle } = usePause(group);
  return (
    <button
      type="button"
      className={primary ? 'btn btn-primary' : 'btn'}
      title={t('control.shortcut', { action: t(label), key: KEY })}
      aria-keyshortcuts={KEY}
      disabled={!enabled}
      aria-disabled={pending || undefined}
      onClick={toggle}
    >
      {t(label)}
      <kbd className="key" aria-hidden="true">
        {KEY}
      </kbd>
    </button>
  );
}

const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || el.closest('input, select, textarea, [role=menu]') !== null);

/** `P` pauses and resumes on every view; never while typing or in a menu, held down, or as part of a browser shortcut. */
export function PauseShortcut() {
  const { enabled, toggle } = usePause('shortcut');
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key.toUpperCase() !== KEY || e.repeat || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
    if (enabled) toggle();
  });
  useEffect(() => {
    const listen = (e: KeyboardEvent) => onKey(e);
    document.addEventListener('keydown', listen);
    return () => document.removeEventListener('keydown', listen);
  }, []);
  return null;
}

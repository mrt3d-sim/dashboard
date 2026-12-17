import { Info } from 'lucide-react';
import { useI18n } from '../i18n/I18nProvider';
import { useMode } from './mode';
import { useModePopover } from './ModePopover';

/** Shown only when the clock is not real time or the connection is down; opens the clock's popover (decisions 111, 113). */
export function ModeChip() {
  const { t } = useI18n();
  const { kind, label, tone } = useMode();
  const { id, open, toggle, press, keepFocus } = useModePopover();
  if (kind === 'realtime') return null;
  return (
    <button
      ref={keepFocus}
      type="button"
      className="mode-chip"
      data-tone={tone}
      data-mode={kind}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-controls={open ? id : undefined}
      onPointerDown={(e) => press(e.currentTarget)}
      onClick={(e) => toggle(e.currentTarget)}
    >
      <span className="mode-dot" aria-hidden="true" />
      <span className="mode-label">{label}</span>
      {kind === 'disconnected' ? <span className="mode-retrying">{t('mode.retrying')}</span> : null}
      <Info size={16} aria-hidden="true" />
    </button>
  );
}

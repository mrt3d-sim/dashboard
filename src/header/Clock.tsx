import { useRef } from 'react';
import { useI18n } from '../i18n/I18nProvider';
import { formatHm } from '../panels/format';
import { useStation } from '../state/StoreProvider';
import { useDismiss } from './Menu';
import { useMode } from './mode';
import { ModePopover, useModePopover } from './ModePopover';

/**
 * The one clock (decision 111): the stream's sim_time, in WIB in every mode; a button for the mode popover (decision
 * 113). Its name leaves the seconds out: screen readers repeat a focused control's name on every change.
 */
export function Clock() {
  const { t, lang } = useI18n();
  const time = useStation((s) => s.station?.snapshot.sim_time ?? null);
  const { label } = useMode();
  const { id, open, close, toggle, trigger, clock } = useModePopover();
  const root = useRef<HTMLDivElement>(null);
  useDismiss(open, close, root, trigger);
  return (
    <div className="menu-root clock-root" ref={root}>
      <button
        ref={clock}
        type="button"
        className="header-control clock"
        aria-label={t('clock.label', { time: time ? formatHm(time, lang) : '—', mode: label })}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={(e) => toggle(e.currentTarget)}
      >
        <time className="clock-sim">
          {time ? formatHm(time, lang, true) : '--:--:--'}
          <span className="clock-zone"> {t('clock.wib')}</span>
        </time>
      </button>
      {open ? <ModePopover /> : null}
    </div>
  );
}

import { Bell, X } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useI18n } from '../i18n/I18nProvider';
import { AlertCenter } from '../panels/AlertCenter';
import { activeAlertCount } from '../state/store';
import { useStation } from '../state/StoreProvider';
import { useDismiss } from './Menu';

const focusOnOpen = (el: HTMLElement | null) => el?.focus();

/** The bell carries the active count and opens the alerts center from any view. */
export function AlertsBell() {
  const { t } = useI18n();
  const active = useStation(activeAlertCount);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const close = () => setOpen(false);
  useDismiss(open, close, root, button);

  return (
    <div className="menu-root" ref={root}>
      <button
        ref={button}
        type="button"
        className="header-control bell"
        aria-label={t('alerts.bell', { n: active })}
        title={t('panel.alerts')}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((o) => !o)}
      >
        <Bell size={18} aria-hidden="true" />
        <span className="tool-label" aria-hidden="true">
          {t('panel.alerts')}
        </span>
        {active > 0 ? (
          <span className="bell-count" aria-hidden="true">
            {active}
          </span>
        ) : null}
      </button>
      {open ? (
        <div ref={focusOnOpen} tabIndex={-1} className="menu alerts-center" role="dialog" id={id} aria-labelledby={`${id}-title`}>
          <div className="alerts-head">
            <h2 id={`${id}-title`} className="popover-title">
              {t('panel.alerts')}
            </h2>
            <button type="button" className="icon-btn" aria-label={t('alerts.close')} onClick={() => {
              setOpen(false);
              button.current?.focus();
            }}>
              <X size={16} aria-hidden="true" />
            </button>
          </div>
          <AlertCenter onNavigate={close} />
        </div>
      ) : null}
    </div>
  );
}

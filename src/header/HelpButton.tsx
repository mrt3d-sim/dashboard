import { CircleHelp } from 'lucide-react';
import { useCallback, useId, useRef, useState } from 'react';
import { useAppContext } from '../AppContext';
import { PAUSE_KEY, VIEW_KEYS } from '../controls/Pause';
import { setShortcuts, useShortcutsOn } from '../controls/shortcuts';
import { useI18n } from '../i18n/I18nProvider';
import { useDismiss } from './Menu';

const TERMS = ['headway', 'occupancy', 'waiting', 'on_time', 'train'] as const;

const focusOnOpen = (el: HTMLElement | null) => el?.focus();

/** What the figures mean and which keys work. */
export function HelpButton() {
  const { t } = useI18n();
  const keysOn = useShortcutsOn();
  const { tour } = useAppContext();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, root, button);
  return (
    <div className="menu-root" ref={root}>
      <button
        ref={button}
        type="button"
        className="header-control help-button"
        aria-label={t('help.title')}
        title={t('help.title')}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((o) => !o)}
      >
        <CircleHelp size={18} aria-hidden="true" />
        <span className="tool-label" aria-hidden="true">
          {t('help.title')}
        </span>
      </button>
      {open ? (
        <div ref={focusOnOpen} tabIndex={-1} className="menu help" role="dialog" id={id} aria-labelledby={`${id}-title`}>
          <h2 id={`${id}-title`} className="popover-title">
            {t('help.title')}
          </h2>
          <button
            type="button"
            className="btn"
            onClick={() => {
              // The tour gives the focus back to where it was.
              button.current?.focus();
              close();
              location.hash = 'station';
              tour.start();
            }}
          >
            {t('tour.open')}
          </button>
          <dl>
            {TERMS.map((term) => (
              <div key={term}>
                <dt>{t(`help.${term}`)}</dt>
                <dd>{t(`help.${term}.body`)}</dd>
              </div>
            ))}
          </dl>
          <div className="help-keys" data-off={!keysOn}>
            <h3 className="control-subhead">{t('help.keys')}</h3>
            <button type="button" role="switch" className="switch" aria-checked={keysOn} aria-describedby={`${id}-single`} onClick={() => setShortcuts(!keysOn)}>
              {t('keys.single')}
              <span className="switch-track" aria-hidden="true" />
            </button>
            <p id={`${id}-single`} className="switch-hint">
              {t('keys.single.hint')}
            </p>
            <p>
              <kbd className="key">{PAUSE_KEY}</kbd> {t('help.key.pause')}
            </p>
            <p>
              <kbd className="key">{VIEW_KEYS}</kbd> {t('help.key.views')}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}

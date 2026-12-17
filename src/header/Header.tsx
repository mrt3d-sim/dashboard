import { ExternalLink, Menu as MenuIcon, X } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { useAppContext } from '../AppContext';
import { DisclaimerBar } from '../components/DisclaimerBar';
import { LanguageMenu } from '../i18n/LanguageMenu';
import { useI18n } from '../i18n/I18nProvider';
import { activeAlertCount } from '../state/store';
import { useStation } from '../state/StoreProvider';
import { AlertsBell } from './AlertsBell';
import { BrandMark } from './BrandMark';
import { Clock } from './Clock';
import { HelpButton } from './HelpButton';
import { useHeightVar } from './heightVar';
import { useDismiss } from './Menu';
import { ModeChip } from './ModeChip';
import { ThemeMenu } from './ThemeMenu';

/** Header block (DESIGN "Header"): mark, station, clock, mode chip, bell, language, theme, help, 3D link, then the disclaimer. */
export function Header() {
  const { t } = useI18n();
  const { config } = useAppContext();
  const ref = useRef<HTMLElement>(null);
  useHeightVar(ref, '--head-h');
  const [open, setOpen] = useState(false);
  /** Phones keep the bell inside the menu: its button carries the count instead. */
  const alerts = useStation(activeAlertCount);
  const tools = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, tools, toggle);

  return (
    <header className="head" ref={ref}>
      <div className="header">
        <a className="brand" href={config.webUrl} title={t('link.web')}>
          <BrandMark />
        </a>
        <div className="station-chip">
          <span className="station-code" aria-hidden="true">
            {t('station.bhi.code')}
          </span>
          <span className="station-name">{t('station.bhi')}</span>
        </div>
        <span className="header-spacer" />
        <Clock />
        <ModeChip />
        <div className="header-tools-wrap" ref={tools}>
          <button
            ref={toggle}
            type="button"
            className="header-control header-toggle"
            aria-label={alerts > 0 ? t('header.menu.alerts', { n: alerts }) : t('header.menu')}
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? <X size={20} aria-hidden="true" /> : <MenuIcon size={20} aria-hidden="true" />}
            {alerts > 0 && !open ? (
              <span className="bell-count" aria-hidden="true">
                {alerts}
              </span>
            ) : null}
          </button>
          <div className="header-tools" data-open={open}>
            <AlertsBell />
            <LanguageMenu />
            <ThemeMenu />
            <HelpButton />
            <a
              className="header-control viewer-link"
              href={config.viewerUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t('link.viewer')}
              title={t('link.viewer')}
            >
              <ExternalLink size={18} aria-hidden="true" />
              <span className="tool-label" aria-hidden="true">
                {t('link.viewer')}
              </span>
            </a>
          </div>
        </div>
      </div>
      <DisclaimerBar />
    </header>
  );
}

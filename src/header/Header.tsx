import { ExternalLink, Menu as MenuIcon, X } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { useAppContext } from '../AppContext';
import { appUrl, VIEWER_TAB } from '../config';
import { LanguageMenu } from '../i18n/LanguageMenu';
import { useI18n } from '../i18n/I18nProvider';
import { activeAlertCount } from '../state/store';
import { useStation } from '../state/StoreProvider';
import { useTheme } from '../theme/theme';
import { Account } from './Account';
import { AlertsBell } from './AlertsBell';
import { BrandMark } from './BrandMark';
import { Clock } from './Clock';
import { HelpButton } from './HelpButton';
import { useHeightVar } from './heightVar';
import { useDismiss } from './Menu';
import { ModeChip } from './ModeChip';
import { StationMenu } from './StationMenu';
import { ThemeMenu } from './ThemeMenu';

/** Header block (DESIGN "Header"): mark, station, clock, mode chip, bell, language, theme, help, 3D link, account. The disclaimer is at the bottom of the viewport (decision 131). */
export function Header() {
  const { t, lang } = useI18n();
  const { pref } = useTheme();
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
        <a className="brand" href={appUrl(config.webUrl, pref, lang)} title={t('link.web')}>
          <BrandMark />
        </a>
        <StationMenu />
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
              href={appUrl(config.viewerUrl, pref, lang)}
              target={VIEWER_TAB}
              aria-label={t('link.viewer')}
              title={t('link.viewer.tab')}
            >
              <ExternalLink size={18} aria-hidden="true" />
              <span className="tool-label" aria-hidden="true">
                {t('link.viewer')}
              </span>
            </a>
            <Account />
          </div>
        </div>
      </div>
    </header>
  );
}

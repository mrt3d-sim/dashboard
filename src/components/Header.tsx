import { Check, ExternalLink, Film, Loader, WifiOff } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useAppContext } from '../AppContext';
import logo from '../assets/brand/logo-white.png';
import { LanguageToggle } from '../i18n/LanguageToggle';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';
import type { ConnectionStatus } from '../state/store';
import { useStation } from '../state/StoreProvider';
import { DisclaimerBar } from './DisclaimerBar';
import { StatusBadge, type Tone } from './StatusBadge';

const CONNECTION: Record<ConnectionStatus, { tone: Tone; icon: LucideIcon; label: MessageKey }> = {
  connected: { tone: 'ok', icon: Check, label: 'conn.connected' },
  disconnected: { tone: 'bad', icon: WifiOff, label: 'conn.disconnected' },
  connecting: { tone: 'info', icon: Loader, label: 'conn.connecting' },
  mock: { tone: 'info', icon: Film, label: 'conn.mock' },
};

export function Header() {
  const { t } = useI18n();
  const { config } = useAppContext();
  const clock = useStation((s) => s.station?.snapshot.clock ?? null);
  const simTime = useStation((s) => s.station?.snapshot.sim_time ?? null);
  const connection = useStation((s) => s.connection);
  const conn = CONNECTION[connection];

  return (
    <header className="app-header">
      <div className="sign-band">
        <div className="sign-brand">
          <img src={logo} alt={t('brand.logo_alt')} height={20} />
          <span className="sign-divider" aria-hidden="true" />
          <span className="sign-title">{t('app.title')}</span>
        </div>
        <div className="sign-status">
          <span className="sign-clock">{simTime ?? '--:--:--'}</span>
          {clock ? (
            <>
              <span>{t(`daytype.${clock.day_type}`)}</span>
              <span className="sign-num">{clock.multiplier}×</span>
              {clock.paused ? <span className="sign-paused">{t('header.paused')}</span> : null}
            </>
          ) : null}
          <StatusBadge tone={conn.tone} icon={conn.icon} label={t(conn.label)} />
          <a className="sign-link" href={config.viewerUrl} target="_blank" rel="noopener noreferrer">
            {t('link.viewer')}
            <ExternalLink size={14} aria-hidden="true" />
          </a>
          <a className="sign-link" href={config.webUrl}>
            {t('link.web')}
          </a>
          <LanguageToggle />
        </div>
      </div>
      <div className="queue-rule" />
      <DisclaimerBar />
    </header>
  );
}

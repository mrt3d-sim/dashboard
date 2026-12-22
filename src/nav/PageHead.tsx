import { DoorClosed, WifiOff } from 'lucide-react';
import { ControlResult } from '../controls/ControlResult';
import { StatusBadge } from '../components/StatusBadge';
import { useI18n } from '../i18n/I18nProvider';
import { formatHm } from '../panels/format';
import { isClosed } from '../state/simTime';
import { useStation } from '../state/StoreProvider';
import type { ViewId } from './views';

/** View name, day type in every mode (decision 113), "Stasiun tutup" where the view itself does not say it, and how old the data is while disconnected. */
export function PageHead({ view }: { view: ViewId }) {
  const { t, lang } = useI18n();
  const dayType = useStation((s) => s.station?.snapshot.clock.day_type ?? null);
  const closed = useStation((s) => (s.station ? isClosed(s.station.snapshot) : false));
  /** The stopped clock while disconnected; '' before any data. */
  const stale = useStation((s) => (s.connection === 'disconnected' ? (s.station?.snapshot.sim_time ?? '') : null));
  return (
    <div className="page-head">
      <h1>{t(`nav.${view}`)}</h1>
      {dayType ? <span className="page-daytype">{t(`daytype.${dayType}`)}</span> : null}
      {closed && view !== 'station' ? <StatusBadge tone="muted" icon={DoorClosed} label={t('closed.title')} /> : null}
      <ControlResult group="shortcut" />
      {stale !== null ? (
        <p className="page-stale" role="status">
          <WifiOff size={16} aria-hidden="true" />
          {stale ? t('conn.stale', { t: formatHm(stale, lang, true) }) : t('conn.none')}
        </p>
      ) : null}
    </div>
  );
}

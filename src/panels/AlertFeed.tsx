import { CircleCheck, Info, OctagonAlert, TriangleAlert, type LucideIcon } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import type { Alert, FacilityId, Severity } from '../contracts/types';
import { useI18n } from '../i18n/I18nProvider';
import { useFacilityName } from '../reference/facilityName';
import { alertKey, type LoggedAlert } from '../state/reducer';
import { useStation } from '../state/StoreProvider';
import { formatHm } from './format';

const SEVERITY_ICON: Record<Severity, LucideIcon> = {
  info: Info,
  warning: TriangleAlert,
  critical: OctagonAlert,
};

/** Alert rows, newest first as logged; shared by the panel and the header's bell. */
export function AlertRows({ rows }: { rows: readonly LoggedAlert[] }) {
  const { t, lang } = useI18n();
  const name = useFacilityName();

  const text = (a: Alert): string => {
    const p = a.params;
    switch (a.key) {
      case 'alert.facility_out_of_service':
        return t(a.key, { facility: name((p['facility_id'] ?? '') as FacilityId) });
      case 'alert.platform_crowded':
        return t(a.key, { track: p['track'] ?? '' });
      case 'alert.train_delayed':
        return t(a.key, { train_id: p['train_id'] ?? '', delay_minutes: p['delay_minutes'] ?? '' });
    }
  };

  return (
    <ul className="alert-list">
      {rows.map(({ alert, cleared }) => {
        const Icon = SEVERITY_ICON[alert.severity];
        const from = formatHm(alert.raised_at, lang, true);
        const time = alert.cleared_at ? `${from}–${formatHm(alert.cleared_at, lang, true)}` : from;
        return (
          <li key={alertKey(alert)} className={cleared ? 'alert-row is-cleared' : 'alert-row'} data-severity={alert.severity}>
            <Icon size={16} aria-hidden="true" />
            <div className="alert-main">
              <p className="alert-text">{text(alert)}</p>
              <p className="alert-meta">{t('alert.meta', { severity: t(`severity.${alert.severity}`), t: time })}</p>
            </div>
            {cleared ? <StatusBadge tone="muted" icon={CircleCheck} label={t('alert.cleared')} /> : null}
          </li>
        );
      })}
    </ul>
  );
}

export function AlertFeed() {
  const { t } = useI18n();
  const log = useStation((s) => s.station?.alertLog);
  return (
    <div aria-live="polite" className="alert-feed" role="region" aria-label={t('panel.alerts')} tabIndex={0}>
      {!log || log.length === 0 ? <p className="panel-waiting">{t('alert.empty')}</p> : <AlertRows rows={log} />}
    </div>
  );
}

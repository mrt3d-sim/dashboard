import { Info, OctagonAlert, TriangleAlert, type LucideIcon } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import type { Alert, FacilityId, Severity } from '../contracts/types';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';
import { useFacilityName } from '../reference/facilityName';
import { alertKey } from '../state/reducer';
import { useStation } from '../state/StoreProvider';

const SEVERITY_ICON: Record<Severity, LucideIcon> = {
  info: Info,
  warning: TriangleAlert,
  critical: OctagonAlert,
};

export function AlertFeed() {
  const { t } = useI18n();
  const name = useFacilityName();
  const log = useStation((s) => s.station?.alertLog);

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
    <div aria-live="polite" className="alert-feed">
      {!log || log.length === 0 ? (
        <p className="panel-waiting">{t('alert.empty')}</p>
      ) : (
        <ul className="alert-list">
          {log.map(({ alert, cleared }) => {
            const Icon = SEVERITY_ICON[alert.severity];
            return (
              <li
                key={alertKey(alert)}
                className={cleared ? 'alert-row is-cleared' : 'alert-row'}
                data-severity={alert.severity}
              >
                <div className="alert-meta">
                  <span className="alert-severity">
                    <Icon size={16} aria-hidden="true" />
                    <span>{t(`severity.${alert.severity}` satisfies MessageKey)}</span>
                  </span>
                  {cleared ? <StatusBadge tone="muted" icon={Info} label={t('alert.cleared')} /> : null}
                </div>
                <p className="alert-text">{text(alert)}</p>
                <p className="alert-times num">
                  {alert.raised_at}
                  {alert.cleared_at ? ` → ${alert.cleared_at}` : ''}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

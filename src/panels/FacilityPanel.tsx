import { CircleCheck, OctagonX } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import type { FacilityId } from '../contracts/types';
import { useI18n } from '../i18n/I18nProvider';
import { FACILITY_IDS, facilityMeta } from '../reference/facilities';
import { useFacilityName } from '../reference/facilityName';
import { useStation } from '../state/StoreProvider';

const LEVELS = ['concourse', 'platform'] as const;

export function FacilityPanel() {
  const { t } = useI18n();
  const name = useFacilityName();
  const facilities = useStation((s) => s.station?.snapshot.facilities);
  const out = new Set<FacilityId>((facilities ?? []).filter((f) => f.status === 'out_of_service').map((f) => f.id));

  return (
    <div className="facility-groups">
      {LEVELS.map((level) => {
        const ids = FACILITY_IDS.filter((id) => facilityMeta(id).level === level);
        const sorted = [...ids.filter((i) => out.has(i)), ...ids.filter((i) => !out.has(i))];
        return (
          <div key={level} role="group" aria-labelledby={`facility-level-${level}`} className="facility-group">
            <h3 id={`facility-level-${level}`}>
              {t(`level.${level}`)} <span className="num">{`${ids.filter((i) => !out.has(i)).length}/${ids.length}`}</span>
            </h3>
            <ul className="facility-list">
              {sorted.map((id) => (
                <li key={id} className="facility-row">
                  <span>{name(id)}</span>
                  {out.has(id) ? (
                    <StatusBadge tone="bad" icon={OctagonX} label={t('facility.out_of_service')} />
                  ) : (
                    <StatusBadge tone="plain" icon={CircleCheck} label={t('facility.in_service')} />
                  )}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

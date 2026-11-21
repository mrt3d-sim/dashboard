import { useCallback } from 'react';
import type { FacilityId } from '../contracts/types';
import { useI18n } from '../i18n/I18nProvider';
import { facilityMeta } from './facilities';

export function useFacilityName(): (id: FacilityId) => string {
  const { t } = useI18n();
  return useCallback(
    (id) => {
      try {
        const m = facilityMeta(id);
        return t('facility.name', {
          type: t(`facility.type.${m.type}`),
          n: m.number,
          level: t(`level.inline.${m.level}`),
        });
      } catch {
        return id;
      }
    },
    [t],
  );
}

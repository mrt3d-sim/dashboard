import { useCallback } from 'react';
import type { FacilityId } from '../contracts/types';
import { useI18n, type Translate } from '../i18n/I18nProvider';
import { facilityMeta } from './facilities';

export function facilityName(t: Translate, id: FacilityId): string {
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
}

export function useFacilityName(): (id: FacilityId) => string {
  const { t } = useI18n();
  return useCallback((id) => facilityName(t, id), [t]);
}

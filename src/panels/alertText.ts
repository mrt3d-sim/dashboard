import type { Alert, FacilityId } from '../contracts/types';
import type { Translate } from '../i18n/I18nProvider';
import { facilityName } from '../reference/facilityName';

export function alertText(t: Translate, { key, params: p }: Alert): string {
  switch (key) {
    case 'alert.facility_out_of_service':
      return t(key, { facility: facilityName(t, (p['facility_id'] ?? '') as FacilityId) });
    case 'alert.platform_crowded':
      return t(key, { track: p['track'] ?? '' });
    case 'alert.train_delayed':
      return t(key, { train_id: p['train_id'] ?? '', delay_minutes: p['delay_minutes'] ?? '' });
  }
}

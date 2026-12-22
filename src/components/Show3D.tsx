import { ExternalLink } from 'lucide-react';
import type { FacilityId } from '../contracts/types';
import { useI18n } from '../i18n/I18nProvider';
import { useFacilityName } from '../reference/facilityName';
import { ViewerLink } from './ViewerLink';

/** "Lihat di 3D": the viewer with the camera on this facility or train. */
export function Show3D({ kind, id }: { kind: 'facility' | 'train'; id: string }) {
  const { t } = useI18n();
  const facility = useFacilityName();
  const name = kind === 'facility' ? facility(id as FacilityId) : id;
  return (
    <ViewerLink className="btn" focus={id} aria-label={t('alert.show3d.label', { name })}>
      {t('alert.show3d')}
      <ExternalLink size={14} aria-hidden="true" />
    </ViewerLink>
  );
}

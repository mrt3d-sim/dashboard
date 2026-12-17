import { ExternalLink } from 'lucide-react';
import { useAppContext } from '../AppContext';
import { focusUrl } from '../config';
import type { FacilityId } from '../contracts/types';
import { useI18n } from '../i18n/I18nProvider';
import { useFacilityName } from '../reference/facilityName';

/** "Lihat di 3D": the viewer, in a new tab like the header's link, with the camera on this facility or train. */
export function Show3D({ kind, id }: { kind: 'facility' | 'train'; id: string }) {
  const { t } = useI18n();
  const { config } = useAppContext();
  const facility = useFacilityName();
  const name = kind === 'facility' ? facility(id as FacilityId) : id;
  return (
    <a className="btn" href={focusUrl(config.viewerUrl, id)} target="_blank" rel="noopener noreferrer" aria-label={t('alert.show3d.label', { name })}>
      {t('alert.show3d')}
      <ExternalLink size={14} aria-hidden="true" />
    </a>
  );
}

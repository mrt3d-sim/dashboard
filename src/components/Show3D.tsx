import { ExternalLink } from 'lucide-react';
import { useAppContext } from '../AppContext';
import { focusUrl, VIEWER_TAB } from '../config';
import type { FacilityId } from '../contracts/types';
import { useI18n } from '../i18n/I18nProvider';
import { useFacilityName } from '../reference/facilityName';

/** "Lihat di 3D": the viewer, in the one 3D tab like the header's link (decision 133), with the camera on this facility or train. */
export function Show3D({ kind, id }: { kind: 'facility' | 'train'; id: string }) {
  const { t } = useI18n();
  const { config } = useAppContext();
  const facility = useFacilityName();
  const name = kind === 'facility' ? facility(id as FacilityId) : id;
  return (
    <a className="btn" href={focusUrl(config.viewerUrl, id)} target={VIEWER_TAB} title={t('link.viewer.tab')} aria-label={t('alert.show3d.label', { name })}>
      {t('alert.show3d')}
      <ExternalLink size={14} aria-hidden="true" />
    </a>
  );
}

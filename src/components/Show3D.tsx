import { ExternalLink } from 'lucide-react';
import { useAppContext } from '../AppContext';
import { appUrl, VIEWER_TAB } from '../config';
import type { FacilityId } from '../contracts/types';
import { useI18n } from '../i18n/I18nProvider';
import { useFacilityName } from '../reference/facilityName';
import { useTheme } from '../theme/theme';

/** "Lihat di 3D": the viewer, in the one 3D tab like the header's link (decision 133), with the camera on this facility or train. */
export function Show3D({ kind, id }: { kind: 'facility' | 'train'; id: string }) {
  const { t, lang } = useI18n();
  const { pref } = useTheme();
  const { config } = useAppContext();
  const facility = useFacilityName();
  const name = kind === 'facility' ? facility(id as FacilityId) : id;
  return (
    <a className="btn" href={appUrl(config.viewerUrl, pref, lang, id)} target={VIEWER_TAB} title={t('link.viewer.tab')} aria-label={t('alert.show3d.label', { name })}>
      {t('alert.show3d')}
      <ExternalLink size={14} aria-hidden="true" />
    </a>
  );
}

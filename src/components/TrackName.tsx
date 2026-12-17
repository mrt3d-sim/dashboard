import type { Track } from '../contracts/types';
import { useI18n } from '../i18n/I18nProvider';

/** "Jalur 1" with its series swatch, the same pair everywhere a track is named. */
export function TrackName({ track }: { track: Track }) {
  const { t } = useI18n();
  return (
    <span className="track-name">
      <i className="series-swatch" data-track={track} aria-hidden="true" />
      {t('track.label', { track })}
    </span>
  );
}

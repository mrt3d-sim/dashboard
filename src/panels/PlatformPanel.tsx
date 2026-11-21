import { CrowdMeter } from '../components/CrowdMeter';
import { useI18n } from '../i18n/I18nProvider';
import { useStation } from '../state/StoreProvider';
import { EMPTY } from './format';

export function PlatformPanel() {
  const { t } = useI18n();
  const platforms = useStation((s) => s.station?.snapshot.platforms);
  const sorted = [...(platforms ?? [])].sort((a, b) => a.track - b.track);
  return (
    <div className="platform-list">
      {sorted.map((p) => (
        <section key={p.track} className="platform-card">
          <h3>{t('track.label', { track: p.track })}</h3>
          <div className="stat-block">
            <span className="stat">{p.waiting}</span>
            <span className="stat-label">{t('platform.waiting')}</span>
          </div>
          <CrowdMeter occupancy={p.occupancy} level={p.crowd_level} />
          <p className="platform-next">
            <span className="stat-label">{t('platform.next_departure')}</span>{' '}
            <span className="platform-next-value num">{p.next_departure ?? EMPTY}</span>
          </p>
        </section>
      ))}
    </div>
  );
}

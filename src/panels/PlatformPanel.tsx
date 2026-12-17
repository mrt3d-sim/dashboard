import { CrowdMeter } from '../components/CrowdMeter';
import { TrackName } from '../components/TrackName';
import { useI18n } from '../i18n/I18nProvider';
import { useStation } from '../state/StoreProvider';
import { isClosed } from '../state/simTime';
import { EMPTY, formatHm } from './format';

export function PlatformPanel() {
  const { t, lang } = useI18n();
  const closed = useStation((s) => (s.station ? isClosed(s.station.snapshot) : false));
  const platforms = useStation((s) => s.station?.snapshot.platforms);
  const sorted = [...(platforms ?? [])].sort((a, b) => a.track - b.track);
  return (
    <div className="platform-list">
      {sorted.map((p) => (
        <section key={p.track} className="platform-card">
          <h3>
            <TrackName track={p.track} />
          </h3>
          <p className="platform-waiting">
            <b className="num">{p.waiting}</b> <span className="stat-label">{t('platform.waiting')}</span>
          </p>
          <CrowdMeter occupancy={p.occupancy} level={p.crowd_level} />
          <p className="platform-next">
            <span className="stat-label">{t('platform.next_departure')}</span>{' '}
            <span className="platform-next-value num">{closed ? t('closed.title') : p.next_departure ? formatHm(p.next_departure, lang, true) : EMPTY}</span>
          </p>
        </section>
      ))}
    </div>
  );
}

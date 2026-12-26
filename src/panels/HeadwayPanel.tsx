import { Duration } from '../components/Duration';
import { TrackName } from '../components/TrackName';
import { WideTable } from '../components/WideTable';
import { useI18n } from '../i18n/I18nProvider';
import { headway, toSeconds } from '../reference/headway';
import { useStation } from '../state/StoreProvider';
import { formatHm } from './format';
import { LateChip } from './tables';

export function HeadwayPanel() {
  const { t, lang } = useI18n();
  const departures = useStation((s) => s.station?.snapshot.recent_departures) ?? [];
  const gap = headway(departures);
  const latest = departures.slice(-8).reverse();

  return (
    <div className="headway">
      <div className="stat-row">
        <div className="stat-block">
          <span className="stat">
            <Duration seconds={gap?.actual ?? null} />
          </span>
          <span className="stat-label">{t('headway.current')}</span>
        </div>
        <div className="stat-block">
          <span className="stat">
            <Duration seconds={gap?.scheduled ?? null} />
          </span>
          <span className="stat-label">{t('headway.scheduled')}</span>
        </div>
      </div>
      {latest.length > 0 ? (
        <WideTable name={t('panel.headway')}>
          <table className="data-table departure-table">
            <thead>
              <tr>
                <th scope="col">{t('headway.col.train')}</th>
                <th scope="col">{t('headway.col.track')}</th>
                <th scope="col" className="num">{t('headway.col.scheduled')}</th>
                <th scope="col" className="num">{t('headway.col.actual')}</th>
                <th scope="col" className="num">{t('headway.col.delay')}</th>
              </tr>
            </thead>
            <tbody>
              {latest.map((d) => (
                <tr key={`${d.train_id}-${d.actual}`}>
                  <td className="departure-id">{d.train_id}</td>
                  <td>
                    <TrackName track={d.track} />
                  </td>
                  <td className="num">{formatHm(d.scheduled, lang, true)}</td>
                  <td className="num">{formatHm(d.actual, lang, true)}</td>
                  <td className="num">
                    <LateChip seconds={toSeconds(d.actual) - toSeconds(d.scheduled)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </WideTable>
      ) : null}
    </div>
  );
}

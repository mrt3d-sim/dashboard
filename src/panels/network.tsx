import { ArrowRight, CircleDot } from 'lucide-react';
import { StatusBadge } from '../components/StatusBadge';
import { useI18n } from '../i18n/I18nProvider';
import { KpiCards } from '../kpi/KpiCards';
import { LINE, LIVE_STATION } from '../reference/stations';

/** Decision 134: the line schematic, south to north; across the page on wide screens, down it on narrow ones. */
export function LineMap() {
  const { t, lang } = useI18n();
  const first = LINE.stations[0]!;
  const last = LINE.stations.at(-1)!;
  return (
    <>
      <ol
        className="line-map"
        aria-label={t('line.label', { line: LINE.name[lang], n: LINE.stations.length, from: first.name, to: last.name })}
      >
        {LINE.stations.map((s) => (
          <li key={s.id} className="line-stop" data-status={s.status}>
            <span className="line-dot" aria-hidden="true" />
            {s.status === 'live' ? (
              <a className="line-name" href="#station">
                {s.name}
                <span className="sr-only">, {t('station.live')}</span>
              </a>
            ) : (
              <span className="line-name">
                {s.name}
                <span className="sr-only">, {t('station.not_simulated')}</span>
              </span>
            )}
          </li>
        ))}
      </ol>
      <p className="line-legend" aria-hidden="true">
        <span data-status="live">
          <span className="line-dot" />
          {t('station.live')}
        </span>
        <span data-status="not_simulated">
          <span className="line-dot" />
          {t('station.not_simulated')}
        </span>
      </p>
    </>
  );
}

/** Bundaran HI on the overview: its KPIs, and the way into the station views. */
export function LiveStation() {
  const { t } = useI18n();
  return (
    <div className="live-station">
      <div className="live-station-head">
        <StatusBadge tone="plain" icon={CircleDot} label={t('station.live')} />
        <a className="btn" href="#station">
          {t('station.open', { name: LIVE_STATION.name })}
          <ArrowRight size={14} aria-hidden="true" />
        </a>
      </div>
      <KpiCards />
    </div>
  );
}

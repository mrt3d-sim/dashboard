import { CircleCheck, OctagonX } from 'lucide-react';
import type { ReactNode } from 'react';
import { CROWD_ICON, CROWD_TONE } from '../components/CrowdMeter';
import { StatusBadge } from '../components/StatusBadge';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';
import { EMPTY, formatHm, formatPercent } from '../panels/format';
import { useFacilityName } from '../reference/facilityName';
import { useStationStore, useStationThrottled } from '../state/StoreProvider';
import { facilitiesDown, kpiBufferFor, kpis } from './kpis';
import { Sparkline } from './Sparkline';

const REFRESH_MS = 500;

function Card({ label, hint, value, of, change, note, spark }: {
  label: MessageKey;
  hint?: string;
  value: string;
  of?: string;
  change?: ReactNode;
  note: ReactNode;
  spark?: ReactNode;
}) {
  const { t } = useI18n();
  return (
    <dl className="kpi" title={hint}>
      <dt>{t(label)}</dt>
      <dd className="kpi-value">
        <span>
          <b>{value}</b>
          {of ? <small>{of}</small> : null}
        </span>
        {change}
      </dd>
      <dd className="kpi-note">{note}</dd>
      {spark ? <dd className="kpi-spark">{spark}</dd> : null}
    </dl>
  );
}

/** A change over the 15-minute window; `bad` is the direction that is worse, so the tone follows the meaning. */
function Change({ n, unit, bad }: { n: number; unit: 'kpi.change' | 'kpi.change.points'; bad: 'up' | 'down' }) {
  const { t } = useI18n();
  if (n === 0) return <span className="kpi-change">{t('kpi.change.none')}</span>;
  const dir = n > 0 ? 'up' : 'down';
  return (
    <span className="kpi-change" data-tone={dir === bad ? 'warn' : undefined}>
      <span aria-hidden="true">{n > 0 ? '▲' : '▼'}</span> <span className="sr-only">{t(`kpi.change.${dir}`)} </span>
      {t(unit, { n: Math.abs(n) })}
    </span>
  );
}

/** KPI row (DESIGN "KPI card"): only figures the simulation has; the last hour, from the client-side buffer. */
export function KpiCards() {
  const { t, lang } = useI18n();
  const name = useFacilityName();
  const s = useStationThrottled((st) => st.station?.snapshot ?? null, REFRESH_MS);
  const buffer = kpiBufferFor(useStationStore());
  const k = s ? kpis(buffer, s) : null;
  const down = s ? facilitiesDown(s) : [];
  const total = s?.facilities.length ?? 0;
  const worst = down[0];
  const pending = t('panel.waiting');
  const fullest = s?.platforms.filter((p) => p.crowd_level !== 'normal').sort((a, b) => b.occupancy - a.occupancy)[0];
  return (
    <section className="kpis" aria-label={t('kpi.title')}>
      <Card
        label="kpi.waiting"
        value={k ? String(k.waiting) : EMPTY}
        change={k && k.waitingDelta !== null ? <Change n={k.waitingDelta} unit="kpi.change" bad="up" /> : null}
        note={
          fullest ? (
            <StatusBadge
              tone={CROWD_TONE[fullest.crowd_level]}
              icon={CROWD_ICON[fullest.crowd_level]}
              label={`${t('track.label', { track: fullest.track })} · ${t(`crowd.${fullest.crowd_level}`)} ${formatPercent(fullest.occupancy, lang)}`}
            />
          ) : k ? (k.deltaFrom !== null ? t('kpi.change.from', { t: formatHm(k.deltaFrom, lang) }) : t('kpi.waiting.note')) : pending
        }
        spark={k ? <Sparkline kind="waiting" series={k.series} now={k.now} /> : null}
      />
      <Card
        label="kpi.departures"
        value={k ? String(k.departed) : EMPTY}
        change={k ? <span className="kpi-change">{t('kpi.scheduled', { n: k.scheduled })}</span> : null}
        note={k ? (k.partialFrom !== null ? t('kpi.since', { t: formatHm(k.partialFrom, lang) }) : t('kpi.hour')) : pending}
        spark={k ? <Sparkline kind="departures" series={k.series} now={k.now} /> : null}
      />
      <Card
        label="kpi.on_time"
        hint={t('kpi.on_time.hint')}
        value={k && k.departed > 0 ? formatPercent(k.onTime / k.departed, lang) : EMPTY}
        change={k && k.onTimeDelta !== null ? <Change n={k.onTimeDelta} unit="kpi.change.points" bad="down" /> : null}
        note={k ? (k.departed > 0 ? t('kpi.on_time.of', { n: k.onTime, of: k.departed }) : t('kpi.on_time.none')) : pending}
        spark={k ? <Sparkline kind="on_time" series={k.series} now={k.now} /> : null}
      />
      <Card
        label="kpi.facilities"
        value={s ? String(total - down.length) : EMPTY}
        of={s ? `/${total}` : undefined}
        change={
          s ? (
            down.length > 0 ? (
              <StatusBadge tone="bad" icon={OctagonX} label={t('kpi.facilities.down', { n: down.length })} />
            ) : (
              <StatusBadge tone="plain" icon={CircleCheck} label={t('kpi.facilities.ok')} />
            )
          ) : null
        }
        note={
          !s
            ? pending
            : worst
              ? worst.since
                ? t('kpi.facilities.since', { facility: name(worst.id), t: formatHm(worst.since, lang) })
                : name(worst.id)
              : t('kpi.facilities.none')
        }
      />
    </section>
  );
}

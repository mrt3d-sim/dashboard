import type { ReactNode } from 'react';
import { CROWD_ICON, CROWD_TONE } from '../components/CrowdMeter';
import { StatusBadge } from '../components/StatusBadge';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';
import { EMPTY, formatHm, formatPercent } from '../panels/format';
import { useFacilityName } from '../reference/facilityName';
import { isClosed } from '../state/simTime';
import { useStation, useStationStore, useStationThrottled } from '../state/StoreProvider';
import { facilitiesDown, kpiBufferFor, kpis } from './kpis';

const REFRESH_MS = 500;

/** `of` stands small beside the figure; `said` is the two in words, for a voice; `alert` turns the note into the reason the figure is not as it should be. */
function Figure({ label, hint, value, of, said, note, alert = false }: { label: MessageKey; hint?: string; value: string; of?: string | undefined; said?: string | undefined; note: ReactNode; alert?: boolean }) {
  const { t } = useI18n();
  return (
    <dl className="kpi" title={hint}>
      <dt>{t(label)}</dt>
      <dd className="kpi-value num">
        <b aria-hidden={said !== undefined || undefined}>{value}</b>
        {of ? <small aria-hidden={said !== undefined || undefined}>{of}</small> : null}
        {said ? <span className="sr-only">{said}</span> : null}
      </dd>
      <dd className="kpi-note" data-alert={alert || undefined}>
        {note}
      </dd>
    </dl>
  );
}

/** A change of the on-time share over the 15-minute window; only a fall is marked. */
function Change({ n }: { n: number }) {
  const { t } = useI18n();
  if (n === 0) return null;
  const dir = n > 0 ? 'up' : 'down';
  return (
    <span className="kpi-change" data-tone={dir === 'down' ? 'warn' : undefined}>
      <span aria-hidden="true">{n > 0 ? '▲' : '▼'}</span> <span className="sr-only">{t(`kpi.change.${dir}`)} </span>
      {t('kpi.change.points', { n: Math.abs(n) })}
    </span>
  );
}

/** Key figures (DESIGN "KPI card"): only what the simulation has, over the last hour from the client-side buffer. A closed station has none. */
export function KpiCards() {
  const { t, lang } = useI18n();
  const name = useFacilityName();
  const s = useStationThrottled((st) => st.station?.snapshot ?? null, REFRESH_MS);
  const buffer = kpiBufferFor(useStationStore());
  const waiting = useStation((st) => st.past === 'awaited') && !buffer.past;
  if (s && isClosed(s)) return null;
  const k = s ? kpis(buffer, s) : null;
  /** The figures of the last hour, once what came before is there. */
  const hour = waiting ? null : k;
  const down = s ? facilitiesDown(s) : [];
  const total = s?.facilities.length ?? 0;
  const worst = down[0];
  const pending = t('panel.waiting');
  const fullest = s?.platforms.filter((p) => p.crowd_level !== 'normal').sort((a, b) => b.occupancy - a.occupancy)[0];
  const percent = hour && hour.departed > 0 ? Math.round((hour.onTime / hour.departed) * 100) : null;
  return (
    <section className="kpis" aria-label={t('kpi.title')}>
      <Figure
        label="kpi.people"
        value={k ? String(k.people) : EMPTY}
        note={
          fullest ? (
            <StatusBadge
              tone={CROWD_TONE[fullest.crowd_level]}
              icon={CROWD_ICON[fullest.crowd_level]}
              label={`${t('track.label', { track: fullest.track })} · ${t(`crowd.${fullest.crowd_level}`)} ${formatPercent(fullest.occupancy, lang)}`}
            />
          ) : hour ? (
            t('kpi.people.note', { waiting: hour.waiting, peak: hour.peak.n, t: formatHm(hour.peak.t, lang) })
          ) : (
            pending
          )
        }
      />
      <Figure
        label="kpi.departures"
        value={hour ? String(hour.departed) : EMPTY}
        of={hour ? t('kpi.scheduled', { n: hour.scheduled }) : undefined}
        note={hour ? (hour.partialFrom !== null ? t('kpi.since', { t: formatHm(hour.partialFrom, lang) }) : t('kpi.hour')) : pending}
      />
      <Figure
        label="kpi.on_time"
        hint={t('kpi.on_time.hint')}
        value={percent === null ? EMPTY : String(percent)}
        of={percent === null ? undefined : '%'}
        note={
          hour ? (
            hour.departed > 0 ? (
              <>
                {t('kpi.on_time.of', { n: hour.onTime, of: hour.departed })} {hour.onTimeDelta === null ? null : <Change n={hour.onTimeDelta} />}
              </>
            ) : (
              t('kpi.on_time.none')
            )
          ) : (
            pending
          )
        }
      />
      <Figure
        label="kpi.facilities"
        value={s ? String(total - down.length) : EMPTY}
        of={s ? `/${total}` : undefined}
        said={s ? t('facility.group.count', { n: total - down.length, of: total }) : undefined}
        alert={down.length > 0}
        note={
          !s
            ? pending
            : worst
              ? `${worst.since ? t('kpi.facilities.since', { facility: name(worst.id), t: formatHm(worst.since, lang) }) : name(worst.id)}${down.length > 1 ? ` ${t('kpi.facilities.more', { n: down.length - 1 })}` : ''}`
              : t('kpi.facilities.none')
        }
      />
    </section>
  );
}

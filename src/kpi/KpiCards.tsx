import type { ReactNode } from 'react';
import { CROWD_ICON, CROWD_TONE } from '../components/CrowdMeter';
import { StatusBadge } from '../components/StatusBadge';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';
import { EMPTY, formatHm, formatPercent } from '../panels/format';
import { useFacilityName } from '../reference/facilityName';
import { isClosed } from '../state/simTime';
import { useStationStore, useStationThrottled } from '../state/StoreProvider';
import { facilitiesDown, kpiBufferFor, kpis } from './kpis';

const REFRESH_MS = 500;

/** `of` and `unit` stand small beside the figure; `alert` turns the note into the reason the figure is not as it should be. */
function Figure({ label, hint, value, of, note, alert = false }: { label: MessageKey; hint?: string; value: string; of?: string | undefined; note: ReactNode; alert?: boolean }) {
  const { t } = useI18n();
  return (
    <dl className="kpi" title={hint}>
      <dt>{t(label)}</dt>
      <dd className="kpi-value num">
        <b>{value}</b>
        {of ? <small>{of}</small> : null}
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
  if (s && isClosed(s)) return null;
  const k = s ? kpis(buffer, s) : null;
  const down = s ? facilitiesDown(s) : [];
  const total = s?.facilities.length ?? 0;
  const worst = down[0];
  const pending = t('panel.waiting');
  const fullest = s?.platforms.filter((p) => p.crowd_level !== 'normal').sort((a, b) => b.occupancy - a.occupancy)[0];
  const percent = k && k.departed > 0 ? Math.round((k.onTime / k.departed) * 100) : null;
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
          ) : k ? (
            t('kpi.people.note', { waiting: k.waiting, peak: k.peak.n, t: formatHm(k.peak.t, lang) })
          ) : (
            pending
          )
        }
      />
      <Figure
        label="kpi.departures"
        value={k ? String(k.departed) : EMPTY}
        of={k ? t('kpi.scheduled', { n: k.scheduled }) : undefined}
        note={k ? (k.partialFrom !== null ? t('kpi.since', { t: formatHm(k.partialFrom, lang) }) : t('kpi.hour')) : pending}
      />
      <Figure
        label="kpi.on_time"
        hint={t('kpi.on_time.hint')}
        value={percent === null ? EMPTY : String(percent)}
        of={percent === null ? undefined : '%'}
        note={
          k ? (
            k.departed > 0 ? (
              <>
                {t('kpi.on_time.of', { n: k.onTime, of: k.departed })} {k.onTimeDelta === null ? null : <Change n={k.onTimeDelta} />}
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

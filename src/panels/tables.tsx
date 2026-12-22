import { CircleCheck, OctagonX, TimerReset } from 'lucide-react';
import { useState } from 'react';
import { CROWD_ICON, CROWD_TONE, CrowdMeter } from '../components/CrowdMeter';
import { DataTable, type Column } from '../components/DataTable';
import { Show3D } from '../components/Show3D';
import { StatusBadge } from '../components/StatusBadge';
import { Tabs } from '../components/Tabs';
import { TrackName } from '../components/TrackName';
import type { FacilityId, Platform, Train } from '../contracts/types';
import { useI18n } from '../i18n/I18nProvider';
import { facilitiesDown, ON_TIME_S } from '../kpi/kpis';
import { rowHash, useRowTarget } from '../nav/views';
import { FACILITY_IDS, facilityMeta, LEVELS } from '../reference/facilities';
import { isClosed } from '../state/simTime';
import { useStation } from '../state/StoreProvider';
import { EMPTY, formatDuration, formatHm, formatPercent } from './format';

/** Only faults are tinted (the viewer's rule): a train is late beyond the on-time window (decision 106). */
export function LateChip({ seconds }: { seconds: number }) {
  if (seconds <= 0) return EMPTY;
  const label = `+${formatDuration(seconds)}`;
  return seconds > ON_TIME_S ? <StatusBadge tone="warn" icon={TimerReset} label={label} /> : label;
}

export function PlatformTable() {
  const { t, lang } = useI18n();
  const closed = useStation((s) => (s.station ? isClosed(s.station.snapshot) : false));
  const platforms = useStation((s) => s.station?.snapshot.platforms) ?? [];
  const columns: Column<Platform>[] = [
    { label: 'nav.platform', cell: (p) => <TrackName track={p.track} /> },
    {
      label: 'train.col.state',
      cell: (p) => <StatusBadge tone={CROWD_TONE[p.crowd_level]} icon={CROWD_ICON[p.crowd_level]} label={t(`crowd.${p.crowd_level}`)} />,
    },
    { label: 'platform.occupancy', cell: (p) => <CrowdMeter occupancy={p.occupancy} level={p.crowd_level} /> },
    { label: 'platform.waiting', num: true, cell: (p) => p.waiting },
    {
      label: 'platform.next_departure',
      num: true,
      cell: (p) => (closed ? <span className="words">{t('closed.title')}</span> : p.next_departure ? formatHm(p.next_departure, lang, true) : EMPTY),
    },
  ];
  return (
    <>
      <DataTable
        caption={t('panel.platform_load')}
        columns={columns}
        rows={[...platforms].sort((a, b) => a.track - b.track)}
        rowId={(p) => rowHash({ kind: 'platform', id: String(p.track) }).slice(1)}
      />
      <p className="table-note">{t('platform.note')}</p>
    </>
  );
}

export function TrainTable() {
  const { t, lang } = useI18n();
  const trains = useStation((s) => s.station?.snapshot.trains) ?? [];
  const target = useRowTarget();
  const id = (tr: { id: string }) => rowHash({ kind: 'train', id: tr.id }).slice(1);
  const missing = target?.startsWith('trains/') && !trains.some((tr) => id(tr) === target) ? target.split('/')[1]! : null;
  const columns: Column<Train>[] = [
    { label: 'train.col.id', sort: (tr) => tr.id, cell: (tr) => tr.id },
    { label: 'train.col.track', sort: (tr) => tr.track, cell: (tr) => <TrackName track={tr.track} /> },
    { label: 'train.col.state', cell: (tr) => t(`train.state.${tr.state}`) },
    {
      label: 'train.col.load',
      num: true,
      sort: (tr) => tr.load,
      cell: (tr) => (
        <span className="load">
          <span className="load-bar" aria-hidden="true">
            <span style={{ width: `${Math.min(100, Math.round(tr.load * 100))}%` }} />
          </span>
          {formatPercent(tr.load, lang)}
        </span>
      ),
    },
    { label: 'train.col.scheduled', num: true, sort: (tr) => tr.scheduled_departure, cell: (tr) => formatHm(tr.scheduled_departure, lang, true) },
    { label: 'train.col.delay', num: true, sort: (tr) => tr.delay_s, cell: (tr) => <LateChip seconds={tr.delay_s} /> },
  ];
  return (
    <>
      {missing ? (
        <p className="table-note" role="status">
          {t('train.missing', { train: missing })}
        </p>
      ) : null}
      {trains.length === 0 ? (
        <p className="panel-waiting">{t('train.none')}</p>
      ) : (
        <DataTable
          caption={t('panel.trains')}
          columns={columns}
          rows={[...trains].sort((a, b) => a.scheduled_departure.localeCompare(b.scheduled_departure))}
          rowId={id}
          action={(tr) => <Show3D kind="train" id={tr.id} />}
        />
      )}
    </>
  );
}

/** All facilities by level (DASH-03), those out of service first. */
export function FacilityTable() {
  const { t, lang } = useI18n();
  const snapshot = useStation((s) => s.station?.snapshot ?? null);
  const down = new Map(snapshot ? facilitiesDown(snapshot).map((f) => [f.id, f.since]) : []);
  const order = (id: FacilityId) => FACILITY_IDS.indexOf(id) + (down.has(id) ? -2 : LEVELS.indexOf(facilityMeta(id).level)) * FACILITY_IDS.length;
  const columns: Column<FacilityId>[] = [
    {
      label: 'control.facility.select',
      sort: (id) => FACILITY_IDS.indexOf(id),
      cell: (id) => t('facility.short', { type: t(`facility.type.${facilityMeta(id).type}`), n: facilityMeta(id).number }),
    },
    { label: 'facility.col.level', sort: (id) => facilityMeta(id).level, cell: (id) => t(`level.${facilityMeta(id).level}`) },
    {
      label: 'train.col.state',
      sort: (id) => (down.has(id) ? 0 : 1),
      cell: (id) => {
        const since = down.get(id);
        return down.has(id) ? (
          <span className="status-since">
            <StatusBadge tone="bad" icon={OctagonX} label={t('facility.out_of_service')} />
            {since ? <span className="num">{t('facility.since', { t: formatHm(since, lang) })}</span> : null}
          </span>
        ) : (
          <StatusBadge tone="plain" icon={CircleCheck} label={t('facility.in_service')} />
        );
      },
    },
  ];
  return (
    <DataTable
      caption={t('panel.facilities')}
      columns={columns}
      rows={[...FACILITY_IDS].sort((a, b) => order(a) - order(b))}
      rowId={(id) => rowHash({ kind: 'facility', id }).slice(1)}
      action={(id) => <Show3D kind="facility" id={id} />}
    />
  );
}

type TableTab = 'platforms' | 'trains' | 'facilities';
const BODY = { platforms: PlatformTable, trains: TrainTable, facilities: FacilityTable };

/** Peron / Kereta / Fasilitas in one panel (DESIGN "Tabbed table"). */
export function TabbedTable() {
  const { t } = useI18n();
  const trains = useStation((s) => s.station?.snapshot.trains.length ?? 0);
  const down = useStation((s) => s.station?.snapshot.facilities.filter((f) => f.status === 'out_of_service').length ?? 0);
  const target = useRowTarget();
  const [tab, setTab] = useState<TableTab>('platforms');
  const [seen, setSeen] = useState<string | null>(null);
  // A link to a platform row opens its tab.
  if (target !== seen) {
    setSeen(target);
    if (target) setTab('platforms');
  }
  const Body = BODY[tab];
  return (
    <Tabs
      label={t('panel.details')}
      tabs={[
        { id: 'platforms', label: t('nav.platform') },
        { id: 'trains', label: t('nav.trains'), count: trains },
        { id: 'facilities', label: t('nav.facilities'), count: `${FACILITY_IDS.length - down}/${FACILITY_IDS.length}` },
      ]}
      value={tab}
      onChange={(next) => {
        setTab(next);
        // Leaves the row the hash named, so the same link works again.
        if (target) location.replace('#station');
      }}
      panelClass="table-panel"
    >
      <Body />
    </Tabs>
  );
}

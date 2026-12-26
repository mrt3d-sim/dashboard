import { ChevronDown, ChevronRight, CircleCheck, OctagonX, Search, TimerReset } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { CROWD_ICON, CROWD_TONE, CrowdMeter } from '../components/CrowdMeter';
import { DataRow, DataTable, useTargetRow, type Column } from '../components/DataTable';
import { Duration } from '../components/Duration';
import { Show3D } from '../components/Show3D';
import { StatusBadge } from '../components/StatusBadge';
import { Tabs } from '../components/Tabs';
import { TrackName } from '../components/TrackName';
import { WideTable } from '../components/WideTable';
import type { FacilityId, FacilityType, Platform, Train } from '../contracts/types';
import { useI18n } from '../i18n/I18nProvider';
import { facilitiesDown, ON_TIME_S } from '../kpi/kpis';
import { rowHash, useRowTarget } from '../nav/views';
import { FACILITY_IDS, facilityMeta } from '../reference/facilities';
import { isClosed } from '../state/simTime';
import { useStation } from '../state/StoreProvider';
import { EMPTY, formatHm, formatPercent } from './format';

/** Only faults are tinted (the viewer's rule): a train is late beyond the on-time window (decision 106). */
export function LateChip({ seconds }: { seconds: number }) {
  if (seconds <= 0) return EMPTY;
  const label = <Duration seconds={seconds} sign="+" />;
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

const FACILITY_TYPES = [...new Set(FACILITY_IDS.map((id) => facilityMeta(id).type))];
const ofType = (type: FacilityType) => FACILITY_IDS.filter((id) => facilityMeta(id).type === type);
/** A longer group starts closed: its count says enough while all of it works. */
const SHORT_GROUP = 3;
const facilityRow = (id: FacilityId) => rowHash({ kind: 'facility', id }).slice(1);

/** All facilities (DASH-03): those out of service first and always in view, whatever the search says, the rest by type. */
export function FacilityTable() {
  const { t, lang } = useI18n();
  const snapshot = useStation((s) => s.station?.snapshot ?? null);
  const body = useRef<HTMLTableSectionElement>(null);
  const target = useTargetRow(body);
  const linked = FACILITY_IDS.find((id) => facilityRow(id) === target);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(() => FACILITY_TYPES.filter((type) => ofType(type).length <= SHORT_GROUP));
  const [seen, setSeen] = useState<string | null>(null);
  // A link opens the group of its row, also of one out of service: back in service, the row returns to that group.
  if (target !== seen) {
    setSeen(target);
    if (linked) {
      setQuery('');
      setOpen([...open, facilityMeta(linked).type]);
    }
  }
  // Leaves the row the hash named, so the same link works again.
  const leaveRow = () => {
    if (linked) location.replace('#facilities');
  };

  const name = (id: FacilityId) => t('facility.short', { type: t(`facility.type.${facilityMeta(id).type}`), n: facilityMeta(id).number });
  const level = (id: FacilityId) => t(`level.${facilityMeta(id).level}`);
  const words = query.toLowerCase().split(/[\s,]+/).filter(Boolean);
  const searching = words.length > 0;
  const matches = FACILITY_IDS.filter((id) => {
    const text = `${name(id)} ${level(id)} ${id}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });

  const since = new Map(snapshot ? facilitiesDown(snapshot).map((f) => [f.id, f.since]) : []);
  const down = FACILITY_IDS.filter((id) => since.has(id));
  const columns: Column<FacilityId>[] = [
    { label: 'control.facility.select', cell: name },
    { label: 'facility.col.level', cell: level },
    {
      label: 'train.col.state',
      cell: (id) => {
        const from = since.get(id);
        return since.has(id) ? (
          <span className="status-since">
            <StatusBadge tone="bad" icon={OctagonX} label={t('facility.out_of_service')} />
            {from ? <span className="num">{t('facility.since', { t: formatHm(from, lang) })}</span> : null}
          </span>
        ) : (
          <StatusBadge tone="plain" icon={CircleCheck} label={t('facility.in_service')} />
        );
      },
    },
  ];
  const row = (id: FacilityId) => (
    <DataRow key={id} row={id} id={facilityRow(id)} columns={columns} current={id === linked} action={() => <Show3D kind="facility" id={id} />} />
  );
  const head = (key: string, content: ReactNode) => (
    <tr key={key} className="group-row" data-group={key}>
      <th colSpan={columns.length} scope="colgroup">
        {content}
      </th>
    </tr>
  );

  // One flat list in one tbody: React then moves a row that changes blocks instead of making a new one, and it keeps the focus.
  const rows: ReactNode[] = down.map(row);
  if (down.length > 0) {
    rows.unshift(
      head(
        'down',
        <span className="group-head">
          <OctagonX size={16} aria-hidden="true" />
          {t('facility.out_of_service')} <span className="num">{down.length}</span>
        </span>,
      ),
    );
  }
  for (const type of FACILITY_TYPES) {
    const all = ofType(type);
    const working = all.filter((id) => !since.has(id));
    const expanded = open.includes(type);
    const shown = searching ? working.filter((id) => matches.includes(id)) : expanded ? working : [];
    if (searching && shown.length === 0) continue;
    const Chevron = expanded ? ChevronDown : ChevronRight;
    const label = (
      <>
        <span className="group-name">{t(`facility.type.${type}`)}</span>{' '}
        <span className="group-count">
          <span className="num" aria-hidden="true">
            {working.length}/{all.length}
          </span>
          <span className="sr-only">{t('facility.group.count', { n: working.length, of: all.length })}</span>{' '}
          {t('facility.group.in_service')}
        </span>
      </>
    );
    rows.push(
      head(
        type,
        // Nothing to open or close while the search decides what shows, or when the whole group stands above.
        searching || working.length === 0 ? (
          <span className="group-head">{label}</span>
        ) : (
          <button
            type="button"
            className="group-head"
            aria-expanded={expanded}
            onClick={() => {
              setOpen(expanded ? open.filter((x) => x !== type) : [...open, type]);
              leaveRow();
            }}
          >
            <Chevron size={16} aria-hidden="true" />
            {label}
          </button>
        ),
      ),
      ...shown.map(row),
    );
  }

  return (
    <>
      <div className="facility-search">
        <span className="search-field">
          <Search size={16} aria-hidden="true" />
          <input
            type="search"
            className="field"
            aria-label={t('facility.search')}
            placeholder={t('facility.search.hint')}
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              leaveRow();
            }}
          />
        </span>
        <p role="status">
          {searching ? (
            matches.length > 0 ? t('facility.search.found', { n: matches.length }) : t('facility.search.none')
          ) : down.length === 0 ? (
            <StatusBadge tone="plain" icon={CircleCheck} label={t('facility.all_in_service', { n: FACILITY_IDS.length })} />
          ) : null}
        </p>
      </div>
      {rows.length > 0 ? (
        <WideTable name={t('panel.facilities')}>
          <table className="data-table facility-table">
            <caption className="sr-only">{t('panel.facilities')}</caption>
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c.label} scope="col">
                    {t(c.label)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody ref={body}>{rows}</tbody>
          </table>
        </WideTable>
      ) : null}
    </>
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

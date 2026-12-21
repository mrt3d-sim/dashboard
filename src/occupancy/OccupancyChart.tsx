import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { CROWD_ICON, CROWD_TONE } from '../components/CrowdMeter';
import { PillRadioGroup } from '../components/PillRadioGroup';
import type { Span } from '../components/Panel';
import { StatusBadge } from '../components/StatusBadge';
import { TrackName } from '../components/TrackName';
import type { Track } from '../contracts/types';
import { useI18n } from '../i18n/I18nProvider';
import { EMPTY, formatDuration, formatHm } from '../panels/format';
import { useFacilityName } from '../reference/facilityName';
import { isClosed } from '../state/simTime';
import { useStation, useStationStore, useStationThrottled } from '../state/StoreProvider';
import { DWELL_S, RANGES, chartModel, departure, occupancyBufferFor, placeLabels, type ChartIncident, type ChartModel, type RangeMin, type Run } from './occupancy';

const KEY = 'occupancyRange';
const TRACKS: Track[] = [1, 2];
/** Redrawn per sim tick at most four times a second, never per frame. */
const REDRAW_MS = 250;
const TOP_H = 20;
const AXIS_H = 18;
/** Text needs this much of a block to sit inside it. */
const LABEL_MIN_W = 40;
/** Below this the plot scrolls instead of squeezing a seven-minute block under its train id. */
const minWidth = (range: RangeMin): number => range * (range === 120 ? 5 : 8);
/** Widths of the 12 px labels per character, condensed and normal. shortcut: estimated, measure the text if a label font changes. */
const CHAR_W = 5.8;
const CHAR_W_NORMAL = 6.8;

function storedRange(): RangeMin {
  try {
    const v = Number(localStorage.getItem(KEY));
    return RANGES.find((r) => r === v) ?? 45;
  } catch {
    return 45;
  }
}

/** Width and height of an element, followed on resize; the SVG is drawn in real pixels so text never scales. */
function useSize(ref: RefObject<HTMLElement | null>): { w: number; h: number } {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setSize((s) => (s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }));
    read();
    if (typeof ResizeObserver !== 'function') return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

/** `left`, `right`: the part of the plot in view; labels it would cut are left out. */
function Graph({ m, w, h, left, right, range, incidentLabel }: { m: ChartModel; w: number; h: number; left: number; right: number; range: RangeMin; incidentLabel(i: ChartIncident): string }) {
  const { t, lang } = useI18n();
  const rowH = (h - TOP_H - AXIS_H) / 2;
  const base = h - AXIS_H;
  const x = (s: number) => ((s - m.from) / (m.to - m.from)) * w;
  const y = (track: Track) => TOP_H + (track - 1) * rowH;
  const block = Math.min(36, rowH * 0.6);
  const gridS = (range === 120 ? 15 : 5) * 60;
  const out: ReactNode[] = [];

  if (m.since > m.from) {
    const label = t('chart.unrecorded');
    out.push(<rect key="since" className="g-unknown" x={0} y={TOP_H} width={x(m.since)} height={base - TOP_H} />);
    // Without runs the reason text stands here instead.
    if (m.runs.length > 0 && x(m.since) > label.length * CHAR_W_NORMAL + 12) {
      out.push(
        <text key="sincel" className="g-axis" x={x(m.since) / 2} y={TOP_H + rowH + 4} textAnchor="middle">
          {label}
        </text>,
      );
    }
  }
  for (let g = Math.ceil(m.from / gridS) * gridS; g <= m.to; g += gridS) {
    out.push(<line key={`g${g}`} className="g-grid" x1={x(g)} x2={x(g)} y1={TOP_H - 4} y2={base} />);
    const label = formatHm(g, lang);
    const half = (label.length * CHAR_W) / 2;
    // A label the edge of the view would cut is left out; its grid line stays.
    if (x(g) - half < left || x(g) + half > right) continue;
    out.push(
      <text key={`a${g}`} className="g-axis" x={x(g)} y={h - 4} textAnchor="middle">
        {label}
      </text>,
    );
  }
  out.push(<line key="row" className="g-grid" x1={0} x2={w} y1={TOP_H + rowH} y2={TOP_H + rowH} />);
  out.push(<line key="base" className="g-grid" x1={0} x2={w} y1={base} y2={base} />);

  const at = (s: number | null) => (s === null ? EMPTY : formatHm(s, lang, true));
  const hover = (r: Run) =>
    t('chart.run', { train: r.train, track: r.track, sched: `${at(r.schedArr)}–${at(r.schedDep)}`, actual: `${at(r.actArr)}–${at(r.actDep)}` });

  const ids: ReactNode[] = [];
  for (const r of m.runs) {
    const top = y(r.track) + (rowH - block) / 2;
    const sx = x(r.schedArr);
    const end = r.actDep ?? m.now;
    const marks: ReactNode[] = [];
    // The dashed timetable block shows only where it differs from the actual one (it would outline it otherwise).
    const inTime = r.actArr === r.schedArr;
    const planX = inTime && r.actDep === null && m.now < r.schedDep ? x(m.now) : sx;
    if (!inTime || r.actDep !== r.schedDep) marks.push(<rect key="s" className="g-sched" x={planX} y={top} width={Math.max(2, x(r.schedDep) - planX)} height={block} rx={2} />);
    const leaves = departure(r, m.now);
    if (leaves > r.schedDep) marks.push(<rect key="d" className="g-late" x={x(r.schedDep)} y={top + block + 3} width={x(leaves) - x(r.schedDep)} height={4} />);
    if (r.actArr !== null) {
      const ax = x(r.actArr);
      marks.push(<rect key="a" className="g-run" data-track={r.track} x={ax} y={top} width={Math.max(2, x(end) - ax)} height={block} rx={2} />);
      if (r.actArr > r.schedArr) marks.push(<rect key="l" className="g-late" x={sx} y={top + block + 3} width={ax - sx} height={4} />);
      const lx = Math.max(ax, 0);
      if (Math.min(x(end), w) - lx > LABEL_MIN_W) {
        ids.push(
          <text key={r.key} className="g-id" x={lx + 5} y={top + block / 2 + 4}>
            {r.train}
          </text>,
        );
      } else if (r.actDep === null && Math.min(x(r.schedDep), w) - x(m.now) > LABEL_MIN_W) {
        ids.push(
          <text key={r.key} className="g-id-sched" x={x(m.now) + 5} y={top + block / 2 + 4}>
            {r.train}
          </text>,
        );
      }
    } else if (Math.min(x(r.schedDep), w) - Math.max(sx, 0) > LABEL_MIN_W) {
      ids.push(
        <text key={r.key} className="g-id-sched" x={Math.max(sx, 0) + 5} y={top + block / 2 + 4}>
          {r.train}
        </text>,
      );
    }
    out.push(
      <g key={r.key}>
        <title>{hover(r)}</title>
        {marks}
      </g>,
    );
  }

  const nx = x(m.now);
  const nowLabel = formatHm(m.now, lang);
  const incidents = m.incidents.map((i) => ({ i, label: incidentLabel(i) }));
  const places = placeLabels({
    left,
    right,
    now: { x: nx, w: nowLabel.length * CHAR_W_NORMAL },
    incidents: incidents.map(({ i, label }) => ({ x: x(i.at), w: label.length * CHAR_W_NORMAL })),
    headways: m.headways.map((hw) => ({ x: x(hw.at), w: formatDuration(hw.s).length * CHAR_W })),
  });
  m.headways.forEach((hw, n) => {
    if (!places.headways[n]) return;
    out.push(
      <text key={`h${hw.at}`} className="g-head" x={x(hw.at)} y={TOP_H - 7} textAnchor="middle">
        {formatDuration(hw.s)}
      </text>,
    );
  });
  incidents.forEach(({ i, label }, n) => {
    const ix = x(i.at);
    const from = places.incidents[n] ?? null;
    out.push(<line key={`n${i.id}`} className="g-inc" x1={ix} x2={ix} y1={TOP_H - 4} y2={base} />);
    if (from === null) return;
    out.push(
      <text key={`nl${i.id}`} className="g-inc-lbl" x={from < ix ? ix - 4 : from} y={TOP_H - 7} textAnchor={from < ix ? 'end' : 'start'}>
        {label}
      </text>,
    );
  });
  // Over the incident lines, so an onset never crosses out a train id.
  out.push(<g key="ids">{ids}</g>);
  out.push(<line key="now" className="g-now" x1={nx} x2={nx} y1={TOP_H - 8} y2={base} />);
  out.push(
    <text key="nowl" className="g-now-lbl" x={nx + 4} y={TOP_H - 7}>
      {nowLabel}
    </text>,
  );
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" focusable="false">
      {out}
    </svg>
  );
}

/** The same rows as text (DESIGN "Track-occupancy graph": a visually hidden table). */
function RowsTable({ m }: { m: ChartModel }) {
  const { t, lang } = useI18n();
  const at = (s: number | null) => (s === null ? EMPTY : formatHm(s, lang, true));
  return (
    <table>
      <caption>{t('chart.table.caption')}</caption>
      <thead>
        <tr>
          <th scope="col">{t('train.col.id')}</th>
          <th scope="col">{t('train.col.track')}</th>
          <th scope="col">{t('chart.col.sched_arr')}</th>
          <th scope="col">{t('chart.col.act_arr')}</th>
          <th scope="col">{t('chart.col.sched_dep')}</th>
          <th scope="col">{t('chart.col.act_dep')}</th>
        </tr>
      </thead>
      <tbody>
        {m.runs.map((r) => (
          <tr key={r.key}>
            <th scope="row">{r.train}</th>
            <td>{r.track}</td>
            <td>{at(r.schedArr)}</td>
            <td>{at(r.actArr)}</td>
            <td>{at(r.schedDep)}</td>
            <td>{at(r.actDep)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * Track-occupancy chart (DESIGN direction B signature): Jalur 1 / Jalur 2 against sim time, actual blocks over dashed
 * timetable blocks, lateness bars, headways, incident onsets and a now line. Same data rules as the viewer's strip.
 */
export function OccupancyChart({ span }: { span: Span }) {
  const { t, lang } = useI18n();
  const name = useFacilityName();
  const snapshot = useStationThrottled((s) => s.station?.snapshot ?? null, REDRAW_MS);
  const buffer = occupancyBufferFor(useStationStore());
  const offline = useStation((s) => s.connection === 'disconnected');
  const [range, setRange] = useState(storedRange);
  const id = useId();
  const scroller = useRef<HTMLDivElement>(null);
  const { w: visible, h } = useSize(scroller);
  const [left, setLeft] = useState(0);
  const w = Math.max(visible, minWidth(range));
  const m = snapshot ? chartModel(buffer, snapshot, range) : null;

  // Now sits at a fixed place in the window, so one scroll per width and range keeps it in view.
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = w;
  }, [w, range]);

  /** Why the rows are empty; null once there is a train to draw. */
  const reason = !snapshot
    ? t(offline ? 'conn.none' : 'panel.waiting')
    : m && m.runs.length > 0
      ? null
      : t(isClosed(snapshot) ? 'closed.title' : 'chart.empty');
  const choose = (r: RangeMin) => {
    setRange(r);
    try {
      localStorage.setItem(KEY, String(r));
    } catch {
      // storage unavailable
    }
  };
  const incidentLabel = (i: ChartIncident) =>
    i.facility ? name(i.facility) : i.train ? t('chart.incident.train', { train: i.train }) : t('nav.incidents');

  return (
    <section className="panel occupancy" data-area="occupancy" data-span={span} aria-labelledby={`${id}-title`}>
      <div className="chart-head">
        <h2 id={`${id}-title`}>{t('chart.title')}</h2>
        <ul className="chart-legend" aria-label={t('chart.legend')}>
          <li>
            <i className="lg-run" aria-hidden="true" />
            {t('chart.legend.actual')}
          </li>
          <li>
            <i className="lg-sched" aria-hidden="true" />
            {t('chart.legend.sched')}
          </li>
          <li>
            <i className="lg-late" aria-hidden="true" />
            {t('chart.legend.late')}
          </li>
          <li>
            <i className="lg-inc" aria-hidden="true" />
            {t('chart.legend.incident')}
          </li>
        </ul>
        <PillRadioGroup
          labelKey="chart.range"
          options={RANGES.map((r) => ({ value: r, label: r === 120 ? t('chart.range.hours', { n: 2 }) : t('chart.range.minutes', { n: r }) }))}
          value={range}
          onChange={choose}
        />
      </div>
      <div className="chart-body">
        <div className="chart-rows">
          {TRACKS.map((track) => {
            const p = snapshot?.platforms.find((x) => x.track === track);
            return (
              <div key={track} className="chart-row">
                <TrackName track={track} />
                {p ? <StatusBadge tone={CROWD_TONE[p.crowd_level]} icon={CROWD_ICON[p.crowd_level]} label={t(`crowd.${p.crowd_level}`)} /> : null}
              </div>
            );
          })}
        </div>
        <div className="chart-scroll" ref={scroller} onScroll={(e) => setLeft(e.currentTarget.scrollLeft)} {...(w > visible && visible > 0 ? { tabIndex: 0, role: 'group', 'aria-label': t('chart.scroll') } : {})}>
          <div
            className="chart-plot"
            style={{ width: w }}
            role="img"
            aria-label={reason ?? (m ? t('chart.label', { from: formatHm(m.from, lang), to: formatHm(m.to, lang), n: m.runs.length }) : undefined)}
          >
            {m && visible > 0 && h > 0 ? <Graph m={m} w={w} h={h} left={left} right={left + visible} range={range} incidentLabel={incidentLabel} /> : null}
          </div>
        </div>
        {reason ? <p className="chart-empty">{reason}</p> : null}
        {m ? (
          <div className="sr-only">
            <RowsTable m={m} />
          </div>
        ) : null}
      </div>
      <p className="chart-note">{t('chart.note', { n: DWELL_S / 60 })}</p>
    </section>
  );
}

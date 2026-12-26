import { useEffect, useId, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { useTextScale } from '../a11y/a11y';
import { CROWD_ICON, CROWD_TONE } from '../components/CrowdMeter';
import { PillRadioGroup } from '../components/PillRadioGroup';
import type { Span } from '../components/Panel';
import { StatusBadge } from '../components/StatusBadge';
import { TrackName } from '../components/TrackName';
import type { Track } from '../contracts/types';
import { useI18n, type MessageKey } from '../i18n/I18nProvider';
import { EMPTY, formatDuration, formatHm } from '../panels/format';
import { useFacilityName } from '../reference/facilityName';
import { isClosed } from '../state/simTime';
import { useStation, useStationStore, useStationThrottled } from '../state/StoreProvider';
import { smoothPath, type Point } from './curve';
import {
  DWELL_S, PLATFORM_CAPACITY, RANGES, chartModel, departure, occupancyBufferFor, placeLabels, scaleTop,
  type ChartIncident, type ChartModel, type LabelBox, type PeopleSample, type RangeMin, type Run,
} from './occupancy';

const KEY = 'occupancyRange';
const TRACKS: Track[] = [1, 2];
/** Redrawn per sim tick at most four times a second, never per frame. */
const REDRAW_MS = 250;
/** Bands from top to bottom, in pixels at normal text size; the labels beside the plot stand in a grid of the same rows. */
const BAND = { now: 18, track: 42, gap: 14, people: 72, departures: 30, incidents: 24, axis: 20 } as const;
const PEOPLE_Y = BAND.now + 2 * BAND.track + BAND.gap;
const DEPARTURES_Y = PEOPLE_Y + BAND.people;
const INCIDENTS_Y = DEPARTURES_Y + BAND.departures;
const BASE = INCIDENTS_Y + BAND.incidents;
const HEIGHT = BASE + BAND.axis;
const ROWS = [BAND.now, BAND.track, BAND.track, BAND.gap, BAND.people, BAND.departures, BAND.incidents, BAND.axis].map((h) => `${h / 16}rem`).join(' ');
const BLOCK = 28;
/** Minutes between two times on the axis: the first that leaves room for them. */
const GRID_MIN = [5, 10, 15, 30];
/** Text needs this much of a block to sit inside it. */
const LABEL_MIN_W = 44;
/** Pixels per minute: below this the plot scrolls instead of squeezing a seven-minute block under its train id. */
const MIN_SCALE = 8;
/** Widths of the 12 px labels per character, figures and text. shortcut: estimated, measure the text if a label font changes. */
const CHAR_W = 6.9;
const CHAR_W_TEXT = 6.6;

function storedRange(): RangeMin {
  try {
    const v = Number(localStorage.getItem(KEY));
    return RANGES.find((r) => r === v) ?? 45;
  } catch {
    return 45;
  }
}

/** Width of an element, followed on resize; the SVG is drawn in real pixels so text never scales. */
function useWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setWidth(el.clientWidth);
    read();
    if (typeof ResizeObserver !== 'function') return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return width;
}

/** The people of both tracks, one stacked on the other: a flat fill under a line, so a peak reads at its real height. */
function PeopleArea({ people, x, top }: { people: PeopleSample[]; x(t: number): number; top: number }) {
  const base = PEOPLE_Y + BAND.people;
  const y = (n: number) => base - (Math.min(n, top) / top) * (BAND.people - 6);
  const lower = people.map((p): Point => [x(p.t), y(p.n[0])]);
  const upper = people.map((p): Point => [x(p.t), y(p.n[0] + p.n[1])]);
  const [from, to] = [lower[0]![0], lower.at(-1)![0]];
  const lowerLine = smoothPath(lower);
  const upperLine = smoothPath(upper);
  return (
    <>
      <path className="g-area" data-track={2} d={`${upperLine}L${smoothPath(lower.toReversed()).slice(1)}Z`} />
      <path className="g-area" data-track={1} d={`${lowerLine}L${to} ${base}L${from} ${base}Z`} />
      <path className="g-line" data-track={2} d={upperLine} />
      <path className="g-line" data-track={1} d={lowerLine} />
    </>
  );
}

/** `left`, `right`: the part of the plot in view; labels it would cut are left out. `scale`: the whole drawing grows with the text around it. */
function Graph({ m, w, left, right, top, scale, incidentLabel }: { m: ChartModel; w: number; left: number; right: number; top: number; scale: number; incidentLabel(i: ChartIncident): string }) {
  const { t, lang } = useI18n();
  const x = (s: number) => ((s - m.from) / (m.to - m.from)) * w;
  const y = (track: Track) => BAND.now + (track - 1) * BAND.track + (BAND.track - BLOCK) / 2;
  const gridS = GRID_MIN.find((n) => x(m.from + n * 60) >= 56)! * 60;
  const out: ReactNode[] = [];

  for (let g = Math.ceil(m.from / gridS) * gridS; g <= m.to; g += gridS) {
    out.push(<line key={`g${g}`} className="g-grid" x1={x(g)} x2={x(g)} y1={BAND.now} y2={BASE} />);
    const label = formatHm(g, lang);
    const half = (label.length * CHAR_W) / 2;
    // A label the edge of the view would cut is left out; its grid line stays.
    if (x(g) - half < left || x(g) + half > right) continue;
    out.push(
      <text key={`a${g}`} className="g-axis" x={x(g)} y={HEIGHT - 5} textAnchor="middle">
        {label}
      </text>,
    );
  }
  for (const at of [BAND.now, BAND.now + BAND.track, BAND.now + 2 * BAND.track, DEPARTURES_Y, INCIDENTS_Y, BASE]) {
    out.push(<line key={`r${at}`} className="g-row" x1={0} x2={w} y1={at} y2={at} />);
  }

  /** A stretch of a row with nothing to draw, and why. */
  const empty = (why: MessageKey, from: number, to: number, y0: number, height: number) => {
    if (to <= from) return;
    const label = t(why);
    const x0 = Math.max(x(from), left);
    out.push(<rect key={`${why}${y0}`} className="g-empty" x={x(from)} y={y0 + 1} width={x(to) - x(from)} height={height - 1} />);
    // Without runs the reason text stands here instead.
    if (m.runs.length === 0 || x(to) - x0 < label.length * CHAR_W_TEXT + 12) return;
    out.push(
      <text key={`${why}${y0}l`} className="g-note" x={(x0 + x(to)) / 2} y={y0 + height / 2 + 4} textAnchor="middle">
        {label}
      </text>,
    );
  };
  const [shut, opens] = m.closed ?? [m.to, m.to];
  const noData = (since: number, y0: number, height: number) => {
    empty('closed.title', shut, opens, y0, height);
    if (shut > m.from) empty('chart.unrecorded', m.from, Math.min(since, shut), y0, height);
    else empty('chart.unrecorded', opens, since, y0, height);
  };
  noData(m.since, BAND.now, 2 * BAND.track);
  noData(m.people[0]!.t, PEOPLE_Y, BAND.people);
  out.push(<PeopleArea key="people" people={m.people} x={x} top={top} />);

  const at = (s: number | null) => (s === null ? EMPTY : formatHm(s, lang, true));
  const hover = (r: Run) =>
    t('chart.run', { train: r.train, track: r.track, sched: `${at(r.schedArr)}–${at(r.schedDep)}`, actual: `${at(r.actArr)}–${at(r.actDep)}` });

  const ids: ReactNode[] = [];
  const id = (r: Run, from: number, className: string) =>
    ids.push(
      <text key={r.key} className={className} x={from + 6} y={y(r.track) + BLOCK / 2 + 4}>
        {r.train}
      </text>,
    );
  for (const r of m.runs) {
    const y0 = y(r.track);
    const sx = x(r.schedArr);
    const end = r.actDep ?? m.now;
    const marks: ReactNode[] = [];
    // The dashed timetable block shows only where it differs from the actual one (it would outline it otherwise).
    const inTime = r.actArr === r.schedArr;
    const planX = inTime && r.actDep === null && m.now < r.schedDep ? x(m.now) : sx;
    if (!inTime || r.actDep !== r.schedDep) marks.push(<rect key="s" className="g-sched" x={planX} y={y0} width={Math.max(2, x(r.schedDep) - planX)} height={BLOCK} rx={2} />);
    const leaves = departure(r, m.now);
    if (leaves > r.schedDep) marks.push(<rect key="d" className="g-late" x={x(r.schedDep)} y={y0 + BLOCK + 1} width={x(leaves) - x(r.schedDep)} height={3} />);
    if (r.actArr !== null) {
      const ax = x(r.actArr);
      marks.push(<rect key="a" className="g-run" data-track={r.track} x={ax} y={y0} width={Math.max(2, x(end) - ax)} height={BLOCK} rx={2} />);
      if (r.actArr > r.schedArr) marks.push(<rect key="l" className="g-late" x={sx} y={y0 + BLOCK + 1} width={ax - sx} height={3} />);
      const lx = Math.max(ax, 0);
      if (Math.min(x(end), w) - lx > LABEL_MIN_W) id(r, lx, 'g-id');
      else if (r.actDep === null && Math.min(x(r.schedDep), w) - x(m.now) > LABEL_MIN_W) id(r, x(m.now), 'g-id-sched');
    } else if (Math.min(x(r.schedDep), w) - Math.max(sx, 0) > LABEL_MIN_W) id(r, Math.max(sx, 0), 'g-id-sched');
    out.push(
      <g key={r.key}>
        <title>{hover(r)}</title>
        {marks}
      </g>,
    );
  }
  out.push(<g key="ids">{ids}</g>);

  // Departures as dots, and between two of them the time that passed: a gap is read where it is.
  const dotY = DEPARTURES_Y + BAND.departures / 2;
  const nx = x(m.now);
  const left1 = m.runs.filter((r) => r.actDep !== null && r.actDep >= m.from);
  const next = m.runs.filter((r) => r.actDep === null && departure(r, m.now) <= m.to);
  const headways = placeLabels({
    left,
    right,
    taken: [{ x: nx, w: 2 }, ...[...left1, ...next].map((r) => ({ x: x(departure(r, m.now)), w: 12 }))],
    labels: m.headways.map((hw) => ({ x: x(hw.at), w: formatDuration(hw.s).length * CHAR_W })),
  });
  m.headways.forEach((hw, n) => {
    if (!headways[n]) return;
    out.push(
      <text key={`h${hw.at}`} className="g-head" x={x(hw.at)} y={dotY + 4} textAnchor="middle">
        {formatDuration(hw.s)}
      </text>,
    );
  });
  for (const r of left1) out.push(<circle key={`d${r.key}`} className="g-dot" data-track={r.track} cx={x(r.actDep!)} cy={dotY} r={4.5} />);
  for (const r of next) out.push(<circle key={`p${r.key}`} className="g-dot-sched" cx={x(departure(r, m.now))} cy={dotY} r={4} />);

  const incY = INCIDENTS_Y + BAND.incidents / 2;
  const box = (from: number, to: number): LabelBox => ({ x: (from + to) / 2, w: to - from });
  const lines = m.incidents.map((i): [number, number] => [Math.max(x(i.at), 0), x(i.to ?? m.now)]);
  const names: LabelBox[] = [];
  m.incidents.forEach((i, n) => {
    const [a, b] = lines[n]!;
    const label = incidentLabel(i);
    const width = label.length * CHAR_W_TEXT;
    const others = lines.toSpliced(n, 1).map(([from, to]) => box(from - 6, to + 4));
    // Behind the end of the line, or else before its start; left out when the edge, now or another incident is in the way of both.
    const from = [b + 8, a - 10 - width].find((at) => placeLabels({ left, right, taken: [{ x: nx, w: 2 }, ...others, ...names], labels: [box(at, at + width)] })[0]);
    out.push(
      <g key={`i${i.id}`} className="g-inc" data-active={i.to === null}>
        <line x1={a} x2={b} y1={incY} y2={incY} />
        <path d={`M${a} ${incY - 5.5}l5.5 5.5l-5.5 5.5l-5.5 -5.5Z`} />
        {i.to === null ? null : <circle cx={b} cy={incY} r={3.5} />}
      </g>,
    );
    if (from === undefined) return;
    names.push(box(from, from + width));
    out.push(
      <text key={`il${i.id}`} className="g-inc-lbl" x={from} y={incY + 4}>
        {label}
      </text>,
    );
  });

  out.push(<line key="now" className="g-now" x1={nx} x2={nx} y1={2} y2={BASE} />);
  out.push(
    <text key="nowl" className="g-now-lbl" x={nx + 5} y={12}>
      {formatHm(m.now, lang)}
    </text>,
  );
  return (
    <svg width={w * scale} height={HEIGHT * scale} viewBox={`0 0 ${w} ${HEIGHT}`} aria-hidden="true" focusable="false">
      {out}
    </svg>
  );
}

const countAt = (m: ChartModel, t: number): PeopleSample | undefined => m.people.findLast((p) => p.t <= t);
const trainAt = (m: ChartModel, track: Track, t: number): Run | undefined =>
  m.runs.find((r) => r.track === track && r.actArr !== null && r.actArr <= t && departure(r, m.now) >= t);

/** What stood at the platform under the pointer. The same figures are in the tables for assistive tech. */
function Readout({ m, w, at }: { m: ChartModel; w: number; at: number }) {
  const { t, lang } = useI18n();
  const x = ((at - m.from) / (m.to - m.from)) * w;
  const people = countAt(m, at);
  return (
    <div className="chart-readout" aria-hidden="true" style={{ left: x }} data-side={x > w / 2 ? 'left' : 'right'}>
      <div>
        <b className="num">{formatHm(at, lang)}</b>
        {TRACKS.map((track) => (
          <p key={track}>
            <TrackName track={track} />
            <span className="num">{trainAt(m, track, at)?.train ?? EMPTY}</span>
            <span className="num">{people ? t('chart.people.n', { n: people.n[track - 1]! }) : EMPTY}</span>
          </p>
        ))}
      </div>
    </div>
  );
}

/** The same rows as text (DESIGN "Track-occupancy graph": a visually hidden table), and the people every five minutes. */
function RowsTable({ m }: { m: ChartModel }) {
  const { t, lang } = useI18n();
  const at = (s: number | null) => (s === null ? EMPTY : formatHm(s, lang, true));
  const step = 5 * 60;
  const times = [];
  for (let g = Math.ceil(m.people[0]!.t / step) * step; g < m.now; g += step) times.push(g);
  return (
    <>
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
    <table>
      <caption>{t('chart.people')}</caption>
      <thead>
        <tr>
          <th scope="col">{t('chart.col.time')}</th>
          {TRACKS.map((track) => (
            <th key={track} scope="col">{t('track.label', { track })}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {[...times, m.now].map((g) => (
          <tr key={g}>
            <th scope="row">{formatHm(g, lang)}</th>
            {countAt(m, g)!.n.map((n, track) => <td key={track}>{n}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
    </>
  );
}

/**
 * Track-occupancy chart (DESIGN direction B signature): one time axis for the trains at Jalur 1 and Jalur 2, the people
 * on the platform, the departures and the incidents. Same data rules as the viewer's strip.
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
  const visible = useWidth(scroller);
  const [left, setLeft] = useState(0);
  /** Where the pointer is, as a share of the plot: the chart moves on under it. */
  const [pointer, setPointer] = useState<number | null>(null);
  const scale = useTextScale();
  const w = Math.max(visible, range * MIN_SCALE * scale);
  // Never half a chart: what came before is on its way.
  const waiting = useStation((s) => s.past === 'awaited') && !buffer.past;
  const m = snapshot && !waiting ? chartModel(buffer, snapshot, range) : null;
  const top = m ? scaleTop(Math.max(...m.people.map((p) => p.n[0] + p.n[1]))) : 0;
  const at = m && pointer !== null ? m.from + pointer * (m.to - m.from) : null;

  // Now sits at a fixed place in the window, so one scroll per width and range keeps it in view.
  useEffect(() => {
    if (scroller.current) scroller.current.scrollLeft = w;
  }, [w, range]);

  /** Why the rows are empty; null once there is a train to draw. */
  const reason = !snapshot || !m
    ? t(offline && !snapshot ? 'conn.none' : 'panel.waiting')
    : m.runs.length > 0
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
  const follow = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setPointer(Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)));
  };

  return (
    <section className="panel occupancy" data-area="occupancy" data-span={span} aria-labelledby={`${id}-title`}>
      <div className="chart-head">
        <h2 id={`${id}-title`}>{t('chart.title')}</h2>
        <ul className="chart-legend" data-silent aria-label={t('chart.legend')}>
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
        </ul>
        <PillRadioGroup
          labelKey="chart.range"
          options={RANGES.map((r) => ({ value: r, label: r === 120 ? t('chart.range.hours', { n: 2 }) : t('chart.range.minutes', { n: r }) }))}
          value={range}
          onChange={choose}
        />
      </div>
      <div className="chart-body">
        <div className="chart-rows" data-silent style={{ gridTemplateRows: ROWS }}>
          {TRACKS.map((track) => {
            const p = snapshot?.platforms.find((x) => x.track === track);
            return (
              <div key={track} className="chart-row" style={{ gridRow: track + 1 }}>
                <TrackName track={track} />
                {p ? <StatusBadge tone={CROWD_TONE[p.crowd_level]} icon={CROWD_ICON[p.crowd_level]} label={t(`crowd.${p.crowd_level}`)} /> : null}
              </div>
            );
          })}
          <div className="chart-row chart-people" style={{ gridRow: 5 }}>
            <span>{t('chart.people')}</span>
            {m ? (
              <span className="chart-scale num" aria-hidden="true">
                <span>{top}</span>
                <span>{top / 2}</span>
                <span>0</span>
              </span>
            ) : null}
          </div>
          <div className="chart-row" style={{ gridRow: 6 }}>{t('chart.departures')}</div>
          <div className="chart-row" style={{ gridRow: 7 }}>{t('nav.incidents')}</div>
        </div>
        <div className="chart-scroll" ref={scroller} onScroll={(e) => setLeft(e.currentTarget.scrollLeft)} {...(w > visible && visible > 0 ? { tabIndex: 0, role: 'group', 'aria-label': t('chart.scroll') } : {})}>
          <div className="chart-plot" style={{ width: w, height: HEIGHT * scale }} onPointerMove={follow} onPointerDown={follow} onPointerLeave={() => setPointer(null)}>
            <div role="img" aria-label={reason ?? (m ? t('chart.label', { from: formatHm(m.from, lang), to: formatHm(m.to, lang), n: m.runs.length }) : undefined)}>
              {m && visible > 0 ? <Graph m={m} w={w / scale} left={left / scale} right={(left + visible) / scale} top={top} scale={scale} incidentLabel={incidentLabel} /> : null}
            </div>
            {m && at !== null && at <= m.now && at >= m.since ? <Readout m={m} w={w} at={at} /> : null}
          </div>
        </div>
        {reason ? <p className="chart-empty">{reason}</p> : null}
        {m ? (
          <div className="sr-only">
            <RowsTable m={m} />
          </div>
        ) : null}
      </div>
      <p className="chart-note" data-silent>{t('chart.note', { n: DWELL_S / 60, cap: PLATFORM_CAPACITY })}</p>
    </section>
  );
}

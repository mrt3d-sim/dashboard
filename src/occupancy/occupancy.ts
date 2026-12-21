import type { FacilityId, IncidentType, Snapshot, Track, TrainState } from '../contracts/types';
import { toSeconds } from '../reference/headway';
import { near, rebuilt } from '../state/simTime';
import type { StationStore } from '../state/store';

/** Dwell between arrival and departure: `assumption`, simulator `internal/config/assumptions.json` `dwell_s`. */
export const DWELL_S = 420;
/** Chart widths in minutes; the last ten lie ahead of now. */
export const RANGES = [30, 45, 120] as const;
export type RangeMin = (typeof RANGES)[number];
export const WINDOW_AHEAD_S = 10 * 60;
const HISTORY_S = Math.max(...RANGES) * 60 - WINDOW_AHEAD_S;

/** SIM-07: a train has arrived once its doors open; it stays at the platform until it departs. */
const AT_PLATFORM: ReadonlySet<TrainState> = new Set(['doors_open', 'boarding', 'doors_closed']);

/** One stop of one train: scheduled block over actual block (DESIGN "Track-occupancy graph"). */
export interface Run {
  key: string;
  train: string;
  track: Track;
  schedArr: number;
  schedDep: number;
  /** Null until the train is at the platform. */
  actArr: number | null;
  actDep: number | null;
  /** Seconds it is known to run late while it has not left. */
  delay: number;
  /** Seen before it reached the platform, so `actArr` is observed rather than estimated. */
  watched: boolean;
}

export interface ChartIncident {
  id: string;
  at: number;
  type: IncidentType;
  facility?: FacilityId;
  train?: string;
}

export interface OccupancyBuffer {
  runs: Map<string, Run>;
  incidents: Map<string, ChartIncident>;
  /** Start of what the stream has told us: the first run known, or the first message. */
  since: number | null;
  /** The last sim time on a time line that counts on past midnight. */
  last: number | null;
  prev: Snapshot | null;
}

export function createOccupancyBuffer(): OccupancyBuffer {
  return { runs: new Map(), incidents: new Map(), since: null, last: null, prev: null };
}

function run(buf: OccupancyBuffer, train: string, track: Track, scheduled: string, now: number): Run {
  const key = `${train}|${scheduled}`;
  let r = buf.runs.get(key);
  if (!r) {
    const schedDep = near(scheduled, now);
    r = { key, train, track, schedArr: schedDep - DWELL_S, schedDep, actArr: null, actDep: null, delay: 0, watched: false };
    buf.runs.set(key, r);
  }
  return r;
}

/** When it left, or when it is expected to: the timetable plus its known delay, never in the past. */
export function departure(r: Run, now: number): number {
  return r.actDep ?? Math.max(r.schedDep + r.delay, now);
}

/** The snapshot's time on the buffer's time line. */
function nowOn(buf: OccupancyBuffer, s: Snapshot): number {
  return buf.last === null ? toSeconds(s.sim_time) : near(s.sim_time, buf.last);
}

/** Adds one store state; a rebuilt clock (a jump, the recording looping, the return to real time) starts a new buffer. */
export function recordRuns(buf: OccupancyBuffer, s: Snapshot): void {
  if (buf.prev && rebuilt(buf.prev, s)) Object.assign(buf, createOccupancyBuffer());
  buf.prev = s;
  const now = nowOn(buf, s);
  buf.last = now;
  for (const d of s.recent_departures) {
    const r = run(buf, d.train_id, d.track, d.scheduled, now);
    r.actDep = near(d.actual, now);
    // Departed before the dashboard saw it arrive (a mid-run join): arrival estimated one dwell earlier.
    r.actArr ??= r.actDep - DWELL_S;
  }
  buf.since = Math.min(buf.since ?? now, ...[...buf.runs.values()].map((r) => r.actArr ?? now));
  for (const t of s.trains) {
    if (t.state === 'departed') continue;
    const r = run(buf, t.id, t.track, t.scheduled_departure, now);
    r.delay = t.delay_s;
    if (!AT_PLATFORM.has(t.state)) {
      if (t.state !== 'departing') r.watched = true;
    } else if (r.actArr === null) {
      r.actArr = r.watched ? now : Math.min(now, r.schedDep + t.delay_s - DWELL_S);
    }
  }
  for (const i of s.incidents) {
    if (buf.incidents.has(i.id)) continue;
    buf.incidents.set(i.id, {
      id: i.id,
      at: near(i.started_at, now),
      type: i.type,
      ...(i.facility_id ? { facility: i.facility_id } : {}),
      ...(i.train_id ? { train: i.train_id } : {}),
    });
  }
  const keepFrom = now - HISTORY_S - DWELL_S;
  for (const [k, r] of buf.runs) if (departure(r, now) < keepFrom) buf.runs.delete(k);
  for (const [k, i] of buf.incidents) if (i.at < keepFrom) buf.incidents.delete(k);
}

export interface ChartModel {
  from: number;
  to: number;
  now: number;
  since: number;
  runs: Run[];
  /** Between consecutive departures (both tracks): the midpoint and the gap in seconds. */
  headways: { at: number; s: number }[];
  incidents: ChartIncident[];
}

export function chartModel(buf: OccupancyBuffer, s: Snapshot, range: RangeMin): ChartModel {
  const now = nowOn(buf, s);
  const to = now + WINDOW_AHEAD_S;
  const from = to - range * 60;
  const runs = [...buf.runs.values()]
    .filter((r) => r.schedArr <= to && departure(r, now) >= from)
    .sort((a, b) => a.schedDep - b.schedDep);
  const deps = runs.map((r) => departure(r, now)).filter((t) => t >= from && t <= to).sort((a, b) => a - b);
  const headways = deps.slice(1).map((t, i) => ({ at: (t + deps[i]!) / 2, s: t - deps[i]! }));
  const incidents = [...buf.incidents.values()].filter((i) => i.at >= from && i.at <= to);
  return { from, to, now, since: buf.since ?? now, runs, headways, incidents };
}

export interface LabelBox {
  x: number;
  w: number;
}

/**
 * Who gets the top band of the chart, in plot pixels: the now label, then incident labels (left of their line, or
 * right of it at the edge; null = no room, the line stays), then the headway figures that still fit between them.
 * `left`–`right`: the part of the plot in view, so a scrolled plot never cuts a label at its edge.
 */
export function placeLabels(o: { left: number; right: number; now: LabelBox; incidents: LabelBox[]; headways: LabelBox[] }): {
  incidents: (number | null)[];
  headways: boolean[];
} {
  const taken: [number, number][] = [[o.now.x + 4, o.now.x + 4 + o.now.w]];
  const take = (from: number, w: number): boolean => {
    if (from < o.left || from + w > o.right || taken.some(([a, b]) => from < b + 4 && a < from + w + 4)) return false;
    taken.push([from, from + w]);
    return true;
  };
  return {
    incidents: o.incidents.map((i) => [i.x - 4 - i.w, i.x + 4].find((from) => take(from, i.w)) ?? null),
    headways: o.headways.map((hw) => take(hw.x - hw.w / 2, hw.w)),
  };
}

const buffers = new WeakMap<StationStore, OccupancyBuffer>();

/** One buffer per store, recording every store change for the app's lifetime (also while another view is open). */
export function occupancyBufferFor(store: StationStore): OccupancyBuffer {
  const known = buffers.get(store);
  if (known) return known;
  const buf = createOccupancyBuffer();
  buffers.set(store, buf);
  const record = () => {
    const s = store.getState().station?.snapshot;
    if (s) recordRuns(buf, s);
  };
  record();
  store.subscribe(record);
  return buf;
}

import type { FacilityId, Incident, IncidentType, Snapshot, Track, TrainState } from '../contracts/types';
import { toSeconds } from '../reference/headway';
import { ago, DAY_S, near, OPENS_S, rebuilt } from '../state/simTime';
import type { Past, StationStore, StoreState } from '../state/store';

/** Dwell between arrival and departure: `assumption`, simulator `internal/config/assumptions.json` `dwell_s`. */
export const DWELL_S = 420;
/** People one platform side holds at 100 %: `assumption`, simulator `assumptions.json` `platform_capacity`. */
export const PLATFORM_CAPACITY = 100;
/** One count per 15 s of sim time, at any speed, as the simulator counts: a train empties a platform in about 90 s. */
const SAMPLE_S = 15;
/** Chart widths in minutes; the last ten lie ahead of now. */
export const RANGES = [30, 45, 120] as const;
export type RangeMin = (typeof RANGES)[number];
export const WINDOW_AHEAD_S = 10 * 60;
/** 110 minutes, as long as the past that the api knows. */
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
  /** When the stream no longer listed it; null while it is active. */
  to: number | null;
  type: IncidentType;
  facility?: FacilityId;
  train?: string;
}

/** People on each platform side, those who just got off included. */
export interface PeopleSample {
  t: number;
  n: [number, number];
}

export interface OccupancyBuffer {
  runs: Map<string, Run>;
  people: PeopleSample[];
  incidents: Map<string, ChartIncident>;
  /** Start of what the stream has told us: the first run known, or the first message. */
  since: number | null;
  /** The last sim time on a time line that counts on past midnight. */
  last: number | null;
  prev: Snapshot | null;
  /** What it was filled from. */
  past: Past | null;
}

export function createOccupancyBuffer(): OccupancyBuffer {
  return { runs: new Map(), people: [], incidents: new Map(), since: null, last: null, prev: null, past: null };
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

export function peopleOn(s: Snapshot): [number, number] {
  const on = (track: Track) => Math.round((s.platforms.find((p) => p.track === track)?.occupancy ?? 0) * PLATFORM_CAPACITY);
  return [on(1), on(2)];
}

/** The snapshot's time on the buffer's time line. */
function nowOn(buf: OccupancyBuffer, s: Snapshot): number {
  return buf.last === null ? toSeconds(s.sim_time) : near(s.sim_time, buf.last);
}

/** At :00, :15, :30 and :45, so that these counts go on from the simulator's. */
export const countIsDue = (last: number | undefined, now: number): boolean =>
  last === undefined || Math.floor(now / SAMPLE_S) > Math.floor(last / SAMPLE_S);

/** What the simulator counted until `until`. */
export function countsUntil({ history }: Past, until: number): PeopleSample[] {
  const from = near(history.from, until);
  const pct = (track: Track) => history.platforms.find((p) => p.track === track)?.occupancy_pct ?? [];
  const on = (n = 0) => Math.round((n / 100) * PLATFORM_CAPACITY);
  const second = pct(2);
  return pct(1).map((n, i) => ({ t: from + i * SAMPLE_S, n: [on(n), on(second[i])] }));
}

function keepIncident(buf: OccupancyBuffer, i: Incident, now: number): void {
  buf.incidents.set(i.id, {
    id: i.id,
    at: ago(i.started_at, now),
    to: i.cleared_at ? near(i.cleared_at, now) : null,
    type: i.type,
    ...(i.facility_id ? { facility: i.facility_id } : {}),
    ...(i.train_id ? { train: i.train_id } : {}),
  });
}

/** The time before, as the simulator knows it, in place of what the page saw of it. */
function fill(buf: OccupancyBuffer, past: Past, now: number): void {
  const until = near(past.sim_time, now);
  buf.past = past;
  buf.since = near(past.history.from, until);
  buf.people = [...countsUntil(past, until), ...buf.people.filter((p) => p.t > until)];
  // Of another run, when that was reset a few minutes ahead with another seed. The trains of now come back from the state.
  for (const [k, r] of buf.runs) if ((r.actDep ?? r.actArr ?? until) <= until) buf.runs.delete(k);
  for (const stop of past.history.stops) {
    const r = run(buf, stop.train_id, stop.track, stop.scheduled, until);
    r.actArr = near(stop.arrived, until);
    if (stop.actual) r.actDep = near(stop.actual, until);
  }
  // The active ones come back from the state itself.
  for (const [k, i] of buf.incidents) if ((i.to ?? until) <= until) buf.incidents.delete(k);
  for (const i of past.history.incidents) keepIncident(buf, i, until);
}

/**
 * Adds one store state, and before it what is known of the time before; a rebuilt clock (a jump, the recording looping,
 * the return to real time) starts a new buffer.
 */
export function recordRuns(buf: OccupancyBuffer, s: Snapshot, past?: StoreState['past']): void {
  if (buf.prev && rebuilt(buf.prev, s)) Object.assign(buf, createOccupancyBuffer());
  buf.prev = s;
  const now = nowOn(buf, s);
  buf.last = now;
  if (past && past !== 'awaited' && past !== buf.past) fill(buf, past, now);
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
  if (countIsDue(buf.people.at(-1)?.t, now)) buf.people.push({ t: now, n: peopleOn(s) });
  for (const i of buf.incidents.values()) if (i.to === null && !s.incidents.some((x) => x.id === i.id)) i.to = now;
  for (const i of s.incidents) if (!buf.incidents.has(i.id)) keepIncident(buf, i, now);
  const keepFrom = now - HISTORY_S - DWELL_S;
  for (const [k, r] of buf.runs) if (departure(r, now) < keepFrom) buf.runs.delete(k);
  for (const [k, i] of buf.incidents) if ((i.to ?? now) < keepFrom) buf.incidents.delete(k);
  while (buf.people.length > 0 && buf.people[0]!.t < keepFrom) buf.people.shift();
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
  /** Counts in the window, from the one before its left edge to the one of now. */
  people: PeopleSample[];
  /** The part of the window between midnight and the opening. */
  closed: [from: number, to: number] | null;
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
  const incidents = [...buf.incidents.values()].filter((i) => (i.to ?? now) >= from && i.at <= to);
  const first = Math.max(0, buf.people.findLastIndex((p) => p.t <= from));
  const people = [...buf.people.slice(first).filter((p) => p.t < now), { t: now, n: peopleOn(s) }];
  const midnight = Math.floor(now / DAY_S) * DAY_S;
  const opens = midnight + OPENS_S;
  const closed: ChartModel['closed'] = from < opens ? [Math.max(from, midnight), Math.min(opens, to)] : null;
  return { from, to, now, since: buf.since ?? now, runs, headways, incidents, people, closed };
}

export interface LabelBox {
  x: number;
  w: number;
}

/**
 * Which centred labels fit, in plot pixels: whole inside the part of the plot in view (`left`–`right`), clear of what is
 * `taken` and of each other, first come first served.
 */
export function placeLabels(o: { left: number; right: number; taken: LabelBox[]; labels: LabelBox[] }): boolean[] {
  const taken = o.taken.map((b): [number, number] => [b.x - b.w / 2, b.x + b.w / 2]);
  return o.labels.map(({ x, w }) => {
    const [from, to] = [x - w / 2, x + w / 2];
    if (from < o.left || to > o.right || taken.some(([a, b]) => from < b + 3 && a < to + 3)) return false;
    taken.push([from, to]);
    return true;
  });
}

/** The top of a scale for a count: 50, 100, 150 or 200 people. */
export const scaleTop = (max: number): number => Math.max(50, Math.ceil(max / 50) * 50);

const buffers = new WeakMap<StationStore, OccupancyBuffer>();

/** One buffer per store, recording every store change for the app's lifetime (also while another view is open). */
export function occupancyBufferFor(store: StationStore): OccupancyBuffer {
  const known = buffers.get(store);
  if (known) return known;
  const buf = createOccupancyBuffer();
  buffers.set(store, buf);
  const record = () => {
    const { station, past } = store.getState();
    if (station) recordRuns(buf, station.snapshot, past);
  };
  record();
  store.subscribe(record);
  return buf;
}

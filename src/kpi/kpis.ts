import type { Departure, Incident, Snapshot } from '../contracts/types';
import { toSeconds } from '../reference/headway';
import { near, rebuilt } from '../state/simTime';
import type { StationStore } from '../state/store';

/** DESIGN "KPI card": changes over a client 15-minute rolling buffer. */
export const DELTA_S = 15 * 60;
export const HOUR_S = 60 * 60;
/** Decision 106 (`assumption`): a departure within ±60 s of its schedule is on time. */
export const ON_TIME_S = 60;
/** One waiting sample per 15 s of sim time: enough for a sparkline, at most 241 an hour at any speed. */
const SAMPLE_S = 15;

/** Client-side history the snapshot does not keep, on a time line that counts on past midnight. */
export interface KpiBuffer {
  departures: Map<string, Departure>;
  waiting: { t: number; n: number }[];
  /** Onset of each incident seen, for the sparkline markers. */
  incidents: Map<string, number>;
  /** Earliest sim time the buffer has seen, from samples or the oldest departure it was given. */
  since: number | null;
  prev: Snapshot | null;
}

export function createKpiBuffer(): KpiBuffer {
  return { departures: new Map(), waiting: [], incidents: new Map(), since: null, prev: null };
}

const waitingOf = (s: Snapshot): number => s.platforms.reduce((sum, p) => sum + p.waiting, 0);

/** The snapshot's time on the buffer's time line. */
function nowOn(buf: KpiBuffer, s: Snapshot): number {
  const last = buf.waiting.at(-1)?.t;
  return last === undefined ? toSeconds(s.sim_time) : near(s.sim_time, last);
}

/** Adds one store state; a rebuilt clock (a jump, the recording looping, the return to real time) starts a new buffer. */
export function recordKpis(buf: KpiBuffer, s: Snapshot): void {
  if (buf.prev && rebuilt(buf.prev, s)) Object.assign(buf, createKpiBuffer());
  buf.prev = s;
  const now = nowOn(buf, s);
  for (const d of s.recent_departures) {
    buf.departures.set(`${d.train_id}|${d.scheduled}`, d);
    buf.since = Math.min(buf.since ?? now, near(d.actual, now));
  }
  buf.since ??= now;
  for (const i of s.incidents) buf.incidents.set(i.id, near(i.started_at, now));
  const last = buf.waiting.at(-1);
  if (!last || now - last.t >= SAMPLE_S) buf.waiting.push({ t: now, n: waitingOf(s) });
  while (buf.waiting.length > 1 && buf.waiting[1]!.t <= now - HOUR_S) buf.waiting.shift();
  const keepFrom = now - HOUR_S - DELTA_S;
  for (const [k, d] of buf.departures) if (near(d.actual, now) <= keepFrom && near(d.scheduled, now) <= keepFrom) buf.departures.delete(k);
  for (const [k, at] of buf.incidents) if (at <= keepFrom) buf.incidents.delete(k);
}

export interface Kpis {
  now: number;
  waiting: number;
  /** Change against 15 minutes ago; null until the buffer covers that long. */
  waitingDelta: number | null;
  /** Sim time the waiting change becomes available; null once it is. */
  deltaFrom: number | null;
  departed: number;
  scheduled: number;
  onTime: number;
  /** Change of the on-time share in points against the hour that ended 15 minutes ago; null without departures in both. */
  onTimeDelta: number | null;
  /** Sim time the hour window starts at when the buffer covers less than an hour (a late join); else null. */
  partialFrom: number | null;
  /** The last hour as drawn in the cards, all on the buffer's time line. */
  series: {
    waiting: { t: number; n: number }[];
    departed: number[];
    scheduled: number[];
    /** Deviation from the timetable per departure, in seconds. */
    deviation: { t: number; s: number }[];
    incidents: number[];
  };
}

const share = (deviations: number[]): number | null =>
  deviations.length === 0 ? null : deviations.filter((s) => s <= ON_TIME_S).length / deviations.length;

export function kpis(buf: KpiBuffer, s: Snapshot): Kpis {
  const now = nowOn(buf, s);
  const from = now - HOUR_S;
  const inHour = (t: number, end = now) => t > end - HOUR_S && t <= end;
  const deps = [...buf.departures.values()]
    .map((d) => ({ actual: near(d.actual, now), scheduled: near(d.scheduled, now) }))
    .sort((a, b) => a.actual - b.actual);
  const deviation = (end: number) => deps.filter((d) => inHour(d.actual, end)).map((d) => ({ t: d.actual, s: Math.abs(d.actual - d.scheduled) }));
  const departed = deviation(now);
  const overdue = s.trains
    .filter((t) => t.state !== 'departed' && !buf.departures.has(`${t.id}|${t.scheduled_departure}`))
    .map((t) => near(t.scheduled_departure, now))
    .filter((t) => inHour(t));
  const scheduled = [...deps.map((d) => d.scheduled).filter((t) => inHour(t)), ...overdue].sort((a, b) => a - b);
  const first = buf.waiting[0];
  const base = buf.waiting.findLast((w) => w.t <= now - DELTA_S);
  const waiting = waitingOf(s);
  const shareNow = share(departed.map((d) => d.s));
  const shareBefore = share(deviation(now - DELTA_S).map((d) => d.s));
  return {
    now,
    waiting,
    waitingDelta: base ? waiting - base.n : null,
    deltaFrom: first && !base ? first.t + DELTA_S : null,
    departed: departed.length,
    scheduled: scheduled.length,
    onTime: departed.filter((d) => d.s <= ON_TIME_S).length,
    onTimeDelta: shareNow === null || shareBefore === null ? null : Math.round(shareNow * 100) - Math.round(shareBefore * 100),
    partialFrom: buf.since !== null && buf.since > from ? buf.since : null,
    series: {
      waiting: [...buf.waiting.filter((w) => w.t > from && w.t < now), { t: now, n: waiting }],
      departed: departed.map((d) => d.t),
      scheduled,
      deviation: departed,
      incidents: [...buf.incidents.values()].filter((t) => inHour(t)),
    },
  };
}

/** Facilities out of service with the onset of the incident behind each. */
export function facilitiesDown(s: Snapshot): { id: Snapshot['facilities'][number]['id']; since: string | null }[] {
  const started = new Map<Incident['facility_id'], string>(s.incidents.map((i) => [i.facility_id, i.started_at]));
  return s.facilities.filter((f) => f.status === 'out_of_service').map((f) => ({ id: f.id, since: started.get(f.id) ?? null }));
}

const buffers = new WeakMap<StationStore, KpiBuffer>();

/** One buffer per store, recording every store change for the app's lifetime (also while another view is open). */
export function kpiBufferFor(store: StationStore): KpiBuffer {
  const known = buffers.get(store);
  if (known) return known;
  const buf = createKpiBuffer();
  buffers.set(store, buf);
  const record = () => {
    const s = store.getState().station?.snapshot;
    if (s) recordKpis(buf, s);
  };
  record();
  store.subscribe(record);
  return buf;
}

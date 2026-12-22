import type { Departure, Incident, Snapshot } from '../contracts/types';
import { peopleOn } from '../occupancy/occupancy';
import { toSeconds } from '../reference/headway';
import { near, rebuilt } from '../state/simTime';
import type { StationStore } from '../state/store';

/** The on-time share is compared with the hour that ended this long ago. */
export const DELTA_S = 15 * 60;
export const HOUR_S = 60 * 60;
/** Decision 106 (`assumption`): a departure within ±60 s of its schedule is on time. */
export const ON_TIME_S = 60;
/** One count per 15 s of sim time: at most 241 an hour at any speed. */
const SAMPLE_S = 15;

/** Client-side history the snapshot does not keep, on a time line that counts on past midnight. */
export interface KpiBuffer {
  departures: Map<string, Departure>;
  /** People on both platform sides. */
  people: { t: number; n: number }[];
  /** Earliest sim time the buffer has seen, from samples or the oldest departure it was given. */
  since: number | null;
  prev: Snapshot | null;
}

export function createKpiBuffer(): KpiBuffer {
  return { departures: new Map(), people: [], since: null, prev: null };
}

const peopleOf = (s: Snapshot): number => peopleOn(s).reduce((a, b) => a + b);

/** The snapshot's time on the buffer's time line. */
function nowOn(buf: KpiBuffer, s: Snapshot): number {
  const last = buf.people.at(-1)?.t;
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
  const last = buf.people.at(-1);
  if (!last || now - last.t >= SAMPLE_S) buf.people.push({ t: now, n: peopleOf(s) });
  while (buf.people[0]!.t < now - HOUR_S) buf.people.shift();
  const keepFrom = now - HOUR_S - DELTA_S;
  for (const [k, d] of buf.departures) if (near(d.actual, now) <= keepFrom && near(d.scheduled, now) <= keepFrom) buf.departures.delete(k);
}

export interface Kpis {
  people: number;
  waiting: number;
  /** The fullest moment of the last hour, as far as the buffer reaches. */
  peak: { t: number; n: number };
  departed: number;
  scheduled: number;
  onTime: number;
  /** Change of the on-time share in points against the hour that ended 15 minutes ago; null without departures in both. */
  onTimeDelta: number | null;
  /** Sim time the hour window starts at when the buffer covers less than an hour (a late join); else null. */
  partialFrom: number | null;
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
  const deviation = (end: number) => deps.filter((d) => inHour(d.actual, end)).map((d) => Math.abs(d.actual - d.scheduled));
  const departed = deviation(now);
  const overdue = s.trains
    .filter((t) => t.state !== 'departed' && !buf.departures.has(`${t.id}|${t.scheduled_departure}`))
    .map((t) => near(t.scheduled_departure, now))
    .filter((t) => inHour(t));
  const people = peopleOf(s);
  const shareNow = share(departed);
  const shareBefore = share(deviation(now - DELTA_S));
  return {
    people,
    waiting: s.platforms.reduce((sum, p) => sum + p.waiting, 0),
    peak: buf.people.reduce((a, b) => (b.n > a.n ? b : a), { t: now, n: people }),
    departed: departed.length,
    scheduled: deps.filter((d) => inHour(d.scheduled)).length + overdue.length,
    onTime: departed.filter((d) => d <= ON_TIME_S).length,
    onTimeDelta: shareNow === null || shareBefore === null ? null : Math.round(shareNow * 100) - Math.round(shareBefore * 100),
    partialFrom: buf.since !== null && buf.since > from ? buf.since : null,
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

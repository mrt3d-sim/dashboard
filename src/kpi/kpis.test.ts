import { describe, expect, it } from 'vitest';
import type { Departure, Platform, Train } from '../contracts/types';
import { makePast, makeSnapshot } from '../state/testMessages';
import { createKpiBuffer, facilitiesDown, kpis, recordKpis } from './kpis';
import { isClosed } from '../state/simTime';

const dep = (id: string, scheduled: string, actual = scheduled, track: 1 | 2 = 1): Departure => ({ train_id: id, track, scheduled, actual });
/** `people` on a platform side that holds 100; `waiting` of them want to board. */
const plat = (track: 1 | 2, people: number, waiting = 0): Platform => ({ track, waiting, occupancy: people / 100, crowd_level: 'normal' });
const train = (id: string, scheduled_departure: string, state: Train['state'] = 'boarding'): Train => ({
  id,
  state,
  track: 1,
  load: 0.3,
  delay_s: 0,
  position_m: 0,
  scheduled_departure,
});

describe('station KPIs', () => {
  it('a late join reads departures, schedule and on-time from the snapshot alone', () => {
    const buf = createKpiBuffer();
    const s = makeSnapshot(1, {
      sim_time: '07:50:00',
      platforms: [plat(1, 20, 3), plat(2, 42, 4)],
      recent_departures: [
        dep('TS-01', '06:49:00'),
        dep('TS-02', '07:00:00', '07:01:00'),
        dep('TS-03', '07:10:00', '07:11:01'),
        dep('TS-04', '07:40:00', '07:39:30'),
      ],
      trains: [train('TS-05', '07:49:00'), train('TS-06', '07:55:00')],
    });
    recordKpis(buf, s);
    const k = kpis(buf, s);
    expect(k).toMatchObject({ people: 62, waiting: 7, peak: { t: 7 * 3600 + 50 * 60, n: 62 } });
    expect(k.departed).toBe(3);
    // TS-02..04 plus the overdue TS-05; TS-06 is later, TS-01 before the hour.
    expect(k.scheduled).toBe(4);
    // ±60 s inclusive: TS-02 (60 s) and TS-04 (−30 s) on time, TS-03 (61 s) late.
    expect(k.onTime).toBe(2);
    // TS-01 left before the hour began, so the snapshot covers the whole hour.
    expect(k.partialFrom).toBeNull();
  });

  it('the peak is the fullest moment of the last hour, on both sides together', () => {
    const buf = createKpiBuffer();
    const at = (t: string, a: number, b: number) => makeSnapshot(1, { sim_time: t, platforms: [plat(1, a), plat(2, b)] });
    for (const s of [at('07:00:00', 80, 10), at('07:08:00', 40, 60), at('07:10:00', 0, 5)]) recordKpis(buf, s);
    expect(kpis(buf, at('07:10:00', 0, 5))).toMatchObject({ people: 5, peak: { t: 7 * 3600 + 8 * 60, n: 100 } });
    for (const t of ['07:22:00', '07:36:00', '07:50:00', '08:04:00']) recordKpis(buf, at(t, 0, 5));
    expect(kpis(buf, at('08:04:00', 0, 5)).peak.n).toBe(100);
    recordKpis(buf, at('08:09:00', 0, 5));
    expect(kpis(buf, at('08:09:00', 0, 5)).peak.n).toBe(5);
  });

  it('a clock that runs backwards starts over; departures are counted once', () => {
    const buf = createKpiBuffer();
    const s = makeSnapshot(1, { sim_time: '07:50:00', recent_departures: [dep('TS-01', '07:40:00')] });
    recordKpis(buf, s);
    recordKpis(buf, s);
    expect(kpis(buf, s).departed).toBe(1);
    const restart = makeSnapshot(1, { sim_time: '07:00:00' });
    recordKpis(buf, restart);
    expect(buf.departures.size).toBe(0);
    expect(kpis(buf, restart).partialFrom).toBe(7 * 3600);
  });

  it('the hour runs across midnight', () => {
    const buf = createKpiBuffer();
    const recent_departures = [dep('TS-01', '23:20:00'), dep('TS-02', '23:31:30', '23:33:30')];
    recordKpis(buf, makeSnapshot(1, { sim_time: '23:50:00', platforms: [plat(1, 12)], recent_departures }));
    recordKpis(buf, makeSnapshot(2, { sim_time: '23:59:59', platforms: [plat(1, 6)], recent_departures }));
    const s = makeSnapshot(3, { sim_time: '00:06:00', platforms: [plat(1, 2)], recent_departures });
    recordKpis(buf, s);
    expect(kpis(buf, s)).toMatchObject({ peak: { n: 12 }, departed: 2, scheduled: 2, onTime: 1, partialFrom: 23 * 3600 + 20 * 60 });
  });

  it('a jump forward or the return to real time starts over', () => {
    const buf = createKpiBuffer();
    const clock = { day_type: 'weekday' as const, multiplier: 10, paused: false, seed: 42 };
    recordKpis(buf, makeSnapshot(1, { sim_time: '07:00:00', platforms: [plat(1, 50)], recent_departures: [dep('TS-01', '06:50:00')] }));
    const jumped = makeSnapshot(2, { sim_time: '14:30:00', platforms: [plat(1, 5)], clock: { ...clock, mode: 'simulated' } });
    recordKpis(buf, jumped);
    expect(kpis(buf, jumped)).toMatchObject({ peak: { n: 5 }, partialFrom: 14.5 * 3600 });
    recordKpis(buf, makeSnapshot(3, { sim_time: '14:32:00', clock: { ...clock, multiplier: 1, mode: 'realtime' } }));
    expect(buf.people.map((p) => p.t)).toEqual([14 * 3600 + 32 * 60]);
  });

  it('closed: no trains and no next departure on any platform', () => {
    const next = { ...plat(1, 0), next_departure: '05:06:30' };
    expect(isClosed(makeSnapshot(1, { platforms: [plat(1, 0), plat(2, 0)] }))).toBe(true);
    expect(isClosed(makeSnapshot(1, { platforms: [next, plat(2, 0)] }))).toBe(false);
    expect(isClosed(makeSnapshot(1, { trains: [train('A', '23:31:30')], platforms: [plat(1, 0)] }))).toBe(false);
    // No platforms at all is missing data, not a closed station.
    expect(isClosed(makeSnapshot(1))).toBe(false);
  });

  it('the on-time change compares with the hour that ended 15 minutes ago, in points', () => {
    const buf = createKpiBuffer();
    const s = makeSnapshot(1, {
      sim_time: '08:00:00',
      recent_departures: [dep('A', '07:10:00'), dep('B', '07:20:00'), dep('C', '07:50:00', '07:55:00'), dep('D', '07:57:00')],
    });
    recordKpis(buf, s);
    // Now 3 of 4 (75%), at 07:45 2 of 2 (100%).
    expect(kpis(buf, s).onTimeDelta).toBe(-25);
    const first = makeSnapshot(1, { sim_time: '07:58:00', recent_departures: [dep('D', '07:57:00')] });
    const fresh = createKpiBuffer();
    recordKpis(fresh, first);
    expect(kpis(fresh, first).onTimeDelta).toBeNull();
  });

  it('counts the people at most every 15 s of sim time and keeps one hour', () => {
    const buf = createKpiBuffer();
    for (let i = 0; i < 2 * 3600; i++) {
      const t = 6 * 3600 + i;
      const hms = [t / 3600, (t / 60) % 60, t % 60].map((x) => String(Math.floor(x)).padStart(2, '0')).join(':');
      recordKpis(buf, makeSnapshot(i, { sim_time: hms, platforms: [plat(1, i)] }));
    }
    expect(buf.people.length).toBeLessThanOrEqual(242);
    expect(buf.people.length).toBeGreaterThan(235);
  });

  it('names the facilities that are down with the onset of their incident', () => {
    const incidents = [{ id: 'i1', type: 'facility_out_of_service' as const, facility_id: 'ESC-P2' as const, started_at: '07:05:00' }];
    const s = makeSnapshot(1, {
      sim_time: '07:06:00',
      incidents,
      facilities: [{ id: 'ESC-P1', status: 'in_service' }, { id: 'ESC-P2', status: 'out_of_service', incident_id: 'i1' }],
    });
    expect(facilitiesDown(s)).toEqual([{ id: 'ESC-P2', since: '07:05:00' }]);
  });
});

describe('the time before the page (SIM-31)', () => {
  const stops = (...left: Departure[]) => left.map((d) => ({ ...d, arrived: d.scheduled }));

  it('brings the departures of the hour that are no longer among the ten of the state', () => {
    const buf = createKpiBuffer();
    const left = Array.from({ length: 12 }, (_, i) => dep(`TS-${i}`, `07:${10 + 4 * i}:00`));
    const now = makePast(1, { sim_time: '08:00:00', recent_departures: left.slice(-10) }, { from: '06:10:00', stops: stops(...left) });
    recordKpis(buf, now, now);
    expect(kpis(buf, now)).toMatchObject({ departed: 12, scheduled: 12, onTime: 12, partialFrom: null });
  });

  it('takes out the departures of another run, not those that the page saw after the answer', () => {
    const buf = createKpiBuffer();
    recordKpis(buf, makeSnapshot(1, { sim_time: '07:50:00', recent_departures: [dep('TS-01', '07:40:00'), dep('TS-02', '07:45:00')] }));
    // Reset with another seed, to a time a few minutes ahead.
    recordKpis(buf, makeSnapshot(3, { sim_time: '07:58:10', recent_departures: [dep('TS-31', '07:55:00'), dep('TS-32', '07:58:05')] }));
    const now = makeSnapshot(4, { sim_time: '07:58:11' });
    recordKpis(buf, now, makePast(2, { sim_time: '07:58:00' }, { from: '06:08:00', stops: stops(dep('TS-31', '07:55:00')) }));
    expect([...buf.departures.values()].map((d) => d.train_id).sort()).toEqual(['TS-31', 'TS-32']);
  });
});

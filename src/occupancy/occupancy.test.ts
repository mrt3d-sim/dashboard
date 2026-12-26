import { describe, expect, it } from 'vitest';
import type { Train } from '../contracts/types';
import { makePast, makeSnapshot } from '../state/testMessages';
import { formatDuration } from '../panels/format';
import { smoothPath } from './curve';
import { chartModel, createOccupancyBuffer, departure, DWELL_S, placeLabels, recordRuns, scaleTop } from './occupancy';

const h = (t: string) => t.split(':').reduce((a, x, i) => a + Number(x) * [3600, 60, 1][i]!, 0);
const train = (id: string, sd: string, state: Train['state'], delay_s = 0, track: 1 | 2 = 1): Train => ({
  id, state, track, load: 0.4, delay_s, position_m: 0, scheduled_departure: sd,
});

describe('occupancy buffer', () => {
  it('records the observed arrival at the first doors_open, the departure from recent_departures', () => {
    const buf = createOccupancyBuffer();
    recordRuns(buf, makeSnapshot(1, { sim_time: '07:04:00', trains: [train('TS-12', '07:08:00', 'approaching')] }));
    recordRuns(buf, makeSnapshot(2, { sim_time: '07:05:00', trains: [train('TS-12', '07:08:00', 'doors_open', 60)] }));
    recordRuns(buf, makeSnapshot(3, { sim_time: '07:06:00', trains: [train('TS-12', '07:08:00', 'boarding', 60)] }));
    recordRuns(buf, makeSnapshot(4, {
      sim_time: '07:09:10',
      recent_departures: [{ train_id: 'TS-12', track: 1, scheduled: '07:08:00', actual: '07:09:00' }],
    }));
    const r = buf.runs.get('TS-12|07:08:00')!;
    expect(r).toMatchObject({ schedArr: h('07:08:00') - DWELL_S, schedDep: h('07:08:00'), actArr: h('07:05:00'), actDep: h('07:09:00') });
  });

  it('mid-run join: past runs from recent_departures, a dwelling train estimated from its delay', () => {
    const buf = createOccupancyBuffer();
    recordRuns(buf, makeSnapshot(1, {
      sim_time: '07:06:00',
      recent_departures: [{ train_id: 'TS-11', track: 2, scheduled: '07:01:10', actual: '07:01:10' }],
      trains: [train('TS-12', '07:08:00', 'boarding', 30)],
    }));
    expect(buf.runs.get('TS-11|07:01:10')).toMatchObject({ actArr: h('07:01:10') - DWELL_S, actDep: h('07:01:10'), track: 2 });
    expect(buf.runs.get('TS-12|07:08:00')!.actArr).toBe(h('07:08:30') - DWELL_S);
  });

  it('a known delay moves the expected departure and its headway before the train leaves', () => {
    const buf = createOccupancyBuffer();
    const trains = [train('TS-12', '07:08:00', 'boarding'), train('TS-13', '07:14:00', 'approaching', 180, 2)];
    const s = makeSnapshot(1, { sim_time: '07:06:00', trains });
    recordRuns(buf, s);
    expect(departure(buf.runs.get('TS-13|07:14:00')!, h('07:06:00'))).toBe(h('07:17:00'));
    expect(chartModel(buf, makeSnapshot(1, { sim_time: '07:07:30', trains }), 45).headways.map((x) => x.s)).toEqual([540]);
  });

  it('knows since when it has data: the first known arrival, or the first message', () => {
    const joined = createOccupancyBuffer();
    recordRuns(joined, makeSnapshot(1, {
      sim_time: '07:06:00',
      recent_departures: [{ train_id: 'TS-11', track: 2, scheduled: '07:01:10', actual: '07:01:10' }],
    }));
    expect(joined.since).toBe(h('07:01:10') - DWELL_S);
    const empty = createOccupancyBuffer();
    recordRuns(empty, makeSnapshot(1, { sim_time: '07:06:00' }));
    recordRuns(empty, makeSnapshot(2, { sim_time: '07:08:00' }));
    expect(empty.since).toBe(h('07:06:00'));
  });

  it('starts over when the sim clock runs backwards', () => {
    const buf = createOccupancyBuffer();
    recordRuns(buf, makeSnapshot(1, { sim_time: '07:06:00', trains: [train('TS-12', '07:08:00', 'approaching')] }));
    recordRuns(buf, makeSnapshot(2, { sim_time: '05:00:00' }));
    expect(buf.runs.size).toBe(0);
  });

  it('keeps its runs across midnight, on one time line', () => {
    const buf = createOccupancyBuffer();
    const departures = [{ train_id: 'TS-01', track: 1 as const, scheduled: '23:50:00', actual: '23:50:30' }];
    recordRuns(buf, makeSnapshot(1, { sim_time: '23:58:00', recent_departures: departures, trains: [train('TS-02', '00:03:00', 'boarding')] }));
    const incidents = [{ id: 'I1', type: 'facility_out_of_service' as const, facility_id: 'ESC-P2' as const, started_at: '23:59:00' }];
    const s = makeSnapshot(2, { sim_time: '00:01:00', recent_departures: departures, trains: [train('TS-02', '00:03:00', 'boarding')], incidents });
    recordRuns(buf, s);
    const m = chartModel(buf, s, 45);
    expect(m.now).toBe(h('24:01:00'));
    expect(m.runs.map((r) => [r.train, r.schedDep])).toEqual([['TS-01', h('23:50:00')], ['TS-02', h('24:03:00')]]);
    expect(m.headways.map((x) => x.s)).toEqual([750]);
    expect(m.incidents.map((i) => i.at)).toEqual([h('23:59:00')]);
  });

  it('a join just after midnight places the last departures before it', () => {
    const buf = createOccupancyBuffer();
    const s = makeSnapshot(1, { sim_time: '00:05:00', recent_departures: [{ train_id: 'TS-01', track: 1, scheduled: '23:50:00', actual: '23:50:00' }] });
    recordRuns(buf, s);
    expect(chartModel(buf, s, 45).runs.map((r) => r.actDep)).toEqual([-600]);
  });

  it('starts over on a jump forward, so no run stays open from before it', () => {
    const buf = createOccupancyBuffer();
    recordRuns(buf, makeSnapshot(1, { sim_time: '07:06:00', trains: [train('TS-12', '07:08:00', 'boarding')] }));
    const s = makeSnapshot(2, { sim_time: '14:30:00' });
    recordRuns(buf, s);
    expect(chartModel(buf, s, 45).runs).toEqual([]);
  });

  it('starts over on the return to real time, however near the two times are', () => {
    const buf = createOccupancyBuffer();
    const clock = { day_type: 'weekday' as const, multiplier: 10, paused: false, seed: 42 };
    recordRuns(buf, makeSnapshot(1, { sim_time: '07:06:00', clock: { ...clock, mode: 'simulated' }, trains: [train('TS-12', '07:08:00', 'boarding')] }));
    recordRuns(buf, makeSnapshot(2, { sim_time: '07:09:00', clock: { ...clock, multiplier: 1, mode: 'realtime' } }));
    expect(buf.runs.size).toBe(0);
  });

  it('keeps its runs when a demo mode starts at the same time', () => {
    const buf = createOccupancyBuffer();
    const clock = { day_type: 'weekday' as const, multiplier: 1, paused: false, seed: 42 };
    const trains = [train('TS-12', '07:08:00', 'boarding')];
    recordRuns(buf, makeSnapshot(1, { sim_time: '07:06:00', clock: { ...clock, mode: 'realtime' }, trains }));
    recordRuns(buf, makeSnapshot(2, { sim_time: '07:06:01', clock: { ...clock, paused: true, mode: 'simulated' }, trains }));
    expect(buf.runs.size).toBe(1);
  });

  it('model: window, headways across tracks, incidents; each range, old runs dropped', () => {
    const buf = createOccupancyBuffer();
    const s = makeSnapshot(1, {
      sim_time: '07:10:00',
      recent_departures: [
        { train_id: 'TS-01', track: 1, scheduled: '05:00:00', actual: '05:00:00' },
        { train_id: 'TS-02', track: 2, scheduled: '06:20:00', actual: '06:20:00' },
        { train_id: 'TS-10', track: 1, scheduled: '06:53:50', actual: '06:53:50' },
        { train_id: 'TS-11', track: 2, scheduled: '07:01:10', actual: '07:01:10' },
      ],
      trains: [train('TS-13', '07:13:30', 'approaching', 0, 2), train('TS-20', '07:40:00', 'approaching')],
      incidents: [{ id: 'I1', type: 'facility_out_of_service', facility_id: 'ESC-P2', started_at: '07:05:00' }],
    });
    recordRuns(buf, s);
    const m = chartModel(buf, s, 45);
    expect(m.from).toBe(h('06:35:00'));
    expect(m.to).toBe(h('07:20:00'));
    expect(m.runs.map((r) => r.train)).toEqual(['TS-10', 'TS-11', 'TS-13']);
    expect(m.headways.map((x) => formatDuration(x.s))).toEqual(['7′20″', '12′20″']);
    expect(m.incidents).toEqual([{ id: 'I1', at: h('07:05:00'), to: null, type: 'facility_out_of_service', facility: 'ESC-P2' }]);
    expect(buf.runs.has('TS-01|05:00:00')).toBe(false);
    const wide = chartModel(buf, s, 120);
    expect([wide.from, wide.to]).toEqual([h('05:20:00'), h('07:20:00')]);
    expect(wide.runs.map((r) => r.train)).toEqual(['TS-02', 'TS-10', 'TS-11', 'TS-13']);
    expect(chartModel(buf, s, 30).from).toBe(h('06:50:00'));
  });

  it('counts the people of each side every 15 s, those of now last', () => {
    const buf = createOccupancyBuffer();
    const at = (sim_time: string, a: number, b: number) =>
      makeSnapshot(1, { sim_time, platforms: [{ track: 2, waiting: 0, occupancy: b, crowd_level: 'normal' }, { track: 1, waiting: 0, occupancy: a, crowd_level: 'normal' }] });
    for (const s of [at('07:00:00', 0.1, 0), at('07:00:05', 0.9, 0), at('07:00:15', 0.4, 0.25)]) recordRuns(buf, s);
    const m = chartModel(buf, at('07:00:20', 0.5, 0.3), 45);
    expect(m.people).toEqual([
      { t: h('07:00:00'), n: [10, 0] },
      { t: h('07:00:15'), n: [40, 25] },
      { t: h('07:00:20'), n: [50, 30] },
    ]);
  });

  it('an incident ends when the stream no longer lists it, and stays in the window', () => {
    const buf = createOccupancyBuffer();
    const incidents = [{ id: 'I1', type: 'train_delay' as const, train_id: 'TS-12', started_at: '07:05:00' }];
    recordRuns(buf, makeSnapshot(1, { sim_time: '07:06:00', incidents }));
    const s = makeSnapshot(2, { sim_time: '07:12:00' });
    recordRuns(buf, s);
    recordRuns(buf, makeSnapshot(3, { sim_time: '07:13:00' }));
    expect(chartModel(buf, s, 30).incidents).toMatchObject([{ at: h('07:05:00'), to: h('07:12:00'), train: 'TS-12' }]);
  });

  it('an incident that is on for more than twelve hours is there from the left edge', () => {
    const buf = createOccupancyBuffer();
    const s = makeSnapshot(1, { sim_time: '18:00:00', incidents: [{ id: 'I1', type: 'facility_out_of_service', facility_id: 'ESC-P2', started_at: '05:30:00' }] });
    recordRuns(buf, s);
    expect(chartModel(buf, s, 45).incidents).toMatchObject([{ at: h('05:30:00'), to: null }]);
  });
});

describe('the time before the page (SIM-31)', () => {
  const stop = (train_id: string, scheduled: string, arrived: string, actual?: string) => ({ train_id, track: 1 as const, scheduled, arrived, ...(actual ? { actual } : {}) });

  it('takes the place of what the page saw of another run, after a jump too small to start over', () => {
    const buf = createOccupancyBuffer();
    const incidents = [{ id: 'I1', type: 'train_delay' as const, train_id: 'TS-12', started_at: '07:01:00' }];
    recordRuns(buf, makeSnapshot(1, {
      sim_time: '07:06:00',
      recent_departures: [{ train_id: 'TS-31', track: 2, scheduled: '07:02:00', actual: '07:02:00' }],
      trains: [train('TS-12', '07:08:00', 'boarding', 600), train('TS-33', '07:09:30', 'boarding', 0, 2), train('TS-35', '07:17:00', 'approaching', 0, 2)],
      incidents,
    }));
    const past = makePast(2, { sim_time: '07:14:00' }, {
      from: '05:24:00',
      stops: [stop('TS-12', '07:08:00', '07:01:00', '07:08:00')],
      incidents: [{ id: 'I0', type: 'train_delay', train_id: 'TS-10', started_at: '06:50:00', cleared_at: '06:58:00' }],
    });
    recordRuns(buf, past, past);
    const m = chartModel(buf, past, 45);
    expect(m.runs).toMatchObject([{ train: 'TS-12', actArr: h('07:01:00'), actDep: h('07:08:00') }]);
    expect(m.incidents).toMatchObject([{ id: 'I0', at: h('06:50:00'), to: h('06:58:00'), train: 'TS-10' }]);
    expect(m.people.every((p) => p.n[0] === 0)).toBe(true);
  });

  it('leaves what the page saw after the answer, however late that comes', () => {
    const buf = createOccupancyBuffer();
    recordRuns(buf, makeSnapshot(1, { sim_time: '07:06:00', trains: [train('TS-12', '07:08:00', 'boarding')] }));
    recordRuns(buf, makeSnapshot(2, { sim_time: '07:09:00', recent_departures: [{ train_id: 'TS-12', track: 1, scheduled: '07:08:00', actual: '07:08:20' }] }));
    // By now ten others have left, so the state no longer has it.
    const now = makeSnapshot(3, { sim_time: '07:20:00' });
    recordRuns(buf, now, makePast(1, { sim_time: '07:06:00' }, { stops: [stop('TS-12', '07:08:00', '07:00:50')] }));
    expect(chartModel(buf, now, 45).runs).toMatchObject([{ train: 'TS-12', actArr: h('07:00:50'), actDep: h('07:08:20') }]);
  });

  it('reaches back over midnight', () => {
    const buf = createOccupancyBuffer();
    const past = makePast(1, { sim_time: '00:05:00' }, { from: '22:15:00', stops: [stop('TS-01', '23:50:00', '23:43:00', '23:50:30')] });
    recordRuns(buf, past, past);
    const m = chartModel(buf, past, 45);
    expect(m.runs.map((r) => [r.actArr, r.actDep])).toEqual([[-1020, -570]]);
    expect([m.people[0]!.t, m.people.at(-1)!.t]).toEqual([m.from, m.now]);
  });

  it.each([
    ['04:50:00', 45, ['04:15:00', '05:00:00']],
    ['05:10:00', 45, ['04:35:00', '05:00:00']],
    ['05:36:00', 45, null],
    ['05:36:00', 120, ['03:46:00', '05:00:00']],
    ['00:20:00', 45, ['00:00:00', '00:30:00']],
    ['23:55:00', 45, null],
  ] as const)('before the opening the station is closed: %s, %i minutes', (sim_time, range, closed) => {
    const buf = createOccupancyBuffer();
    const s = makeSnapshot(1, { sim_time });
    recordRuns(buf, s);
    expect(chartModel(buf, s, range).closed).toEqual(closed && closed.map(h));
  });
});

describe('drawing', () => {
  it('labels stay whole inside the view, clear of what is taken and of each other', () => {
    const labels = [{ x: 10, w: 30 }, { x: 60, w: 30 }, { x: 80, w: 30 }, { x: 150, w: 30 }, { x: 290, w: 30 }];
    expect(placeLabels({ left: 0, right: 300, taken: [{ x: 160, w: 12 }], labels })).toEqual([false, true, false, false, false]);
  });

  it('the scale holds the highest count on a round step', () => {
    expect([0, 50, 51, 180].map(scaleTop)).toEqual([50, 50, 100, 200]);
  });

  it('the curve goes through every point, flat at the peaks, so it never overshoots', () => {
    const ys = (d: string) => [...d.matchAll(/-?[\d.]+ (-?[\d.]+)/g)].map((m) => Number(m[1]));
    const points = [[0, 100], [10, 100], [20, 20], [30, 20], [40, 90]] as const;
    const d = smoothPath(points);
    for (const [x, y] of points) expect(d).toContain(`${x} ${y}`);
    expect(Math.min(...ys(d))).toBe(20);
    expect(Math.max(...ys(d))).toBe(100);
    // Drawn from right to left it is the same curve: the lower edge of a stacked area closes on it.
    expect(smoothPath(points.toReversed())).toMatch(/^M40 90/);
  });
});

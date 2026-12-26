import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { History, Snapshot } from '../contracts/types';
import { kpiBufferFor, kpis } from '../kpi/kpis';
import { chartModel, occupancyBufferFor, RANGES } from '../occupancy/occupancy';
import { parseRecording } from '../source/recording';
import { createStationStore, type StationStore } from './store';

const RECORDING = parseRecording(readFileSync('public/mock/bhi-weekday-am-peak.ndjson', 'utf8'));
const historyOf = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as History;
const BEFORE = historyOf('public/mock/bhi-weekday-am-peak.history.json');
/** What the simulator says at 07:04:45 of the same day (`--seed 42 --day-type weekday --start 07:04:45`). */
const LATER = historyOf('test/weekday-070445.history.json');

/** A page: its buffers record from the first message on. */
function page(): StationStore {
  const store = createStationStore();
  occupancyBufferFor(store);
  kpiBufferFor(store);
  return store;
}
const snapshotAt = (time: string) => RECORDING.find((m): m is Snapshot => m.type === 'snapshot' && m.sim_time === time)!;
/** The recorded stream after `from`, until `to`. */
function follow(store: StationStore, from: string, to: string): void {
  for (const m of RECORDING) if (m.type === 'delta' && m.sim_time > from && m.sim_time <= to) store.receive(m);
}
/** All that a visitor sees of the past; not since when the page knows it, nor whether it saw a train come. */
function seen(store: StationStore) {
  const s = store.getState().station!.snapshot;
  const charts = RANGES.map((range) => {
    const chart = chartModel(occupancyBufferFor(store), s, range);
    return { ...chart, since: null, runs: chart.runs.map((r) => ({ ...r, watched: null })) };
  });
  return { charts, kpis: kpis(kpiBufferFor(store), s) };
}

/** Followed the simulation all the time: from 05:05 on in the file beside the recording, from 06:55 on in this page. */
function watcher(to: string): StationStore {
  const store = page();
  store.receive({ ...snapshotAt('06:55:00'), history: BEFORE });
  follow(store, '06:55:00', to);
  return store;
}

describe('a page that opens now shows what one shows that was open all the time (SIM-31, API-18)', () => {
  it('at once, in every range and in the key figures', () => {
    const fresh = page();
    fresh.receive({ ...snapshotAt('07:04:45'), history: LATER });
    expect(seen(fresh)).toEqual(seen(watcher('07:04:45')));
    for (const [i, chart] of seen(fresh).charts.entries()) {
      expect(chart.people[0]!.t, `${RANGES[i]} minutes: from the left edge`).toBeLessThanOrEqual(chart.from);
      expect(chart.people.slice(1, -1).every((p, n) => p.t - chart.people[n]!.t === 15)).toBe(true);
    }
    expect(seen(fresh).kpis.partialFrom).toBeNull();
  });

  it('also when it came between two counts, and the answer took half a minute', () => {
    const fresh = page();
    fresh.setPast('awaited');
    fresh.receive(snapshotAt('07:04:40'));
    follow(fresh, '07:04:40', '07:05:20');
    fresh.setPast({ ...snapshotAt('07:04:45'), history: LATER });
    expect(seen(fresh)).toEqual(seen(watcher('07:05:20')));
    follow(fresh, '07:05:20', '07:20:00');
    expect(seen(fresh)).toEqual(seen(watcher('07:20:00')));
  });

  it('and without the past only what it saw itself', () => {
    const fresh = page();
    fresh.receive(snapshotAt('07:04:45'));
    const { charts, kpis } = seen(fresh);
    expect(charts[0]!.people.map((p) => p.t)).toEqual([charts[0]!.now]);
    expect(kpis.peak.t).toBe(charts[0]!.now);
  });
});

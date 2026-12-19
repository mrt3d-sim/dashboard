import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeDelta, makeSnapshot } from '../state/testMessages';
import { createPlayer, incidentPreset, parseRecording, seek, type Player } from './recording';

const lines = (n: number) => [
  JSON.stringify(makeSnapshot(1, { emitted_at: '2026-11-20T03:00:00Z' })),
  ...Array.from({ length: n - 1 }, (_, i) =>
    JSON.stringify(makeDelta(i + 2, { emitted_at: `2026-11-20T03:00:0${i + 1}Z` })),
  ),
];

async function flush() {
  await vi.advanceTimersByTimeAsync(0);
}

function setup(rate: number, text: string) {
  const source = createPlayer(parseRecording(text), rate);
  return { store: source.store, source };
}
const seq = (s: Player['store']) => s.getState().station?.snapshot.seq;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('fixture source', () => {
  it('first line applied immediately, status mock', async () => {
    const { store, source } = setup(1, lines(3).join('\n') + '\n\n');
    source.start();
    expect(store.getState().connection).toBe('mock');
    await flush();
    expect(seq(store)).toBe(1);
  });

  it('next line applied after emitted_at gap / rate (rate 1)', async () => {
    const { store, source } = setup(1, lines(3).join('\n'));
    source.start();
    await flush();
    await vi.advanceTimersByTimeAsync(999);
    expect(seq(store)).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(seq(store)).toBe(2);
  });

  it('rate 10 -> 100 ms', async () => {
    const { store, source } = setup(10, lines(3).join('\n'));
    source.start();
    await flush();
    await vi.advanceTimersByTimeAsync(100);
    expect(seq(store)).toBe(2);
    await vi.advanceTimersByTimeAsync(100);
    expect(seq(store)).toBe(3);
  });

  it('at EOF restarts from line 1 after 1000/rate ms', async () => {
    const { store, source } = setup(1, lines(2).join('\n'));
    source.start();
    await flush();
    await vi.advanceTimersByTimeAsync(1000);
    expect(seq(store)).toBe(2);
    await vi.advanceTimersByTimeAsync(999);
    expect(seq(store)).toBe(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(seq(store)).toBe(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(seq(store)).toBe(2);
  });

  it('NaN gap applies at 0 ms', async () => {
    const text = [
      JSON.stringify(makeSnapshot(1)),
      JSON.stringify(makeDelta(2, { emitted_at: 'garbage' })),
    ].join('\n');
    const { store, source } = setup(1, text);
    source.start();
    await flush();
    await vi.advanceTimersByTimeAsync(0);
    expect(seq(store)).toBe(2);
  });

  it('keeps the rate when a timer fires late', async () => {
    const { store, source } = setup(10, lines(8).join('\n'));
    let stalled = 0;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => Date.now() + stalled);
    source.start();
    await flush();
    stalled = 450;
    await vi.advanceTimersByTimeAsync(100);
    expect(seq(store)).toBe(6);
    await vi.advanceTimersByTimeAsync(50);
    expect(seq(store)).toBe(7);
    source.stop();
    clock.mockRestore();
  });

  it('resumes at the rate after a long stall instead of replaying it', async () => {
    const { store, source } = setup(10, lines(8).join('\n'));
    let stalled = 0;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => Date.now() + stalled);
    source.start();
    await flush();
    stalled = 60_000;
    await vi.advanceTimersByTimeAsync(100);
    expect(seq(store)).toBe(2);
    await vi.advanceTimersByTimeAsync(100);
    expect(seq(store)).toBe(3);
    source.stop();
    clock.mockRestore();
  });

  it('stop() cancels timers', async () => {
    const { store, source } = setup(1, lines(3).join('\n'));
    source.start();
    await flush();
    source.stop();
    await vi.advanceTimersByTimeAsync(10000);
    expect(seq(store)).toBe(1);
  });

  it('text with no valid lines gives no messages', () => {
    expect(parseRecording('<!doctype html><html></html>\nnot json\n\n')).toEqual([]);
  });
});

describe('playback controls', () => {
  it('pause holds, resume and a new rate go on from there', async () => {
    const { store, source } = setup(1, lines(6).join('\n'));
    source.start();
    source.pause();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(seq(store)).toBe(1);
    source.resume();
    await vi.advanceTimersByTimeAsync(1000);
    expect(seq(store)).toBe(2);
    source.setRate(10);
    await vi.advanceTimersByTimeAsync(300);
    expect(seq(store)).toBe(5);
    expect(source.getState()).toEqual({ paused: false, rate: 10 });
    source.stop();
  });

  it('jump shows that time at once, also while paused, and plays on from it', async () => {
    const { store, source } = setup(1, RECORDING.map((m) => JSON.stringify(m)).join('\n'));
    source.start();
    source.pause();
    source.jump('07:06:00');
    expect(store.getState().station?.snapshot).toMatchObject({ sim_time: '07:06:00', seq: 5 });
    expect(store.getState().station?.snapshot.incidents.map((i) => i.id)).toEqual(['i1']);
    source.jump('07:04:55');
    expect(store.getState().station?.snapshot).toMatchObject({ sim_time: '07:04:50', seq: 3, incidents: [] });
    await vi.advanceTimersByTimeAsync(5000);
    expect(seq(store)).toBe(3);
    source.resume();
    await vi.advanceTimersByTimeAsync(1000);
    expect(store.getState().station?.snapshot.sim_time).toBe('07:05:00');
    source.stop();
  });
});

const RECORDING = [
  makeSnapshot(1, { sim_time: '07:00:00', emitted_at: '2026-11-20T03:00:00Z' }),
  makeDelta(2, { sim_time: '07:00:01', emitted_at: '2026-11-20T03:00:01Z' }),
  makeSnapshot(2, { sim_time: '07:00:01', emitted_at: '2026-11-20T03:00:01Z' }),
  makeDelta(3, { sim_time: '07:04:50', emitted_at: '2026-11-20T03:00:02Z' }),
  makeDelta(4, {
    sim_time: '07:05:00',
    emitted_at: '2026-11-20T03:00:03Z',
    incidents: [{ id: 'i1', type: 'facility_out_of_service', facility_id: 'ESC-P2', started_at: '07:05:00' }],
  }),
  makeDelta(5, { sim_time: '07:06:00', emitted_at: '2026-11-20T03:00:04Z' }),
];

describe('seek', () => {
  it.each([
    ['forward: everything in between', 1, '07:05:00', [1, 5]],
    ['the time it is at: nothing', 4, '07:04:59', [4, 4]],
    ['back: from the last snapshot before it', 6, '07:04:50', [2, 4]],
    ['back to the start', 6, '07:00:00', [0, 1]],
    ['before the start: the first message', 6, '05:00:00', [0, 1]],
    ['past the end: up to the last message', 2, '23:00:00', [2, 6]],
    ['from the loop, where the first message is next', 0, '07:00:01', [0, 3]],
  ] as const)('%s', (_name, next, time, want) => {
    expect(seek(RECORDING, next, time)).toEqual(want);
  });
});

describe('incident preset', () => {
  it('stops ten seconds before the outage', () => {
    expect(incidentPreset(RECORDING)).toEqual({ facility: 'ESC-P2', at: '07:04:50' });
  });
  it('is absent without an outage in the recording', () => {
    expect(incidentPreset(RECORDING.slice(0, 4))).toBeNull();
  });
  it('finds the one in the shipped recording', () => {
    const shipped = parseRecording(readFileSync('public/mock/bhi-weekday-am-peak.ndjson', 'utf8'));
    expect(incidentPreset(shipped)).toEqual({ facility: 'ESC-P2', at: '07:04:50' });
  });
});

import { act, render } from '@testing-library/react';
import { StrictMode, useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../config';
import { createStationStore } from '../state/store';
import { makePast, makeSnapshot } from '../state/testMessages';
import { useStream, type Stream } from './useStream';

const base: AppConfig = {
  apiBaseUrl: 'http://a',
  wsUrl: 'ws://a/stream',
  viewerUrl: 'http://v',
  webUrl: 'http://w',
  authUrl: '',
  mockMode: false,
  mockRate: 1,
  replay: null,
};

let stream: Stream;

function Probe({ config, store }: { config: AppConfig; store: ReturnType<typeof createStationStore> }) {
  const value = useStream(config, store);
  useEffect(() => {
    stream = value;
  });
  return null;
}

afterEach(() => {
  vi.unstubAllGlobals();
  history.replaceState(null, '', '/');
});

describe('useStream', () => {
  it('live mode opens one socket and closes on unmount (StrictMode safe)', () => {
    const made: { closed: boolean; url: string }[] = [];
    class W {
      onopen = null;
      onmessage = null;
      onclose = null;
      onerror = null;
      readyState = 0;
      closed = false;
      constructor(public url: string) {
        made.push(this);
      }
      close() {
        this.closed = true;
      }
    }
    vi.stubGlobal('WebSocket', W);
    const store = createStationStore();
    const { unmount } = render(
      <StrictMode>
        <Probe config={base} store={store} />
      </StrictMode>,
    );
    expect(made.filter((m) => !m.closed)).toHaveLength(1);
    expect(made[0]?.url).toBe('ws://a/stream');
    unmount();
    expect(made.every((m) => m.closed)).toBe(true);
  });

  it('mock mode sets status mock and fetches the fixture', () => {
    const fetchMock = vi.fn(() => new Promise<Response>(() => undefined));
    vi.stubGlobal('fetch', fetchMock);
    const store = createStationStore();
    render(<Probe config={{ ...base, mockMode: true }} store={store} />);
    expect(store.getState().connection).toBe('mock');
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('mock/bhi-weekday-am-peak.ndjson'));
  });

  it('mock mode warns when the fixture request is not ok', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: false, status: 404 })));
    const store = createStationStore();
    render(<Probe config={{ ...base, mockMode: true }} store={store} />);
    await vi.waitFor(() => expect(warn).toHaveBeenCalledTimes(1));
    expect(String(warn.mock.calls[0]?.[1])).toContain('404');
    expect(store.getState()).toEqual({ station: null, connection: 'mock' });
    warn.mockRestore();
  });

  it('the recording is fetched only when asked for; it replaces the socket, and the way back opens a new one', async () => {
    const made: { closed: boolean }[] = [];
    vi.stubGlobal(
      'WebSocket',
      class {
        closed = false;
        constructor() {
          made.push(this);
        }
        close() {
          this.closed = true;
        }
      },
    );
    const fetchMock = vi.fn(() => Promise.resolve(new Response(`${JSON.stringify(makeSnapshot(7))}\n`)));
    vi.stubGlobal('fetch', fetchMock);
    const store = createStationStore();
    const { unmount } = render(<Probe config={base} store={store} />);
    expect(fetchMock).not.toHaveBeenCalled();
    await act(async () => expect(await stream.play()).toBe(true));
    expect(made.map((m) => m.closed)).toEqual([true]);
    expect(stream.player?.store.getState()).toMatchObject({ connection: 'mock', station: { snapshot: { seq: 7 } } });
    expect(store.getState().station).toBeNull();
    expect(location.search).toMatch(/^\?replay=\d{10}$/);
    act(() => stream.live());
    expect(location.search).toBe('?replay=off');
    expect(stream.player).toBeNull();
    expect(made.map((m) => m.closed)).toEqual([true, false]);
    unmount();
  });

  it.each([
    ['with what came before it', makePast().history],
    ['without, when that does not load', undefined],
  ])('the recording plays %s', async (_name, history) => {
    vi.stubGlobal('WebSocket', class { close() {} });
    vi.stubGlobal('fetch', vi.fn((url: string) => Promise.resolve(
      url.endsWith('.ndjson') ? new Response(JSON.stringify(makeSnapshot(7))) : history ? Response.json(history) : new Response('', { status: 404 }),
    )));
    render(<Probe config={base} store={createStationStore()} />);
    await act(async () => expect(await stream.play()).toBe(true));
    expect(stream.player!.store.getState().past).toEqual(history && { ...makeSnapshot(7), history });
  });

  it('?replay=<t0> starts with the recording: no socket, the address stays; the way back opens one', async () => {
    const opened = vi.fn();
    vi.stubGlobal('WebSocket', class { constructor() { opened(); } close() {} });
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(`${JSON.stringify(makeSnapshot(7))}\n`))));
    const store = createStationStore();
    render(<Probe config={{ ...base, replay: 1797900000 }} store={store} />);
    expect(stream.recording).toBe(true);
    await vi.waitFor(() => expect(stream.player?.store.getState().station?.snapshot.seq).toBe(7));
    expect(opened).not.toHaveBeenCalled();
    expect(location.search).toBe('');
    act(() => stream.live());
    expect(stream).toMatchObject({ player: null, recording: false });
    expect(opened).toHaveBeenCalledOnce();
    expect(store.getState().connection).toBe('connecting');
  });

  it('?replay=<t0> without a recording to load goes on with the live stream', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const opened = vi.fn();
    vi.stubGlobal('WebSocket', class { constructor() { opened(); } close() {} });
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
    render(<Probe config={{ ...base, replay: 1797900000 }} store={createStationStore()} />);
    await vi.waitFor(() => expect(opened).toHaveBeenCalledOnce());
    expect(stream).toMatchObject({ player: null, recording: false });
    warn.mockRestore();
  });

  it('a recording that does not load leaves the live stream on', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const close = vi.fn();
    vi.stubGlobal('WebSocket', class { close = close; });
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('<!doctype html>'))));
    render(<Probe config={base} store={createStationStore()} />);
    await act(async () => expect(await stream.play()).toBe(false));
    expect(stream.player).toBeNull();
    expect(close).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});

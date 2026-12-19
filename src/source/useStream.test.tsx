import { act, render } from '@testing-library/react';
import { StrictMode, useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../config';
import { createStationStore } from '../state/store';
import { makeSnapshot } from '../state/testMessages';
import { useStream, type Stream } from './useStream';

const base: AppConfig = {
  apiBaseUrl: 'http://a',
  wsUrl: 'ws://a/stream',
  viewerUrl: 'http://v',
  webUrl: 'http://w',
  authUrl: '',
  mockMode: false,
  mockRate: 1,
};

let stream: Stream;

function Probe({ config, store }: { config: AppConfig; store: ReturnType<typeof createStationStore> }) {
  const value = useStream(config, store);
  useEffect(() => {
    stream = value;
  });
  return null;
}

afterEach(() => vi.unstubAllGlobals());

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
    act(() => stream.live());
    expect(stream.player).toBeNull();
    expect(made.map((m) => m.closed)).toEqual([true, false]);
    unmount();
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

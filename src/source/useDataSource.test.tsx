import { render } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppConfig } from '../config';
import { createStationStore } from '../state/store';
import { useDataSource } from './useDataSource';

const base: AppConfig = {
  apiBaseUrl: 'http://a',
  wsUrl: 'ws://a/stream',
  viewerUrl: 'http://v',
  webUrl: 'http://w',
  mockMode: false,
  mockRate: 1,
};

function Probe({ config, store }: { config: AppConfig; store: ReturnType<typeof createStationStore> }) {
  useDataSource(config, store);
  return null;
}

afterEach(() => vi.unstubAllGlobals());

describe('useDataSource', () => {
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
});

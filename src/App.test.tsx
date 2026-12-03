import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { rootOptions } from './errors/ErrorBoundary';
import type { ApiClient } from './api/client';
import { readConfig, type AppConfig } from './config';
import type { Snapshot } from './contracts/types';
import en from './i18n/en.json';
import id from './i18n/id.json';
import { I18nProvider, type Lang } from './i18n/I18nProvider';
import { StoreProvider } from './state/StoreProvider';
import { makeDelta } from './state/testMessages';
import { createStationStore } from './state/store';

vi.mock('./source/useDataSource', () => ({ useDataSource: vi.fn() }));
vi.mock('@lottiefiles/dotlottie-react', () => ({ DotLottieReact: () => null, setWasmUrl: () => {} }));

const firstSnapshot = JSON.parse(
  readFileSync(resolve(__dirname, '../public/mock/bhi-weekday-am-peak.ndjson'), 'utf8').split('\n')[0] ?? '',
) as Snapshot;

const client = { getTimetable: () => new Promise<string[]>(() => {}) } as unknown as ApiClient;
const baseConfig = readConfig(
  { VITE_VIEWER_URL: 'http://viewer.test/', VITE_WEB_URL: 'http://web.test/' },
  '',
);

function setup(opts: { seeded?: boolean; lang?: Lang; config?: Partial<AppConfig> } = {}) {
  const { seeded = true, lang = 'id', config = {} } = opts;
  const store = createStationStore();
  if (seeded) store.receive(firstSnapshot);
  if (seeded) store.setConnection('connected');
  render(
    <I18nProvider initialLang={lang}>
      <StoreProvider store={store}>
        <App config={{ ...baseConfig, ...config }} store={store} client={client} />
      </StoreProvider>
    </I18nProvider>,
  );
  return store;
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.setItem('splashSeen', '1');
});

describe('App shell', () => {
  it('shows clock, day type, speed and connection word', () => {
    setup();
    const header = screen.getByRole('banner');
    expect(within(header).getByText('06:55:00')).toBeTruthy();
    expect(within(header).getByText('Hari kerja')).toBeTruthy();
    expect(within(header).getByText('1×')).toBeTruthy();
    const badge = within(header).getByText('Terhubung').closest('[data-tone]');
    expect(badge?.querySelector('svg')).not.toBeNull();
  });

  it('shows 60x and paused label after a clock delta', () => {
    const store = setup();
    act(() => {
      store.receive(
        makeDelta(firstSnapshot.seq + 1, {
          clock: { ...firstSnapshot.clock, multiplier: 60, paused: true },
        }),
      );
    });
    const header = screen.getByRole('banner');
    expect(within(header).getByText('60×')).toBeTruthy();
    expect(within(header).getByText(id['header.paused'])).toBeTruthy();
  });

  it('ID mode shows both disclaimer lines inside the header', () => {
    setup();
    const header = screen.getByRole('banner');
    expect(within(header).getByText(id['disclaimer.id'])).toBeTruthy();
    expect(within(header).getByText(id['disclaimer.en'])).toBeTruthy();
    expect(within(header).getByText(id['disclaimer.id']).getAttribute('lang')).toBe('id');
    expect(within(header).getByText(id['disclaimer.en']).getAttribute('lang')).toBe('en');
  });

  it('EN mode shows only the EN disclaimer line', () => {
    setup({ lang: 'en' });
    const header = screen.getByRole('banner');
    expect(within(header).getByText(en['disclaimer.en'])).toBeTruthy();
    expect(within(header).queryByText(id['disclaimer.id'])).toBeNull();
  });

  it('links point at configured URLs', () => {
    setup();
    const viewer = screen.getByRole('link', { name: id['link.viewer'] });
    const web = screen.getByRole('link', { name: id['link.web'] });
    expect(viewer.getAttribute('href')).toBe('http://viewer.test/');
    expect(viewer.getAttribute('target')).toBe('_blank');
    expect(viewer.getAttribute('rel')).toContain('noopener');
    expect(web.getAttribute('href')).toBe('http://web.test/');
    expect(web.getAttribute('target')).toBeNull();
  });

  it('mock config shows banner and mock connection word', () => {
    const store = setup({ config: { mockMode: true } });
    act(() => store.setConnection('mock'));
    expect(screen.getByText(id['mock.notice'])).toBeTruthy();
    expect(within(screen.getByRole('banner')).getByText(id['conn.mock'])).toBeTruthy();
  });

  it('mock banner shows playback rate only when it is not 1', () => {
    setup({ config: { mockMode: true, mockRate: 10 } });
    expect(screen.getByText(id['mock.rate'].replace('{rate}', '10'))).toBeTruthy();
  });

  it('mock banner omits playback rate at the default rate', () => {
    setup({ config: { mockMode: true, mockRate: 1 } });
    expect(screen.getByText(id['mock.notice'])).toBeTruthy();
    expect(screen.queryByText(/Kecepatan putar ulang/)).toBeNull();
  });

  it('no banner outside mock mode', () => {
    setup();
    expect(screen.queryByText(id['mock.notice'])).toBeNull();
  });

  it('renders waiting state before first snapshot', () => {
    setup({ seeded: false });
    expect(screen.getAllByText(id['panel.waiting'])).toHaveLength(6);
    expect(within(screen.getByRole('banner')).getByText('--:--:--')).toBeTruthy();
    expect(screen.queryByText('1×')).toBeNull();
  });

  it('renders six panels with stable areas and no waiting text once seeded', () => {
    setup();
    const areas = Array.from(document.querySelectorAll('[data-area]')).map((e) => e.getAttribute('data-area'));
    expect(areas).toEqual(['headway', 'platforms', 'trains', 'facilities', 'alerts', 'controls']);
    expect(screen.queryByText(id['panel.waiting'])).toBeNull();
  });

  it('each scrolling panel body is a keyboard-focusable region named by its title', () => {
    setup();
    for (const key of ['panel.headway', 'panel.platform_load', 'panel.trains', 'panel.facilities', 'panel.alerts', 'panel.controls'] as const) {
      const region = screen.getByRole('region', { name: id[key] });
      expect(region).toHaveClass('panel-body');
      expect(region.tabIndex).toBe(0);
    }
  });
});

describe('App splash gate', () => {
  it('shows only the splash until it finishes', async () => {
    sessionStorage.removeItem('splashSeen');
    vi.useFakeTimers();
    try {
      setup();
      expect(screen.queryByRole('banner')).toBeNull();
      expect(screen.getByLabelText(id['splash.loading'])).toBeTruthy();
      act(() => void vi.advanceTimersByTime(3000));
      expect(screen.getByRole('banner')).toBeTruthy();
      expect(sessionStorage.getItem('splashSeen')).toBe('1');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('App panel error boundary', () => {
  it('a panel that throws shows its fallback while header and other panels render', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const store = createStationStore();
      const train = firstSnapshot.trains[0]!;
      store.receive({ ...firstSnapshot, trains: [{ ...train, state: 'bogus' as typeof train.state }] });
      store.setConnection('connected');
      render(
        <I18nProvider initialLang="id">
          <StoreProvider store={store}>
            <App config={baseConfig} store={store} client={client} />
          </StoreProvider>
        </I18nProvider>,
        rootOptions,
      );
      const trains = screen.getByRole('region', { name: id['panel.trains'] });
      expect(within(trains).getByRole('alert')).toHaveTextContent(id['error.panel']);
      expect(within(trains).getByText(id['error.status'])).toBeInTheDocument();
      expect(within(trains).getByRole('button', { name: id['error.reload'] })).toBeInTheDocument();
      const header = screen.getByRole('banner');
      expect(within(header).getByText(id['disclaimer.id'])).toBeVisible();
      expect(within(header).getByText(id['disclaimer.en'])).toBeVisible();
      const facilities = screen.getByRole('region', { name: id['panel.facilities'] });
      expect(within(facilities).queryByRole('alert')).toBeNull();
      expect(within(facilities).getAllByRole('listitem').length).toBeGreaterThan(0);
      const hits = consoleError.mock.calls.filter((args) => args.some((a) => a instanceof Error));
      expect(hits).toHaveLength(1);
    } finally {
      consoleError.mockRestore();
    }
  });
});

import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { ApiClient } from '../api/client';
import { AppContextProvider } from '../AppContext';
import { readConfig } from '../config';
import en from '../i18n/en.json';
import id from '../i18n/id.json';
import { I18nProvider, type Lang } from '../i18n/I18nProvider';
import { createStationStore } from '../state/store';
import { StoreProvider } from '../state/StoreProvider';
import { makeSnapshot } from '../state/testMessages';
import { HeadwayPanel } from './HeadwayPanel';
import { PlatformPanel } from './PlatformPanel';
import { TrainPanel } from './TrainPanel';

const config = { ...readConfig({}, ''), mockMode: true };
const client = {} as ApiClient;

const snapshot = makeSnapshot(100, {
  sim_time: '08:00:00',
  platforms: [
    { track: 2, waiting: 20, occupancy: 0.2, crowd_level: 'normal' },
    { track: 1, waiting: 136, occupancy: 0.68, crowd_level: 'busy', next_departure: '08:04:10' },
  ],
  trains: [
    { id: 'TS-09', state: 'approaching', track: 2, load: 0.1, delay_s: 0, position_m: 0, scheduled_departure: '08:10:00' },
    { id: 'TS-07', state: 'doors_closed', track: 1, load: 0.62, delay_s: 65, position_m: 0, scheduled_departure: '08:04:10' },
  ],
  recent_departures: [
    { train_id: 'TS-01', track: 1, scheduled: '07:40:00', actual: '07:40:00' },
    { train_id: 'TS-02', track: 2, scheduled: '07:45:00', actual: '07:45:00' },
    { train_id: 'TS-03', track: 1, scheduled: '07:50:00', actual: '07:50:00' },
    { train_id: 'TS-04', track: 2, scheduled: '07:55:00', actual: '07:55:00' },
    { train_id: 'TS-05', track: 1, scheduled: '07:59:00', actual: '07:59:04' },
    { train_id: 'TS-06', track: 2, scheduled: '08:00:00', actual: '08:00:00' },
  ],
});

function setup(lang: Lang = 'id', snap = snapshot) {
  const store = createStationStore();
  store.receive(snap);
  render(
    <I18nProvider initialLang={lang}>
      <StoreProvider store={store}>
        <AppContextProvider value={{ config, client }}>
          <HeadwayPanel />
          <PlatformPanel />
          <TrainPanel />
        </AppContextProvider>
      </StoreProvider>
    </I18nProvider>,
  );
}

beforeEach(() => localStorage.clear());

describe('PlatformPanel', () => {
  it('shows waiting, crowd icon + word + percent, meter value', () => {
    setup();
    const meters = screen.getAllByRole('meter');
    expect(meters).toHaveLength(2);
    const m = meters[0]!;
    expect(m.getAttribute('aria-valuenow')).toBe('68');
    expect(m.getAttribute('aria-label')).toBe(id['platform.occupancy']);
    const group = m.closest('.crowd-meter') as HTMLElement;
    expect(within(group).getByText('68 %')).toBeTruthy();
    expect(within(group).getByText(id['crowd.busy'])).toBeTruthy();
    expect(group.querySelector('svg')).not.toBeNull();
    expect(screen.getByText('136')).toBeTruthy();
    expect(screen.getByText('08.04.10')).toBeTruthy();
    expect(screen.getByText('—', { selector: '.platform-next-value' })).toBeTruthy();
  });
  it('says the station is closed instead of a next departure outside operating hours', () => {
    setup('id', makeSnapshot(1, { sim_time: '01:30:00', platforms: [{ track: 1, waiting: 0, occupancy: 0, crowd_level: 'normal' }] }));
    expect(screen.getByText(id['closed.title'], { selector: '.platform-next-value' })).toBeTruthy();
  });
  it('orders track 1 before 2', () => {
    setup();
    const heads = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(heads).toEqual(['Jalur 1', 'Jalur 2']);
  });
});

describe('TrainPanel', () => {
  it('lists sorted trains with localized state and values', () => {
    setup();
    const rows = within(screen.getAllByRole('table')[1]!).getAllByRole('row').slice(1);
    expect(within(rows[0]!).getByText('TS-07')).toBeTruthy();
    expect(within(rows[0]!).getByText(id['train.state.doors_closed'])).toBeTruthy();
    expect(within(rows[0]!).getByText('62 %')).toBeTruthy();
    expect(within(rows[0]!).getByText('+1′05″')).toBeTruthy();
    expect(within(rows[1]!).getByText('—', { selector: 'td.num:last-child' })).toBeTruthy();
  });
  it('EN toggles state words', () => {
    setup('en');
    expect(screen.getByText(en['train.state.doors_closed'])).toBeTruthy();
  });
  it('empty state', () => {
    setup('id', makeSnapshot(1));
    expect(screen.getByText(id['train.none'])).toBeTruthy();
  });
});

describe('HeadwayPanel', () => {
  it('shows scheduled 5′00″ and current headway', () => {
    setup();
    expect(screen.getByText(id['headway.scheduled'])).toBeTruthy();
    expect(screen.getByText('5′00″')).toBeTruthy();
    expect(screen.getByText('0′56″')).toBeTruthy();
  });
  it('lists the last departures newest first with delay', () => {
    setup();
    const table = screen.getAllByRole('table')[0]!;
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(6);
    expect(within(rows[0]!).getByText('TS-06')).toBeTruthy();
    expect(within(rows[1]!).getByText('+0′04″')).toBeTruthy();
    expect(within(rows[5]!).getByText('TS-01')).toBeTruthy();
  });
  it('labels departure columns and associates times with their headers', () => {
    setup();
    const table = screen.getAllByRole('table')[0]!;
    const headers = within(table).getAllByRole('columnheader');
    expect(headers.map((h) => h.textContent)).toEqual([
      id['headway.col.train'],
      id['headway.col.track'],
      id['headway.col.scheduled'],
      id['headway.col.actual'],
      id['headway.col.delay'],
    ]);
    for (const h of headers) expect(h.getAttribute('scope')).toBe('col');
    const row = within(table).getByText('TS-05').closest('tr')!;
    const cells = within(row).getAllByRole('cell');
    expect(cells[headers.findIndex((h) => h.textContent === 'Jadwal')]!.textContent).toBe('07.59.00');
    expect(cells[headers.findIndex((h) => h.textContent === 'Aktual')]!.textContent).toBe('07.59.04');
  });
  it('uses English column labels in EN mode', () => {
    setup('en');
    expect(screen.getByRole('columnheader', { name: en['headway.col.scheduled'] })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: en['headway.col.actual'] })).toBeTruthy();
  });
});

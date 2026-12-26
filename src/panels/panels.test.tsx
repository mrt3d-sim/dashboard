import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppContextProvider } from '../AppContext';
import { readConfig } from '../config';
import en from '../i18n/en.json';
import id from '../i18n/id.json';
import { I18nProvider, type Lang } from '../i18n/I18nProvider';
import { createStationStore } from '../state/store';
import { StoreProvider } from '../state/StoreProvider';
import { makeApp } from '../testApp';
import { makeSnapshot } from '../state/testMessages';
import { HeadwayPanel } from './HeadwayPanel';
import { PlatformTable, TabbedTable, TrainTable } from './tables';

const config = { ...readConfig({}, ''), mockMode: true };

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
        <AppContextProvider value={makeApp({ config })}>
          <HeadwayPanel />
          <PlatformTable />
          <TrainTable />
        </AppContextProvider>
      </StoreProvider>
    </I18nProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  location.hash = '';
});

const go = (hash: string) =>
  act(() => {
    location.hash = hash;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });

describe('PlatformTable', () => {
  it('shows waiting, crowd icon + word + percent, meter value', () => {
    setup();
    const meters = screen.getAllByRole('meter');
    expect(meters).toHaveLength(2);
    const m = meters[0]!;
    expect(m.getAttribute('aria-valuenow')).toBe('68');
    expect(m.getAttribute('aria-label')).toBe(id['platform.occupancy']);
    const row = m.closest('tr') as HTMLElement;
    expect(within(row).getByText('68 %')).toBeTruthy();
    expect(within(row).getByText(id['crowd.busy']).closest('.status-badge')!.querySelector('svg')).not.toBeNull();
    expect(screen.getByText('136')).toBeTruthy();
    expect(within(row).getByText('08.04.10')).toBeTruthy();
    expect(within(meters[1]!.closest('tr')!).getByText('—')).toBeTruthy();
  });
  it('says the station is closed instead of a next departure outside operating hours', () => {
    setup('id', makeSnapshot(1, { sim_time: '01:30:00', platforms: [{ track: 1, waiting: 0, occupancy: 0, crowd_level: 'normal' }] }));
    expect(screen.getByRole('cell', { name: id['closed.title'] })).toBeTruthy();
  });
  it('orders track 1 before 2', () => {
    setup();
    const heads = within(screen.getByRole('table', { name: id['panel.platform_load'] })).getAllByRole('rowheader');
    expect(heads.map((h) => h.textContent)).toEqual(['Jalur 1', 'Jalur 2']);
  });
});

describe('TrainTable', () => {
  it('lists sorted trains with localized state and values', () => {
    setup();
    const rows = within(screen.getByRole('table', { name: id['panel.trains'] })).getAllByRole('row').slice(1);
    expect(within(rows[0]!).getByText('TS-07')).toBeTruthy();
    expect(within(rows[0]!).getByText(id['train.state.doors_closed'])).toBeTruthy();
    expect(within(rows[0]!).getByText('62 %')).toBeTruthy();
    expect(within(rows[0]!).getByText('+1′05″').closest('.status-badge')).toHaveAttribute('data-tone', 'warn');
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
  const figures = () => Array.from(document.querySelectorAll('.stat-block')).map((b) => b.textContent);
  it('shows the actual and the timetabled gap of the same two trains', () => {
    setup();
    // TS-05 (07:59:00, left 07:59:04) and TS-06 (08:00:00).
    // The second one is for the ear.
    expect(figures()).toEqual([`0′56″0 menit 56 detik${id['headway.current']}`, `1′00″1 menit 0 detik${id['headway.scheduled']}`]);
  });
  it('shows neither figure after one departure', () => {
    setup('id', makeSnapshot(1, { recent_departures: snapshot.recent_departures.slice(-1) }));
    expect(figures()).toEqual([`—${id['headway.current']}`, `—${id['headway.scheduled']}`]);
  });
  it('lists the last departures newest first with delay', () => {
    setup();
    const table = screen.getAllByRole('table')[0]!;
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(6);
    expect(within(rows[0]!).getByText('TS-06')).toBeTruthy();
    // Inside the on-time window (±60 s): shown, not flagged.
    expect(within(rows[1]!).getByText('+0′04″').closest('.status-badge')).toBeNull();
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

describe('sorting', () => {
  it('a header sorts up, then down, then back to the given order, and says so', async () => {
    const user = userEvent.setup();
    setup();
    const table = screen.getByRole('table', { name: id['panel.trains'] });
    const ids = () => within(table).getAllByRole('rowheader').map((h) => h.textContent);
    const load = within(table).getByRole('columnheader', { name: id['train.col.load'] });
    expect(ids()).toEqual(['TS-07', 'TS-09']);
    await user.click(within(load).getByRole('button'));
    expect(ids()).toEqual(['TS-09', 'TS-07']);
    expect(load).toHaveAttribute('aria-sort', 'ascending');
    await user.click(within(load).getByRole('button'));
    expect(ids()).toEqual(['TS-07', 'TS-09']);
    expect(load).toHaveAttribute('aria-sort', 'descending');
    await user.click(within(load).getByRole('button'));
    expect(load).not.toHaveAttribute('aria-sort');
  });
});

describe('the row a link points at', () => {
  it('is marked and focused', () => {
    setup();
    go('#trains/TS-09');
    const row = screen.getByRole('row', { current: true });
    expect(row).toHaveTextContent('TS-09');
    expect(row).toHaveFocus();
  });
  it('says when the train is not at the station', () => {
    setup();
    go('#trains/TS-99');
    expect(screen.getByText('TS-99 tidak ada di sekitar stasiun saat ini.')).toBeTruthy();
    expect(screen.queryByRole('row', { current: true })).toBeNull();
  });
});

describe('TabbedTable', () => {
  it('has three tabs with counts; a platform link opens Peron', async () => {
    const user = userEvent.setup();
    const store = createStationStore();
    store.receive(snapshot);
    render(
      <I18nProvider initialLang="id">
        <StoreProvider store={store}>
          <TabbedTable />
        </StoreProvider>
      </I18nProvider>,
    );
    expect(screen.getAllByRole('tab').map((x) => x.textContent)).toEqual(['Peron', 'Kereta, 2', 'Fasilitas, 20/20']);
    await user.click(screen.getByRole('tab', { name: /Kereta/ }));
    expect(screen.getByRole('table', { name: id['panel.trains'] })).toBeTruthy();
    go('#station/2');
    expect(screen.getByRole('tab', { selected: true })).toHaveTextContent('Peron');
    expect(screen.getByRole('row', { current: true })).toHaveTextContent('Jalur 2');
    await user.keyboard('{Tab}');
    await user.click(screen.getByRole('tab', { name: /Fasilitas/ }));
    expect(screen.getByRole('table', { name: id['panel.facilities'] })).toBeTruthy();
  });
});

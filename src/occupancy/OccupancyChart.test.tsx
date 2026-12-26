import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import id from '../i18n/id.json';
import { I18nProvider } from '../i18n/I18nProvider';
import { createStationStore, type StationStore } from '../state/store';
import { StoreProvider } from '../state/StoreProvider';
import { makePast, makeSnapshot } from '../state/testMessages';
import { OccupancyChart } from './OccupancyChart';

function show(store: StationStore) {
  render(
    <I18nProvider initialLang="id">
      <StoreProvider store={store}>
        <OccupancyChart span={8} />
      </StoreProvider>
    </I18nProvider>,
  );
}

function setup(snap?: ReturnType<typeof makeSnapshot>) {
  const store = createStationStore();
  if (snap) store.receive(snap);
  show(store);
  return store;
}

beforeEach(() => localStorage.clear());

describe('OccupancyChart', () => {
  const open = { track: 1 as const, waiting: 3, occupancy: 0.1, crowd_level: 'normal' as const, next_departure: '07:08:00' };

  it('gives every run as text: scheduled and actual times', () => {
    setup(makeSnapshot(1, { sim_time: '07:06:00', platforms: [open], recent_departures: [{ train_id: 'TS-11', track: 2, scheduled: '07:01:10', actual: '07:02:00' }] }));
    const row = screen.getByRole('row', { name: /TS-11/ });
    expect(row).toHaveTextContent('TS-11206.54.1006.55.0007.01.1007.02.00');
    expect(screen.getByRole('img')).toHaveAccessibleName(/06\.31.*07\.16/);
  });

  it('remembers the chosen range', async () => {
    setup(makeSnapshot(1, { platforms: [open] }));
    expect(screen.getByRole('radio', { name: '45 mnt' })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: '2 jam' }));
    expect(screen.getByRole('radio', { name: '2 jam' })).toBeChecked();
    expect(localStorage.getItem('occupancyRange')).toBe('120');
  });

  it('says why it is empty: waiting, no connection, closed, or no train yet', () => {
    const store = setup();
    const reason = () => document.querySelector('.chart-empty')?.textContent;
    expect(reason()).toBe(id['panel.waiting']);
    act(() => store.setConnection('disconnected'));
    expect(reason()).toBe(id['conn.none']);
  });

  it.each([
    [{ ...open, next_departure: undefined }, id['closed.title']],
    [open, id['chart.empty']],
  ])('empty with data', (platform, want) => {
    setup(makeSnapshot(1, { platforms: [JSON.parse(JSON.stringify(platform)) as typeof open] }));
    expect(document.querySelector('.chart-empty')).toHaveTextContent(want);
  });

  describe('the time before the page', () => {
    const trains = [{ id: 'TS-12', state: 'boarding' as const, track: 1 as const, load: 0.1, delay_s: 0, position_m: 150, scheduled_departure: '07:03:00' }];
    const now = { platforms: [open], trains };
    const said = (key: 'panel.waiting' | 'chart.unrecorded' | 'closed.title') => screen.queryAllByText(id[key]).length;
    /** Where the line of the people begins, in pixels from the left edge of the plot. */
    const lineFrom = () => Number(/^M(-?[\d.]+)/.exec(document.querySelector('.g-line')?.getAttribute('d') ?? '')?.[1]);

    beforeEach(() => vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1000));
    afterEach(() => vi.restoreAllMocks());

    it('is waited for, and then drawn from the left edge in every range', async () => {
      const store = createStationStore();
      store.setPast('awaited');
      store.receive(makeSnapshot(100, now));
      show(store);
      expect(said('panel.waiting')).toBe(1);
      expect(document.querySelector('.g-line')).toBeNull();
      act(() => store.setPast(makePast(100, now)));
      expect(said('panel.waiting')).toBe(0);
      for (const range of ['45 mnt', '30 mnt', '2 jam']) {
        await userEvent.click(screen.getByRole('radio', { name: range }));
        expect(lineFrom()).toBeLessThanOrEqual(0);
        expect(said('chart.unrecorded') + said('closed.title')).toBe(0);
      }
    });

    it('is not recorded when nobody can say', () => {
      setup(makeSnapshot(100, now));
      expect(said('chart.unrecorded')).toBe(2);
      expect(lineFrom()).toBeGreaterThan(700);
    });

    it('is closed before the opening, also when nobody can say', () => {
      const early = { ...now, sim_time: '05:01:00', trains: [{ ...trains[0]!, scheduled_departure: '05:06:30' }] };
      setup(makeSnapshot(100, early));
      expect(said('closed.title')).toBe(2);
      expect(said('chart.unrecorded')).toBe(0);
    });

    it('the name of an incident does not run into the line of the next one', async () => {
      const late = { id: 'I1', type: 'train_delay' as const, train_id: 'TS-10', started_at: '06:36:00', cleared_at: '06:43:00' };
      const down = { id: 'I2', type: 'facility_out_of_service' as const, facility_id: 'ESC-P2' as const, started_at: '06:45:00' };
      const store = setup(makeSnapshot(100, { ...now, incidents: [down] }));
      act(() => store.setPast(makePast(100, { ...now, incidents: [down] }, { incidents: [late] })));
      await userEvent.click(screen.getByRole('radio', { name: '2 jam' }));
      const lines = [...document.querySelectorAll('.g-inc > line')].map((l) => [Number(l.getAttribute('x1')), Number(l.getAttribute('x2'))] as const);
      expect(lines).toHaveLength(2);
      const name = screen.getByText('TS-10 terlambat');
      const [from, to] = [Number(name.getAttribute('x')), Number(name.getAttribute('x')) + 15 * 6.6];
      expect(lines.filter(([a, b]) => from < b && a < to)).toEqual([]);
    });
  });
});

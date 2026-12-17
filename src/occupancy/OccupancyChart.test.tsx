import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import id from '../i18n/id.json';
import { I18nProvider } from '../i18n/I18nProvider';
import { createStationStore } from '../state/store';
import { StoreProvider } from '../state/StoreProvider';
import { makeSnapshot } from '../state/testMessages';
import { OccupancyChart } from './OccupancyChart';

function setup(snap?: ReturnType<typeof makeSnapshot>) {
  const store = createStationStore();
  if (snap) store.receive(snap);
  render(
    <I18nProvider initialLang="id">
      <StoreProvider store={store}>
        <OccupancyChart span={8} />
      </StoreProvider>
    </I18nProvider>,
  );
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
});

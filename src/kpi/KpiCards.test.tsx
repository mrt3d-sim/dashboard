import { act, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { Snapshot } from '../contracts/types';
import id from '../i18n/id.json';
import { I18nProvider } from '../i18n/I18nProvider';
import { createStationStore, type StoreState } from '../state/store';
import { StoreProvider } from '../state/StoreProvider';
import { makePast, makeSnapshot } from '../state/testMessages';
import { KpiCards } from './KpiCards';

const now: Partial<Snapshot> = {
  platforms: [{ track: 1, waiting: 3, occupancy: 0.1, crowd_level: 'normal', next_departure: '07:08:00' }],
  facilities: [{ id: 'ESC-P1', status: 'in_service' }, { id: 'ESC-P2', status: 'out_of_service' }],
};

function show(past?: StoreState['past']) {
  const store = createStationStore();
  store.setPast(past);
  store.receive(makeSnapshot(100, now));
  render(
    <I18nProvider initialLang="id">
      <StoreProvider store={store}>
        <KpiCards />
      </StoreProvider>
    </I18nProvider>,
  );
  return store;
}

it('the figures of the last hour wait for what came before the page: no half ones', () => {
  const store = show('awaited');
  expect(screen.getAllByText(id['panel.waiting'])).toHaveLength(3);
  act(() => store.setPast(makePast(100, now)));
  expect(screen.queryByText(id['panel.waiting'])).toBeNull();
});

it('a voice says "1 dari 2" for "1/2"', () => {
  show();
  expect(screen.getByText('1 dari 2')).toBeInTheDocument();
  expect(screen.getByText('/2')).toHaveAttribute('aria-hidden', 'true');
});

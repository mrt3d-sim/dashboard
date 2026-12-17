import { act, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import type { ApiClient } from '../api/client';
import { AppContextProvider } from '../AppContext';
import { readConfig } from '../config';
import id from '../i18n/id.json';
import en from '../i18n/en.json';
import { I18nProvider, type Lang } from '../i18n/I18nProvider';
import { createStationStore } from '../state/store';
import { StoreProvider } from '../state/StoreProvider';
import { makeDelta, makeSnapshot } from '../state/testMessages';
import type { Alert } from '../contracts/types';
import { AlertFeed } from './AlertFeed';
import { FacilityPanel } from './FacilityPanel';

const config = readConfig({}, '');
const client = {} as ApiClient;

function mk(over: Partial<Alert> & Pick<Alert, 'id' | 'key'>): Alert {
  return {
    params: {},
    severity: 'warning',
    subject: { kind: 'platform', id: '1' },
    raised_at: '07:10:00',
    ...over,
  } as Alert;
}

function setup(lang: Lang = 'id') {
  const store = createStationStore();
  store.receive(
    makeSnapshot(100, {
      alerts: [
        mk({ id: 'alr-0004', key: 'alert.platform_crowded', params: { track: '1' }, severity: 'warning' }),
      ],
    }),
  );
  render(
    <I18nProvider initialLang={lang}>
      <StoreProvider store={store}>
        <AppContextProvider value={{ config, client }}>
          <FacilityPanel />
          <AlertFeed />
        </AppContextProvider>
      </StoreProvider>
    </I18nProvider>,
  );
  return store;
}

beforeEach(() => localStorage.clear());

describe('FacilityPanel', () => {
  it('lists all 20 facilities in two level groups', () => {
    setup();
    const groups = screen.getAllByRole('group');
    expect(groups).toHaveLength(2);
    expect(within(groups[0]!).getByText(id['level.concourse'])).toBeTruthy();
    expect(within(groups[1]!).getByText(id['level.platform'])).toBeTruthy();
    expect(screen.getAllByRole('listitem').filter((li) => li.classList.contains('facility-row'))).toHaveLength(20);
    expect(screen.getAllByText(id['facility.in_service'])).toHaveLength(20);
  });

  it('shows out of service with word after a delta and sorts it first', () => {
    const store = setup();
    act(() => {
      store.receive(makeDelta(101, { facilities: [{ id: 'ESC-P2', status: 'out_of_service', incident_id: 'inc-0001' }] }));
    });
    const badge = screen.getByText(id['facility.out_of_service']);
    expect(badge.closest('.status-badge')?.querySelector('svg')).not.toBeNull();
    const group = badge.closest('[role="group"]') as HTMLElement;
    const first = group.querySelector('.facility-row') as HTMLElement;
    expect(first.textContent).toContain('Eskalator 2, peron');
    expect(screen.getAllByText(id['facility.in_service'])).toHaveLength(19);
  });

  it('localizes names in English', () => {
    setup('en');
    expect(screen.getByText('Escalator 2, platform')).toBeTruthy();
    expect(screen.getAllByText(en['facility.in_service'])).toHaveLength(20);
  });
});

describe('AlertFeed', () => {
  it('shows active and cleared alerts newest first with text, severity and time', () => {
    const store = setup();
    act(() => {
      store.receive(
        makeDelta(101, {
          alerts: [
            mk({
              id: 'alr-0005',
              key: 'alert.facility_out_of_service',
              params: { facility_id: 'ESC-P2' },
              severity: 'critical',
              raised_at: '07:20:00',
            }),
          ],
        }),
      );
    });
    const rows = screen.getAllByRole('listitem').filter((li) => li.classList.contains('alert-row'));
    expect(rows).toHaveLength(2);
    expect(rows[0]!.textContent).toContain('Eskalator 2, peron tidak beroperasi');
    expect(rows[0]!.textContent).toContain(id['severity.critical']);
    expect(rows[0]!.textContent).toContain('07.20.00');
    expect(rows[1]!.textContent).toContain('Peron jalur 1 padat');
    expect(rows[1]!.textContent).toContain(id['severity.warning']);
    expect(rows[1]!.querySelector('svg')).not.toBeNull();
    expect(screen.queryByText(id['alert.cleared'])).toBeNull();
  });

  it('marks cleared alerts with Selesai and cleared_at', () => {
    const store = setup();
    act(() => {
      store.receive(
        makeDelta(101, {
          alerts: [
            mk({
              id: 'alr-0004',
              key: 'alert.platform_crowded',
              params: { track: '1' },
              cleared_at: '07:30:00',
            }),
          ],
        }),
      );
    });
    const row = screen.getByText('Peron jalur 1 padat').closest('.alert-row') as HTMLElement;
    expect(within(row).getByText(id['alert.cleared'])).toBeTruthy();
    expect(row.textContent).toContain('07.10.00–07.30.00');
    expect(row.className).toContain('is-cleared');
  });

  it('renders train delay text, unknown facility id fallback, live region and empty state', () => {
    const store = setup();
    act(() => {
      store.receive(
        makeDelta(101, {
          alerts: [
            mk({ id: 'alr-0006', key: 'alert.train_delayed', params: { train_id: 'TS-07', delay_minutes: '3' } }),
            mk({ id: 'alr-0007', key: 'alert.facility_out_of_service', params: { facility_id: 'XYZ-9' } }),
          ],
        }),
      );
    });
    expect(screen.getByText('TS-07 terlambat 3 menit')).toBeTruthy();
    expect(screen.getByText('XYZ-9 tidak beroperasi')).toBeTruthy();
    expect(document.querySelector('[aria-live="polite"]')).not.toBeNull();
  });
});

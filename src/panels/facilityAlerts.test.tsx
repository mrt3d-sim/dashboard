import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiClient } from '../api/client';
import { AppContextProvider } from '../AppContext';
import { readConfig } from '../config';
import id from '../i18n/id.json';
import en from '../i18n/en.json';
import { I18nProvider, type Lang } from '../i18n/I18nProvider';
import { createStationStore } from '../state/store';
import { StoreProvider } from '../state/StoreProvider';
import { makeDelta, makeSnapshot } from '../state/testMessages';
import type { Alert, Train } from '../contracts/types';
import { ControlsProvider } from '../controls/useControl';
import { AlertAnnouncer, AlertCenter } from './AlertCenter';
import { FacilityTable } from './tables';

const config = readConfig({ VITE_VIEWER_URL: 'http://viewer.test/' }, '');

function mk(over: Partial<Alert> & Pick<Alert, 'id' | 'key'>): Alert {
  return {
    params: {},
    severity: 'warning',
    subject: { kind: 'platform', id: '1' },
    raised_at: '07:10:00',
    ...over,
  } as Alert;
}

function setup(lang: Lang = 'id', client = {} as ApiClient) {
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
          <ControlsProvider>
            <FacilityTable />
            <AlertCenter />
            <AlertAnnouncer view="trains" />
          </ControlsProvider>
        </AppContextProvider>
      </StoreProvider>
    </I18nProvider>,
  );
  return store;
}

beforeEach(() => localStorage.clear());

const alerts = () => screen.getAllByRole('listitem');
const outage = (over: Partial<Alert> = {}) =>
  mk({ id: 'alr-0005', key: 'alert.facility_out_of_service', params: { facility_id: 'ESC-P2' }, subject: { kind: 'facility', id: 'ESC-P2' }, raised_at: '07:20:00', incident_id: 'inc-0001', ...over });

describe('FacilityTable', () => {
  it('lists all 20 facilities with their level; in service carries no tinted chip', () => {
    setup();
    expect(screen.getAllByRole('rowheader')).toHaveLength(20);
    const words = screen.getAllByText(id['facility.in_service']);
    expect(words).toHaveLength(20);
    for (const w of words) expect(w.closest('.status-badge')).toHaveAttribute('data-tone', 'plain');
  });

  it('puts a facility out of service first, with icon, word and since when', () => {
    const store = setup();
    act(() => {
      store.receive(
        makeDelta(101, {
          facilities: [{ id: 'ESC-P2', status: 'out_of_service', incident_id: 'inc-0001' }],
          incidents: [{ id: 'inc-0001', type: 'facility_out_of_service', facility_id: 'ESC-P2', started_at: '07:05:00' }],
        }),
      );
    });
    const first = screen.getAllByRole('row')[1]!;
    expect(first).toHaveTextContent('Eskalator 2PeronTidak beroperasisejak 07.05');
    expect(within(first).getByText(id['facility.out_of_service']).closest('.status-badge')?.querySelector('svg')).not.toBeNull();
    expect(screen.getAllByText(id['facility.in_service'])).toHaveLength(19);
  });

  it('localizes names in English', () => {
    setup('en');
    expect(screen.getAllByText('Escalator 2')).toHaveLength(2);
    expect(screen.getAllByText(en['facility.in_service'])).toHaveLength(20);
  });
});

describe('AlertCenter', () => {
  it('lists active alerts newest first, each linked to its row', () => {
    const store = setup();
    act(() => store.receive(makeDelta(101, { alerts: [outage(), mk({ id: 'alr-0006', key: 'alert.train_delayed', params: { train_id: 'TS-07', delay_minutes: '3' }, subject: { kind: 'train', id: 'TS-07' } })] })));
    expect(alerts().map((li) => li.querySelector('.alert-text a')?.getAttribute('href'))).toEqual(['#trains/TS-07', '#facilities/ESC-P2', '#station/1']);
    expect(alerts()[1]).toHaveTextContent('Eskalator 2, peron tidak beroperasi');
    expect(alerts()[1]).toHaveTextContent('Peringatan · 07.20.00');
    expect(alerts()[0]).toHaveTextContent('TS-07 terlambat 3 menit');
  });

  it('opens the 3D view on the facility or the train; not for a platform or a train that is not there', () => {
    const store = setup();
    const late = mk({ id: 'alr-0006', key: 'alert.train_delayed', params: { train_id: 'TS-07', delay_minutes: '3' }, subject: { kind: 'train', id: 'TS-07' }, incident_id: 'inc-0002' });
    act(() => store.receive(makeDelta(101, { alerts: [outage(), late] })));
    const links = () => screen.queryAllByRole('link', { name: /^Lihat di 3D/ }).map((a) => [a.getAttribute('aria-label'), a.getAttribute('href'), a.getAttribute('target')]);
    const facility = ['Lihat di 3D: Eskalator 2, peron (tab baru)', 'http://viewer.test/?focus=ESC-P2', '_blank'];
    expect(links()).toEqual([facility]);
    const train: Train = { id: 'TS-07', state: 'boarding', track: 1, load: 0.4, delay_s: 180, position_m: 0, scheduled_departure: '07:14:10' };
    act(() => store.receive(makeDelta(102, { trains: [train] })));
    expect(links()).toEqual([['Lihat di 3D: TS-07 (tab baru)', 'http://viewer.test/?focus=TS-07', '_blank'], facility]);
    act(() => store.receive(makeDelta(103, { trains_removed: ['TS-07'] })));
    expect(links()).toEqual([facility]);
  });

  it('the row an alert leads to offers the 3D view too, and only that row', () => {
    setup();
    act(() => {
      location.hash = '#facilities/ESC-P2';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    const link = screen.getByRole('link', { name: 'Lihat di 3D: Eskalator 2, peron (tab baru)' });
    expect(link).toHaveAttribute('href', 'http://viewer.test/?focus=ESC-P2');
    expect(link.closest('tr')!.previousElementSibling).toHaveAttribute('aria-current', 'true');
    act(() => {
      location.hash = '';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(screen.queryByRole('link', { name: /^Lihat di 3D/ })).toBeNull();
  });

  it('clears an incident from its alert; a crowded platform has none to clear', async () => {
    const user = userEvent.setup();
    const clearIncident = vi.fn(() => Promise.resolve({ kind: 'ack', result: {} as never }));
    const store = setup('id', { clearIncident } as unknown as ApiClient);
    act(() => store.receive(makeDelta(101, { alerts: [outage()] })));
    const clear = screen.getByRole('button', { name: 'Hapus insiden: Eskalator 2, peron tidak beroperasi' });
    await user.click(clear);
    expect(clearIncident).toHaveBeenCalledWith('inc-0001');
    // The row goes while its button has the focus.
    act(() => store.receive(makeDelta(102, { alerts: [outage({ cleared_at: '07:21:00' })] })));
    expect(screen.getAllByRole('tabpanel')[0]).toHaveFocus();
    await waitFor(() => expect(alerts()).toHaveLength(1));
    expect(within(alerts()[0]!).queryByRole('button')).toBeNull();
  });

  it('keeps the clear button off while disconnected', () => {
    const store = setup();
    act(() => {
      store.receive(makeDelta(101, { alerts: [outage()] }));
      store.setConnection('disconnected');
    });
    expect(screen.getByRole('button', { name: /^Hapus insiden/ })).toBeDisabled();
  });

  it('moves cleared alerts to Semua, and those from before a jump to the history there', async () => {
    const user = userEvent.setup();
    const store = setup();
    act(() => store.receive(makeDelta(101, { alerts: [mk({ id: 'alr-0004', key: 'alert.platform_crowded', params: { track: '1' }, cleared_at: '07:30:00' })] })));
    expect(screen.getByText(id['alert.empty.active'])).toBeTruthy();
    await user.click(screen.getByRole('tab', { name: /Semua/ }));
    expect(alerts()[0]).toHaveTextContent('07.10.00–07.30.00');
    expect(within(alerts()[0]!).getByText(id['alert.cleared'])).toBeTruthy();
    expect(screen.queryByText(id['alerts.past'])).toBeNull();

    act(() => store.receive(makeDelta(102, { sim_time: '14:00:00', alerts: [outage({ raised_at: '14:00:00' })] })));
    const past = screen.getByRole('heading', { name: id['alerts.past'] });
    expect(alerts()[0]).toHaveTextContent('Eskalator 2');
    expect(past.nextElementSibling).toHaveTextContent('Peron jalur 1 padat');
    expect(past.nextElementSibling!.querySelector('a')).toBeNull();
  });

  it('announces a new alert once, outside the list, and survives an unknown facility id', () => {
    const store = setup();
    act(() => store.receive(makeDelta(101, { alerts: [mk({ id: 'alr-0007', key: 'alert.facility_out_of_service', params: { facility_id: 'XYZ-9' } })] })));
    expect(screen.getByText('Peringatan: XYZ-9 tidak beroperasi')).toHaveAttribute('role', 'status');
    expect(screen.getByRole('link', { name: 'XYZ-9 tidak beroperasi' })).toBeTruthy();
  });
});

it('news on an alert row leaves the keyboard where it is', () => {
  const store = setup();
  act(() => store.receive(makeDelta(101, { sim_time: '07:20:00', alerts: [outage()] })));
  const clear = screen.getByRole('button', { name: /^Hapus insiden: Eskalator 2/ });
  clear.focus();
  act(() => store.receive(makeDelta(102, { sim_time: '07:20:01', alerts: [outage({ severity: 'critical' })] })));
  expect(clear).toHaveFocus();
});

it('shows a new alert for six seconds with a link to its cause, but not what was there on joining', () => {
  vi.useFakeTimers();
  const store = setup();
  const toast = () => document.querySelector('.toast');
  expect(toast()).toBeNull();
  act(() => store.receive(makeDelta(101, { sim_time: '07:20:00', alerts: [outage()] })));
  expect(toast()).toHaveTextContent('Eskalator 2, peron tidak beroperasi');
  expect(within(toast() as HTMLElement).getByRole('link')).toHaveAttribute('href', '#facilities/ESC-P2');
  act(() => store.receive(makeDelta(102, { sim_time: '07:21:00', alerts: [outage({ cleared_at: '07:21:00' })] })));
  expect(toast()).toHaveTextContent(id['alert.cleared']);
  act(() => void vi.advanceTimersByTime(6000));
  expect(toast()).toBeNull();
  vi.useRealTimers();
});

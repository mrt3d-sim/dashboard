import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiClient } from '../api/client';
import { AppContextProvider } from '../AppContext';
import { readConfig } from '../config';
import id from '../i18n/id.json';
import { I18nProvider, type Lang } from '../i18n/I18nProvider';
import { LanguageMenu } from '../i18n/LanguageMenu';
import { createStationStore } from '../state/store';
import { StoreProvider } from '../state/StoreProvider';
import { makeApp } from '../testApp';
import { makeDelta, makeSnapshot } from '../state/testMessages';
import type { Alert, FacilityId, Train } from '../contracts/types';
import { ControlsProvider } from '../controls/useControl';
import { AlertAnnouncer, AlertCenter } from './AlertCenter';
import { FacilityTable } from './tables';

const say = vi.hoisted(() => vi.fn());
vi.mock('../header/a11y.js', async (original) => ({ ...(await original<object>()), say }));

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

function setup(lang: Lang = 'id', client = {} as ApiClient, extra: ReactNode = null) {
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
        <AppContextProvider value={makeApp({ config, client })}>
          <ControlsProvider>
            <FacilityTable />
            <AlertCenter />
            <AlertAnnouncer view="trains" />
            {extra}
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

const go = (hash: string) =>
  act(() => {
    location.hash = hash;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });

describe('FacilityTable', () => {
  const outageOf = (seq: number, facility: FacilityId, status: 'out_of_service' | 'in_service' = 'out_of_service') =>
    makeDelta(seq, {
      facilities: [{ id: facility, status }],
      incidents: status === 'in_service' ? [] : [{ id: 'inc-0001', type: 'facility_out_of_service', facility_id: facility, started_at: '07:05:00' }],
    });
  /** The table as it reads: groups as `# name`, facilities as their row. */
  // A group as the eye sees it; for the ear the count is words.
  const lines = () =>
    [...document.querySelectorAll('.facility-table tbody tr')].map((tr) => {
      if (tr.id) return tr.id.replace('facilities/', '');
      const head = tr.cloneNode(true) as Element;
      for (const word of head.querySelectorAll('.sr-only')) word.remove();
      return `# ${head.textContent}`;
    });
  const group = (name: RegExp) => screen.getByRole('button', { name });
  const search = () => screen.getByRole('searchbox', { name: id['facility.search'] });
  const status = () => document.querySelector('.facility-search [role=status]')!.textContent;

  afterEach(() => go(''));

  it('groups by type with counts, long groups closed, and says that all of it works', async () => {
    const user = userEvent.setup();
    setup();
    expect(status()).toBe('Semua 20 fasilitas beroperasi');
    expect(group(/^Eskalator/)).toHaveAccessibleName('Eskalator 6 dari 6 beroperasi');
    expect(lines()).toEqual([
      '# Eskalator 6/6 beroperasi',
      '# Tangga 7/7 beroperasi',
      '# Lift 3/3 beroperasi', 'LFT-1', 'LFT-2', 'LFT-3',
      '# Gerbang tiket 2/2 beroperasi', 'GATE-1', 'GATE-2',
      '# Pintu peron 2/2 beroperasi', 'PSD-1', 'PSD-2',
    ]);
    for (const name of [/^Eskalator/, /^Tangga/]) {
      expect(group(name)).toHaveAttribute('aria-expanded', 'false');
      await user.click(group(name));
      expect(group(name)).toHaveAttribute('aria-expanded', 'true');
      expect(group(name)).toHaveFocus();
    }
    expect(screen.getAllByRole('rowheader')).toHaveLength(20);
    expect(document.getElementById('facilities/ESC-P2')).toHaveTextContent('Eskalator 2PeronBeroperasi');
    // Only a fault is tinted.
    const words = screen.getAllByText(id['facility.in_service']);
    expect(words).toHaveLength(20);
    for (const w of words) expect(w.closest('.status-badge')).toHaveAttribute('data-tone', 'plain');
  });

  it('puts a facility out of service in a block on top, with icon, word and since when', () => {
    const store = setup();
    act(() => store.receive(outageOf(101, 'ESC-P2')));
    expect(status()).toBe('');
    expect(lines().slice(0, 4)).toEqual(['# Tidak beroperasi 1', 'ESC-P2', '# Eskalator 5/6 beroperasi', '# Tangga 7/7 beroperasi']);
    const row = document.getElementById('facilities/ESC-P2')!;
    expect(row).toHaveTextContent('Eskalator 2PeronTidak beroperasisejak 07.05');
    expect(within(row).getByText(id['facility.out_of_service']).closest('.status-badge')?.querySelector('svg')).not.toBeNull();
  });

  it('has nothing to open in a group that is wholly out of service', () => {
    const store = setup();
    act(() => store.receive(makeDelta(101, { facilities: [{ id: 'GATE-1', status: 'out_of_service' }, { id: 'GATE-2', status: 'out_of_service' }] })));
    expect(lines().slice(0, 3)).toEqual(['# Tidak beroperasi 2', 'GATE-1', 'GATE-2']);
    expect(lines()).toContain('# Gerbang tiket 0/2 beroperasi');
    expect(screen.queryByRole('button', { name: /^Gerbang/ })).toBeNull();
  });

  it.each([
    ['id', 'eskalator', 6, 'ESC-P1'],
    ['id', 'Eskalator 1, peron', 1, 'ESC-P1'],
    ['id', 'str-p', 3, 'STR-P2'],
    ['id', 'concourse', 12, 'STR-C4'],
    ['en', 'stairs', 7, 'STR-C1'],
    ['en', 'platform screen', 2, 'PSD-2'],
  ] as const)('%s: "%s" finds %i, also in a closed group', async (lang, words, n, shown) => {
    const user = userEvent.setup();
    setup(lang);
    await user.type(screen.getByRole('searchbox'), words);
    expect(screen.getAllByRole('rowheader')).toHaveLength(n);
    expect(document.getElementById(`facilities/${shown}`)).not.toBeNull();
    expect(status()).toBe(lang === 'id' ? `${n} ditemukan` : `${n} found`);
  });

  it('says that nothing matches; clearing the field brings the groups back as they were', async () => {
    const user = userEvent.setup();
    setup();
    const before = lines();
    await user.type(search(), 'kios');
    expect(status()).toBe(id['facility.search.none']);
    expect(screen.queryByRole('table')).toBeNull();
    await user.clear(search());
    expect(lines()).toEqual(before);
  });

  it('keeps what is out of service in view, whatever the search says', async () => {
    const user = userEvent.setup();
    const store = setup();
    act(() => store.receive(outageOf(101, 'ESC-P2')));
    await user.type(search(), 'lift');
    expect(lines()).toEqual(['# Tidak beroperasi 1', 'ESC-P2', '# Lift 3/3 beroperasi', 'LFT-1', 'LFT-2', 'LFT-3']);
    expect(status()).toBe('3 ditemukan');
  });

  it('news from the stream leaves groups, search and focus alone', async () => {
    const user = userEvent.setup();
    const store = setup();
    await user.click(group(/^Eskalator/));
    await user.click(group(/^Lift/));
    const button = group(/^Eskalator/);
    button.focus();
    act(() => store.receive(outageOf(101, 'ESC-C1')));
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute('aria-expanded', 'true');
    expect(group(/^Lift/)).toHaveAttribute('aria-expanded', 'false');
    await user.type(search(), 'tangga');
    act(() => store.receive(outageOf(102, 'ESC-C1', 'in_service')));
    expect(search()).toHaveValue('tangga');
    expect(search()).toHaveFocus();
    expect(status()).toBe('7 ditemukan');
  });

  it('a link opens the group of its row, clears the search and focuses the row; closing the group drops the link', async () => {
    const user = userEvent.setup();
    setup();
    await user.type(search(), 'lift');
    go('#facilities/ESC-P2');
    const row = screen.getByRole('row', { current: true });
    expect(row).toHaveAttribute('id', 'facilities/ESC-P2');
    expect(row).toHaveFocus();
    expect(search()).toHaveValue('');
    expect(screen.getByRole('link', { name: 'Lihat di 3D: Eskalator 2, peron (tab 3D)' })).toBeTruthy();
    await user.click(group(/^Eskalator/));
    expect(document.getElementById('facilities/ESC-P2')).toBeNull();
    await waitFor(() => expect(location.hash).toBe('#facilities'));
    go('#facilities/ESC-P2');
    expect(screen.getByRole('row', { current: true })).toHaveFocus();
  });

  it('the focus stays with a facility that moves to the top block and back', () => {
    const store = setup();
    go('#facilities/ESC-P2');
    act(() => store.receive(outageOf(101, 'ESC-P2')));
    expect(lines()[1]).toBe('ESC-P2');
    expect(screen.getByRole('row', { current: true })).toHaveFocus();
    const link = screen.getByRole('link', { name: /^Lihat di 3D/ });
    link.focus();
    act(() => store.receive(outageOf(102, 'ESC-P2', 'in_service')));
    expect(lines()[0]).toBe('# Eskalator 6/6 beroperasi');
    expect(link).toHaveFocus();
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
    const facility = ['Lihat di 3D: Eskalator 2, peron (tab 3D)', 'http://viewer.test/?focus=ESC-P2&replay=off&theme=system&lang=id', 'mrt3d-viewer'];
    expect(links()).toEqual([facility]);
    const train: Train = { id: 'TS-07', state: 'boarding', track: 1, load: 0.4, delay_s: 180, position_m: 0, scheduled_departure: '07:14:10' };
    act(() => store.receive(makeDelta(102, { trains: [train] })));
    expect(links()).toEqual([['Lihat di 3D: TS-07 (tab 3D)', 'http://viewer.test/?focus=TS-07&replay=off&theme=system&lang=id', 'mrt3d-viewer'], facility]);
    act(() => store.receive(makeDelta(103, { trains_removed: ['TS-07'] })));
    expect(links()).toEqual([facility]);
  });

  it('the row an alert leads to offers the 3D view too, and only that row', () => {
    setup();
    go('#facilities/ESC-P2');
    const link = screen.getByRole('link', { name: 'Lihat di 3D: Eskalator 2, peron (tab 3D)' });
    expect(link).toHaveAttribute('href', 'http://viewer.test/?focus=ESC-P2&replay=off&theme=system&lang=id');
    expect(link.closest('tr')!.previousElementSibling).toHaveAttribute('aria-current', 'true');
    go('');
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

  it('announces a new alert once, outside the list, to "Bacakan" too, and survives an unknown facility id', () => {
    const store = setup();
    act(() => store.receive(makeDelta(101, { alerts: [mk({ id: 'alr-0007', key: 'alert.facility_out_of_service', params: { facility_id: 'XYZ-9' } })] })));
    expect(screen.getByText('Peringatan: XYZ-9 tidak beroperasi')).toHaveAttribute('role', 'status');
    expect(say).toHaveBeenLastCalledWith('Peringatan: XYZ-9 tidak beroperasi');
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

describe('toasts', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const crowded = mk({ id: 'alr-0004', key: 'alert.platform_crowded', params: { track: '1' } });
  const late = (over: Partial<Alert> = {}) =>
    mk({ id: 'alr-0006', key: 'alert.train_delayed', params: { train_id: 'TS-07', delay_minutes: '3' }, subject: { kind: 'train', id: 'TS-07' }, raised_at: '07:21:00', ...over });
  const toasts = () => [...document.querySelectorAll<HTMLElement>('.toast')];
  const texts = () => toasts().map((el) => el.querySelector('.alert-text')!.textContent);
  const OUTAGE = 'Eskalator 2, peron tidak beroperasi';
  const LATE = 'TS-07 terlambat 3 menit';
  const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
  const close = (name: string) => act(() => screen.getByRole('button', { name: `Tutup pesan: ${name}` }).click());

  it.each(['warning', 'critical'] as const)('a %s stays until its alert is cleared; what was there on joining has none', (severity) => {
    const store = setup();
    expect(toasts()).toHaveLength(0);
    act(() => store.receive(makeDelta(101, { alerts: [outage({ severity })] })));
    expect(texts()).toEqual([OUTAGE]);
    expect(within(toasts()[0]!).getByRole('link')).toHaveAttribute('href', '#facilities/ESC-P2');
    wait(60_000);
    expect(texts()).toEqual([OUTAGE]);
    act(() => store.receive(makeDelta(102, { alerts: [outage({ severity, cleared_at: '07:21:00' })] })));
    expect(toasts()).toHaveLength(0);
  });

  it('an info closes after six seconds, each on its own time, and not under the keyboard', () => {
    const store = setup();
    act(() => store.receive(makeDelta(101, { alerts: [outage({ severity: 'info' })] })));
    wait(4000);
    act(() => store.receive(makeDelta(102, { alerts: [late({ severity: 'info' })] })));
    wait(1999);
    expect(texts()).toEqual([LATE, OUTAGE]);
    wait(1);
    expect(texts()).toEqual([LATE]);
    within(toasts()[0]!).getByRole('link').focus();
    wait(10_000);
    expect(texts()).toEqual([LATE]);
  });

  it('stacks newest first with a critical on top', () => {
    const store = setup();
    act(() => store.receive(makeDelta(101, { alerts: [outage({ severity: 'critical' })] })));
    act(() => store.receive(makeDelta(102, { alerts: [late()] })));
    act(() => store.receive(makeDelta(103, { alerts: [mk({ id: 'alr-0007', key: 'alert.platform_crowded', params: { track: '2' } })] })));
    expect(texts()).toEqual([OUTAGE, 'Peron jalur 2 padat', LATE]);
  });

  it('a closed toast does not come back for the same alert, also not with a new snapshot', () => {
    const store = setup();
    act(() => store.receive(makeDelta(101, { alerts: [outage(), late()] })));
    close(OUTAGE);
    expect(texts()).toEqual([LATE]);
    act(() => store.receive(makeDelta(102, { alerts: [outage()] })));
    act(() => store.setConnection('disconnected'));
    act(() => store.receive(makeSnapshot(200, { alerts: [crowded, outage(), late()] })));
    expect(texts()).toEqual([LATE]);
    act(() => store.receive(makeDelta(201, { alerts: [outage({ id: 'alr-0009', raised_at: '07:30:00' })] })));
    expect(texts()).toEqual([OUTAGE, LATE]);
  });

  it('after a reconnect the toasts are those of the alerts that are still active, once each', () => {
    const store = setup();
    act(() => store.receive(makeDelta(101, { alerts: [outage(), late()] })));
    act(() => store.setConnection('disconnected'));
    expect(toasts()).toHaveLength(2);
    act(() => store.receive(makeSnapshot(200, { alerts: [crowded, late(), mk({ id: 'alr-0008', key: 'alert.platform_crowded', params: { track: '2' } })] })));
    expect(texts()).toEqual(['Peron jalur 2 padat', LATE]);
  });

  it('a jump, a reset or the recording starting again takes the toasts along; the same alert raised again is news', () => {
    const store = setup();
    act(() => store.receive(makeDelta(101, { sim_time: '07:20:00', alerts: [outage()] })));
    act(() => store.receive(makeDelta(102, { sim_time: '14:00:00', clock: { day_type: 'weekday', multiplier: 1, paused: false, seed: 42 }, alerts: [outage({ cleared_at: '14:00:00' })] })));
    expect(toasts()).toHaveLength(0);
    act(() => store.receive(makeSnapshot(1, { sim_time: '07:00:00' })));
    expect(toasts()).toHaveLength(0);
    act(() => store.receive(makeDelta(2, { sim_time: '07:20:00', alerts: [outage()] })));
    expect(texts()).toEqual([OUTAGE]);
    close(OUTAGE);
    act(() => store.receive(makeSnapshot(1, { sim_time: '07:00:00' })));
    act(() => store.receive(makeDelta(2, { sim_time: '07:20:00', alerts: [outage()] })));
    expect(texts()).toEqual([OUTAGE]);
  });

  it('says a critical as an alert and anything else as a status', () => {
    const store = setup();
    act(() => store.receive(makeDelta(101, { alerts: [outage({ severity: 'critical' })] })));
    expect(screen.getByRole('alert')).toHaveTextContent(`Kritis: ${OUTAGE}`);
    expect(screen.queryByText(`Kritis: ${OUTAGE}`, { selector: '[role=status]' })).toBeNull();
    act(() => store.receive(makeDelta(102, { alerts: [late()] })));
    expect(screen.getByText(`Peringatan: ${LATE}`)).toHaveAttribute('role', 'status');
    expect(screen.getByRole('alert')).toBeEmptyDOMElement();
  });

  it('an open toast follows the language', () => {
    const store = setup('id', undefined, <LanguageMenu />);
    act(() => store.receive(makeDelta(101, { alerts: [outage()] })));
    act(() => screen.getByRole('button', { name: /Bahasa Indonesia/ }).click());
    act(() => screen.getByRole('menuitemradio', { name: 'English' }).click());
    expect(texts()).toEqual(['Escalator 2, platform out of service']);
  });
});

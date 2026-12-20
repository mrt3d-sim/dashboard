import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiClient, ControlOutcome } from '../api/client';
import { AppContextProvider, type AppContextValue } from '../AppContext';
import { readConfig } from '../config';
import id from '../i18n/id.json';
import { I18nProvider } from '../i18n/I18nProvider';
import type { Clock, FacilityId, Incident, Train } from '../contracts/types';
import type { SessionView } from '../session/useSession';
import { createPlayer } from '../source/recording';
import { createStationStore } from '../state/store';
import { StoreProvider } from '../state/StoreProvider';
import { makeApp, makeSession, OPERATOR } from '../testApp';
import { makeDelta, makeSnapshot } from '../state/testMessages';
import { CONFIRM_GAP_MS } from './Confirm';
import { ControlsPanel } from './ControlsPanel';
import { delayTarget } from './delayTarget';
import { IncidentControls } from './IncidentControls';
import { TimeControls } from './TimeControls';
import { ControlsProvider } from './useControl';

const ACK: ControlOutcome = { kind: 'ack', result: { status: 'ok' } as never };

function fakeClient(outcome: ControlOutcome | Promise<ControlOutcome> = ACK) {
  return {
    setSpeed: vi.fn(() => Promise.resolve(outcome)),
    pause: vi.fn(() => Promise.resolve(outcome)),
    resume: vi.fn(() => Promise.resolve(outcome)),
    jump: vi.fn(() => Promise.resolve(outcome)),
    setDayType: vi.fn(() => Promise.resolve(outcome)),
    returnToRealtime: vi.fn(() => Promise.resolve(outcome)),
    injectIncident: vi.fn(() => Promise.resolve(outcome)),
    clearIncident: vi.fn(() => Promise.resolve(outcome)),
  } satisfies ApiClient;
}

const train = (tid: string, state: Train['state'], scheduled_departure: string): Train => ({ id: tid, state, track: 1, load: 0.4, delay_s: 0, position_m: 0, scheduled_departure });

function setup(opts: { client?: ReturnType<typeof fakeClient>; app?: Partial<AppContextValue>; paused?: boolean; mode?: Clock['mode']; trains?: Train[]; down?: FacilityId; incidents?: Incident[] } = {}) {
  const client = opts.client ?? fakeClient();
  const store = createStationStore();
  store.receive(
    makeSnapshot(100, {
      clock: { day_type: 'weekday', multiplier: 10, paused: opts.paused ?? false, seed: 1, ...(opts.mode ? { mode: opts.mode } : {}) },
      trains: opts.trains ?? [],
      facilities: opts.down ? [{ id: opts.down, status: 'out_of_service' }] : [],
      incidents: opts.incidents ?? [],
    }),
  );
  const user = userEvent.setup();
  render(
    <I18nProvider initialLang="id">
      <StoreProvider store={store}>
        <AppContextProvider value={makeApp({ client, ...opts.app })}>
          <ControlsProvider>
            <TimeControls />
            <IncidentControls />
          </ControlsProvider>
        </AppContextProvider>
      </StoreProvider>
    </I18nProvider>,
  );
  return { client, user, store };
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.useRealTimers());

describe('TimeControls', () => {
  it('speed pill selects current multiplier and calls setSpeed', async () => {
    const { client, user } = setup();
    const group = screen.getByRole('radiogroup', { name: id['control.speed'] });
    expect(group).toBeTruthy();
    expect(screen.getByRole('radio', { name: '10×' }).getAttribute('aria-checked')).toBe('true');
    await user.click(screen.getByRole('radio', { name: '60×' }));
    expect(client.setSpeed).toHaveBeenCalledWith(60);
  });

  it('pause when running, resume when paused', async () => {
    const a = setup();
    await a.user.click(screen.getByRole('button', { name: id['control.pause'] }));
    expect(a.client.pause).toHaveBeenCalledTimes(1);
    expect(a.client.resume).not.toHaveBeenCalled();
  });

  it('resume when paused', async () => {
    const { client, user } = setup({ paused: true });
    await user.click(screen.getByRole('button', { name: id['control.resume'] }));
    expect(client.resume).toHaveBeenCalledTimes(1);
  });

  it('jump sends HH:MM:00', async () => {
    const { client, user } = setup();
    const input = screen.getByLabelText(id['control.jump']) as HTMLInputElement;
    expect(input.value).toBe('07:00');
    await user.clear(input);
    await user.type(input, '07:30');
    await user.click(screen.getByRole('button', { name: id['control.jump.apply'] }));
    expect(client.jump).toHaveBeenCalledWith('07:30:00');
  });

  it('jump field follows sim time until the user edits it, then again after jumping', async () => {
    const { client, user, store } = setup();
    const input = screen.getByLabelText(id['control.jump']) as HTMLInputElement;
    act(() => store.receive(makeDelta(101, { sim_time: '07:05:30' })));
    expect(input.value).toBe('07:05');
    await user.clear(input);
    await user.type(input, '08:15');
    act(() => store.receive(makeDelta(102, { sim_time: '07:06:00' })));
    expect(input.value).toBe('08:15');
    await user.click(screen.getByRole('button', { name: id['control.jump.apply'] }));
    expect(client.jump).toHaveBeenCalledWith('08:15:00');
    act(() => store.receive(makeDelta(103, { sim_time: '08:15:00' })));
    expect(input.value).toBe('08:15');
    act(() => store.receive(makeDelta(104, { sim_time: '08:16:10' })));
    expect(input.value).toBe('08:16');
  });

  it('a time before service opens is refused in the field; a refused jump keeps the time', async () => {
    const { client, user } = setup({ client: fakeClient({ kind: 'timeout' }) });
    const input = screen.getByLabelText(id['control.jump']);
    fireEvent.change(input, { target: { value: '03:00' } });
    expect(input).toBeInvalid();
    expect(input).toHaveAccessibleDescription('Isi jam dari 05.00 sampai 23.59.');
    await user.click(screen.getByRole('button', { name: id['control.jump.apply'] }));
    expect(client.jump).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: '09:30' } });
    fireEvent.submit(input.closest('form')!);
    expect(await screen.findByText(id['control.timeout'])).toBeTruthy();
    expect(client.jump).toHaveBeenCalledWith('09:30:00');
    expect(input).toHaveValue('09:30');
  });

  it('opens on the first service time while the station is closed, and counts what a rebuild would clear', () => {
    const { store } = setup({ incidents: [{ id: 'i1', type: 'facility_out_of_service', facility_id: 'ESC-P2', started_at: '07:00:00' }] });
    expect(screen.getByText('Insiden aktif sekarang: 1.')).toBeTruthy();
    act(() => store.receive(makeSnapshot(200, { sim_time: '01:30:00' })));
    expect(screen.getByLabelText(id['control.jump'])).toHaveValue('05:00');
    expect(screen.getByLabelText(id['control.jump'])).toBeValid();
  });

  it('day type radiogroup', async () => {
    const { client, user } = setup();
    expect(screen.getByRole('radio', { name: id['daytype.weekday'] }).getAttribute('aria-checked')).toBe('true');
    await user.click(screen.getByRole('radio', { name: id['daytype.weekend_holiday'] }));
    expect(client.setDayType).toHaveBeenCalledWith('weekend_holiday');
  });

  it('keyboard: tab reaches speed group, arrows move focus, Enter sends the choice once', async () => {
    const { client, user } = setup();
    const checked = screen.getByRole('radio', { name: '10×' });
    for (let i = 0; i < 2; i++) await user.tab();
    expect(document.activeElement).toBe(checked);
    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: '60×' }));
    expect(client.setSpeed).not.toHaveBeenCalled();
    await user.keyboard('{Enter}');
    expect(client.setSpeed.mock.calls).toEqual([[60]]);
  });
});

describe('IncidentControls', () => {
  it('inject facility defaults to ESC-P2', async () => {
    const { client, user } = setup();
    const select = screen.getByRole('combobox', { name: id['control.facility.select'] });
    expect(select).toHaveTextContent('Eskalator 2, peron');
    await user.click(select);
    const offered = screen.getAllByRole('group').map((g) => [g.querySelector('.menu-group-label')!.textContent, within(g).getAllByRole('option').length]);
    expect(offered).toEqual([['Concourse', 12], ['Peron', 8]]);
    await user.click(screen.getByRole('option', { name: 'Eskalator 2, peron', selected: true }));
    await user.click(screen.getByRole('button', { name: id['control.incident.facility'] }));
    expect(client.injectIncident).toHaveBeenCalledWith({ type: 'facility_out_of_service', facility_id: 'ESC-P2' });
  });

  it('Enter on inject triggers it', async () => {
    const { client, user } = setup();
    screen.getByRole('button', { name: id['control.incident.facility'] }).focus();
    await user.keyboard('{Enter}');
    expect(client.injectIncident).toHaveBeenCalledTimes(1);
  });

  it('sends the minutes; outside 1 to 60 it says so and sends nothing', async () => {
    const { client, user } = setup();
    const btn = screen.getByRole('button', { name: id['control.incident.delay'] });
    await user.click(btn);
    expect(client.injectIncident).toHaveBeenLastCalledWith({ type: 'train_delay', delay_minutes: 3 });
    const input = screen.getByLabelText(id['control.minutes']);
    for (const bad of ['99', '0', '2.5', '']) {
      await user.clear(input);
      if (bad) await user.type(input, bad);
      expect(input).toBeInvalid();
      expect(btn).toHaveAccessibleDescription('Isi 1 sampai 60 menit, bilangan bulat.');
      await user.click(btn);
    }
    expect(client.injectIncident).toHaveBeenCalledTimes(1);
  });

  it('names the train the delay will hit: the first whose doors have not closed', () => {
    setup({ trains: [train('TS-14', 'approaching', '07:14:00'), train('TS-11', 'doors_closed', '07:01:00'), train('TS-12', 'boarding', '07:08:10')] });
    const btn = screen.getByRole('button', { name: 'Tunda TS-12' });
    expect(btn).toHaveAccessibleDescription('TS-12, jalur 1, jadwal berangkat 07.08.10');
  });

  it.each([
    ['approaching', true], ['arriving', true], ['doors_open', true], ['boarding', true],
    ['doors_closed', false], ['departing', false], ['departed', false],
  ] as const)('delay target: a train in %s counts: %s', (state, counts) => {
    expect(delayTarget(makeSnapshot(1, { trains: [train('TS-1', state, '07:00:00')] }))?.id ?? null).toBe(counts ? 'TS-1' : null);
  });

  it('refuses what is already under way, with the reason', async () => {
    const { client, user, store } = setup({
      down: 'ESC-P2',
      trains: [train('TS-12', 'boarding', '07:08:10')],
      incidents: [{ id: 'i1', type: 'train_delay', train_id: 'TS-12', delay_minutes: 3, started_at: '07:00:00' }],
    });
    const select = screen.getByRole('combobox');
    // It opens on one that still works; an out-of-service one can be what was just picked.
    expect(select).toHaveTextContent('Eskalator 1, concourse');
    await user.click(select);
    await user.click(screen.getByRole('option', { name: 'Eskalator 2, concourse' }));
    act(() => store.receive(makeDelta(101, { facilities: [{ id: 'ESC-C2', status: 'out_of_service' }] })));
    const out = screen.getByRole('button', { name: id['control.incident.facility'] });
    expect(out).toHaveAccessibleDescription(/^Eskalator 2, concourse sudah tidak beroperasi/);
    const late = screen.getByRole('button', { name: 'Tunda TS-12' });
    expect(late).toHaveAccessibleDescription(/^TS-12 sudah ditunda/);
    await user.click(out);
    await user.click(late);
    expect(client.injectIncident).not.toHaveBeenCalled();
  });
});

describe('result display', () => {
  it('ack shows Diterima and disappears after 4000 ms', async () => {
    vi.useFakeTimers();
    setup();
    await act(async () => {
      fireEvent.click(screen.getByRole('radio', { name: '60×' }));
    });
    expect(screen.getByText(id['control.ack'])).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(3999);
    });
    expect(screen.getByText(id['control.ack'])).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(2);
    });
    expect(screen.queryByText(id['control.ack'])).toBeNull();
  });

  it('reject shows reason text', async () => {
    const { user } = setup({ client: fakeClient({ kind: 'reject', reason: 'incident_already_active', status: 409 }) });
    await user.click(screen.getByRole('button', { name: id['control.incident.facility'] }));
    expect(await screen.findByText(id['reason.incident_already_active'])).toBeTruthy();
  });

  it('timeout and unreachable', async () => {
    const t = setup({ client: fakeClient({ kind: 'timeout' }) });
    await t.user.click(screen.getByRole('radio', { name: '60×' }));
    expect(await screen.findByText('Tidak ada respons dari simulator')).toBeTruthy();
  });

  it('unreachable', async () => {
    const t = setup({ client: fakeClient({ kind: 'unreachable' }) });
    await t.user.click(screen.getByRole('radio', { name: '60×' }));
    expect(await screen.findByText(id['control.unreachable'])).toBeTruthy();
  });

  it('a pause result does not overwrite an inject result', async () => {
    const { user } = setup({ client: fakeClient({ kind: 'reject', reason: 'internal_error', status: 500 }) });
    await user.click(screen.getByRole('button', { name: id['control.incident.facility'] }));
    await user.click(screen.getByRole('button', { name: id['control.pause'] }));
    expect(screen.getAllByText(id['reason.internal_error'])).toHaveLength(2);
  });
});

describe('pending', () => {
  it('marks buttons aria-disabled while pending and ignores a second click', async () => {
    let resolve!: (o: ControlOutcome) => void;
    const client = fakeClient();
    client.injectIncident.mockImplementation(() => new Promise<ControlOutcome>((r) => (resolve = r)));
    const { user } = setup({ client });
    const btn = screen.getByRole('button', { name: id['control.incident.facility'] });
    await user.click(btn);
    await user.click(btn);
    expect(client.injectIncident).toHaveBeenCalledTimes(1);
    expect(btn.getAttribute('aria-disabled')).toBe('true');
    expect(btn.hasAttribute('disabled')).toBe(false);
    await act(async () => resolve(ACK));
    expect(btn.getAttribute('aria-disabled')).toBeNull();
  });

  it('keeps keyboard focus on the activated button after the command resolves', async () => {
    let resolve!: (o: ControlOutcome) => void;
    const client = fakeClient();
    client.pause.mockImplementation(() => new Promise<ControlOutcome>((r) => (resolve = r)));
    const { user } = setup({ client });
    const btn = screen.getByRole('button', { name: id['control.pause'] });
    btn.focus();
    await user.keyboard('{Enter}');
    expect(document.activeElement).toBe(btn);
    await act(async () => resolve(ACK));
    expect(document.activeElement).toBe(btn);
  });
});

describe('failures', () => {
  it('name the command and stay until closed', async () => {
    vi.useFakeTimers();
    setup({ client: fakeClient({ kind: 'timeout' }) });
    await act(async () => {
      fireEvent.click(screen.getByRole('radio', { name: '60×' }));
    });
    act(() => void vi.advanceTimersByTime(60_000));
    expect(screen.getByText(id['control.timeout']).closest('p')).toHaveTextContent('Kecepatan 60×');
    fireEvent.click(screen.getByRole('button', { name: id['control.dismiss'] }));
    expect(screen.queryByText(id['control.timeout'])).toBeNull();
  });

  it('closing or retrying hands the keyboard back to the control that sent the command', async () => {
    const client = fakeClient({ kind: 'unreachable' });
    const { user } = setup({ client });
    const pause = screen.getByRole('button', { name: id['control.pause'] });
    await user.click(pause);
    await user.click(await screen.findByRole('button', { name: id['control.dismiss'] }));
    expect(pause).toHaveFocus();
    await user.click(pause);
    client.pause.mockResolvedValueOnce(ACK);
    await user.click(await screen.findByRole('button', { name: id['control.retry'] }));
    expect(await screen.findByText(id['control.ack'])).toBeTruthy();
    expect(pause).toHaveFocus();
  });

  it('retry sends the same command again and the new result replaces the old', async () => {
    const client = fakeClient();
    client.setSpeed.mockResolvedValueOnce({ kind: 'unreachable' });
    const { user } = setup({ client });
    await user.click(screen.getByRole('radio', { name: '60×' }));
    await user.click(await screen.findByRole('button', { name: id['control.retry'] }));
    expect(client.setSpeed.mock.calls).toEqual([[60], [60]]);
    expect(await screen.findByText(id['control.ack'])).toBeTruthy();
    expect(screen.queryByText(id['control.unreachable'])).toBeNull();
  });

  it('a refusal for a reason offers no retry', async () => {
    const { user } = setup({ client: fakeClient({ kind: 'reject', reason: 'time_out_of_range', status: 422 }) });
    await user.click(screen.getByRole('button', { name: id['control.jump.apply'] }));
    expect(await screen.findByText(id['reason.time_out_of_range'])).toBeTruthy();
    expect(screen.queryByRole('button', { name: id['control.retry'] })).toBeNull();
  });
});

describe('too many controls (API-17)', () => {
  it('says so, keeps what was typed and who is signed in, and sends again only when asked', async () => {
    const end = vi.fn();
    const reload = vi.fn();
    const { client, user } = setup({ client: fakeClient({ kind: 'reject', reason: 'rate_limited', status: 429 }), app: { session: makeSession({ end, reload }) } });
    const jump = screen.getByLabelText(id['control.jump']);
    const minutes = screen.getByLabelText(id['control.minutes']);
    fireEvent.change(jump, { target: { value: '09:30' } });
    fireEvent.change(minutes, { target: { value: '7' } });
    await user.click(screen.getByRole('button', { name: id['control.jump.apply'] }));
    await user.click(screen.getByRole('button', { name: id['control.incident.delay'] }));
    expect(screen.getAllByText('Terlalu banyak permintaan. Coba lagi sebentar lagi.')).toHaveLength(2);
    expect(jump).toHaveValue('09:30');
    expect(minutes).toHaveValue(7);
    expect([client.jump.mock.calls.length, client.injectIncident.mock.calls.length]).toEqual([1, 1]);
    expect([end.mock.calls.length, reload.mock.calls.length]).toEqual([0, 0]);
    await user.click(screen.getAllByRole('button', { name: id['control.retry'] })[0]!);
    expect(client.jump.mock.calls).toEqual([['09:30:00'], ['09:30:00']]);
  });
});

describe('while disconnected', () => {
  it('every control is off, the error stays, its retry is off, and all come back', async () => {
    const { user, store } = setup({ client: fakeClient({ kind: 'unreachable' }) });
    await user.click(screen.getByRole('radio', { name: '60×' }));
    act(() => store.setConnection('disconnected'));
    expect(screen.getByText(id['control.unreachable'])).toBeTruthy();
    expect(screen.getByRole('button', { name: id['control.retry'] })).toBeDisabled();
    for (const name of [id['control.pause'], id['control.jump.apply'], id['control.realtime'], id['control.incident.facility'], id['control.incident.delay']]) {
      expect(screen.getByRole('button', { name })).toBeDisabled();
    }
    for (const el of screen.getAllByRole('radio')) expect(el).toBeDisabled();
    act(() => store.setConnection('connected'));
    expect(screen.getByRole('button', { name: id['control.pause'] })).toBeEnabled();
  });
});

describe('return to real time', () => {
  const button = () => screen.getByRole('button', { name: id['control.realtime'] });

  it('calls the api outside real time, also while paused, and shows the result beside the button', async () => {
    const { client, user } = setup({ mode: 'simulated', paused: true });
    expect(button()).not.toHaveAttribute('aria-disabled');
    expect(button()).toHaveAccessibleDescription(id['control.rebuild.effect']);
    await user.click(button());
    expect(client.returnToRealtime).toHaveBeenCalledTimes(1);
    expect(screen.getByText(id['control.ack']).closest('p')).toHaveTextContent(id['control.realtime']);
  });

  it.each([
    [{ kind: 'reject', reason: 'internal_error', status: 500 }, id['reason.internal_error']],
    [{ kind: 'timeout' }, id['control.timeout']],
  ] as [ControlOutcome, string][])('shows %o in words', async (outcome, words) => {
    const { user } = setup({ mode: 'simulated', client: fakeClient(outcome) });
    await user.click(button());
    expect(screen.getByText(words).closest('p')).toHaveTextContent(id['control.realtime']);
  });

  it('is off in real time with the reason, but keeps the focus', async () => {
    const { client, user, store } = setup({ mode: 'simulated' });
    await user.click(button());
    act(() => store.receive(makeDelta(101, { clock: { day_type: 'weekday', multiplier: 1, paused: false, seed: 1, mode: 'realtime' } })));
    expect(button()).toHaveFocus();
    expect(button()).toHaveAttribute('aria-disabled', 'true');
    await user.click(button());
    expect(client.returnToRealtime).toHaveBeenCalledTimes(1);
  });

  it('names the reason in real time', () => {
    setup({ mode: 'realtime' });
    expect(button()).toHaveAccessibleDescription(id['control.realtime.already']);
  });

  it('resuming a paused demo run stays simulated: only resume is sent', async () => {
    const { client, user } = setup({ mode: 'simulated', paused: true });
    await user.click(screen.getByRole('button', { name: id['control.resume'] }));
    expect(client.resume).toHaveBeenCalledTimes(1);
    expect(client.returnToRealtime).not.toHaveBeenCalled();
  });
});

describe('second press while an incident is active (decision 115)', () => {
  const outage: Incident = { id: 'i1', type: 'facility_out_of_service', facility_id: 'ESC-P2', started_at: '07:00:00' };
  const other: Incident = { id: 'i2', type: 'facility_out_of_service', facility_id: 'LFT-1', started_at: '07:00:01' };
  const confirm = id['control.confirm'];
  const btn = (name: string) => screen.getByRole('button', { name });
  const note = () => Array.from(document.querySelectorAll('.confirm-note')).map((n) => n.textContent).join('');
  const later = () => vi.advanceTimersByTime(CONFIRM_GAP_MS);

  beforeEach(() => void vi.useFakeTimers({ toFake: ['performance'] }));

  const CASES = [
    ['jump', id['control.jump.apply'], 'button', 'Lompat ke waktu 07.00', ['07:00:00']],
    ['returnToRealtime', id['control.realtime'], 'button', 'Kembali ke waktu nyata', []],
    ['setDayType', id['daytype.weekend_holiday'], 'radio', 'Jenis hari Akhir pekan/libur', ['weekend_holiday']],
  ] as const;

  it.each(CASES)('%s: the first press asks in the same button, the second sends once', async (method, label, role, action, args) => {
    const { client, user } = setup({ mode: 'simulated', incidents: [outage] });
    const control = screen.getByRole(role, { name: label });
    await user.click(control);
    expect(client[method]).not.toHaveBeenCalled();
    expect(control).toHaveAccessibleName(`${confirm}: ${label}`);
    expect(note()).toBe(`${confirm}: ${action} akan menghapus insiden aktif. Esc untuk batal.`);
    expect(screen.getAllByRole('status').some((s) => s.textContent === note())).toBe(true);
    later();
    await user.click(control);
    expect(client[method].mock.calls).toEqual([args]);
    expect(control).toHaveAccessibleName(label);
    expect(note()).toBe('');
  });

  it.each(CASES)('%s: acts at once without an incident, also beside a crowded platform', async (method, label, role) => {
    const { client, user, store } = setup({ mode: 'simulated' });
    act(() => void store.receive(makeDelta(101, { alerts: [{ id: 'a1', key: 'alert.platform_crowded', params: { track: '1' }, severity: 'warning', raised_at: '07:00:00', subject: { kind: 'platform', id: '1' } }] })));
    await user.click(screen.getByRole(role, { name: label }));
    expect(client[method]).toHaveBeenCalledTimes(1);
  });

  it('pause and speed never ask', async () => {
    const { client, user } = setup({ incidents: [outage] });
    await user.click(btn(id['control.pause']));
    await user.click(screen.getByRole('radio', { name: '60×' }));
    expect(client.pause).toHaveBeenCalledTimes(1);
    expect(client.setSpeed).toHaveBeenCalledTimes(1);
  });

  it('a double click, however often repeated, does not confirm', async () => {
    const { client, user } = setup({ incidents: [outage] });
    await user.dblClick(btn(id['control.jump.apply']));
    vi.advanceTimersByTime(CONFIRM_GAP_MS - 1);
    await user.click(btn(`${confirm}: ${id['control.jump.apply']}`));
    expect(client.jump).not.toHaveBeenCalled();
    later();
    await user.click(btn(`${confirm}: ${id['control.jump.apply']}`));
    expect(client.jump).toHaveBeenCalledTimes(1);
  });

  it('keyboard: Enter asks and confirms, held down it does not; Esc calls it off and keeps the focus', async () => {
    const { client, user } = setup({ mode: 'simulated', incidents: [outage] });
    const back = btn(id['control.realtime']);
    back.focus();
    await user.keyboard('{Enter}');
    later();
    // Held: the browser presses the button again unless the key event is cancelled.
    expect(fireEvent.keyDown(back, { key: 'Enter', repeat: true })).toBe(false);
    await user.keyboard('{Escape}');
    expect(back).toHaveAccessibleName(id['control.realtime']);
    expect(back).toHaveFocus();
    expect(note()).toBe('');
    later();
    await user.keyboard('{Enter}');
    expect(client.returnToRealtime).not.toHaveBeenCalled();
    later();
    await user.keyboard('{Enter}');
    expect(client.returnToRealtime).toHaveBeenCalledTimes(1);
  });

  it('keyboard: Enter in the time field asks and confirms too', async () => {
    const { client, user } = setup({ incidents: [outage] });
    const field = screen.getByLabelText(id['control.jump']);
    field.focus();
    await user.keyboard('{Enter}');
    expect(client.jump).not.toHaveBeenCalled();
    later();
    await user.keyboard('{Enter}');
    expect(client.jump).toHaveBeenCalledTimes(1);
  });

  it('another control, pressed or focused, calls it off', async () => {
    const { client, user } = setup({ mode: 'simulated', incidents: [outage] });
    await user.click(btn(id['control.realtime']));
    later();
    await user.click(btn(id['control.jump.apply']));
    expect(btn(id['control.realtime'])).toBeTruthy();
    expect(note()).toContain('Lompat ke waktu');
    await user.tab();
    expect(note()).toBe('');
    later();
    await user.click(btn(id['control.jump.apply']));
    expect(client.jump).not.toHaveBeenCalled();
    expect(client.returnToRealtime).not.toHaveBeenCalled();
  });

  it('a changed time calls it off; the running clock does not change the time it named', async () => {
    const { client, user, store } = setup({ incidents: [outage] });
    const field = screen.getByLabelText(id['control.jump']);
    await user.click(btn(id['control.jump.apply']));
    act(() => void store.receive(makeDelta(101, { sim_time: '07:03:00' })));
    expect(field).toHaveValue('07:00');
    expect(note()).toContain('07.00');
    fireEvent.change(field, { target: { value: '08:15' } });
    expect(note()).toBe('');
    later();
    await user.click(btn(id['control.jump.apply']));
    expect(client.jump).not.toHaveBeenCalled();
    expect(note()).toContain('08.15');
    later();
    await user.click(btn(`${confirm}: ${id['control.jump.apply']}`));
    expect(client.jump.mock.calls).toEqual([['08:15:00']]);
  });

  it('the incident ending between the presses: the next press acts at once', async () => {
    const { client, user, store } = setup({ incidents: [outage] });
    await user.click(btn(id['control.jump.apply']));
    act(() => void store.receive(makeDelta(101, { incidents: [{ ...outage, cleared_at: '07:00:01' }] })));
    expect(note()).toBe('');
    await user.click(btn(id['control.jump.apply']));
    expect(client.jump).toHaveBeenCalledTimes(1);
  });

  it('a new incident between the presses asks again; one of two ending does not', async () => {
    const { client, user, store } = setup({ incidents: [outage] });
    await user.click(btn(id['control.jump.apply']));
    later();
    act(() => void store.receive(makeDelta(101, { incidents: [other] })));
    expect(note()).toBe('');
    await user.click(btn(id['control.jump.apply']));
    expect(client.jump).not.toHaveBeenCalled();
    later();
    act(() => void store.receive(makeDelta(102, { incidents: [{ ...outage, cleared_at: '07:00:02' }] })));
    await user.click(btn(`${confirm}: ${id['control.jump.apply']}`));
    expect(client.jump).toHaveBeenCalledTimes(1);
  });

  it('a lost connection calls it off for good', async () => {
    const { client, user, store } = setup({ incidents: [outage] });
    await user.click(btn(id['control.jump.apply']));
    later();
    act(() => store.setConnection('disconnected'));
    expect(btn(id['control.jump.apply'])).toBeDisabled();
    expect(note()).toBe('');
    act(() => store.setConnection('connected'));
    await user.click(btn(id['control.jump.apply']));
    expect(client.jump).not.toHaveBeenCalled();
    expect(note()).not.toBe('');
  });

  it('"Coba lagi" does not skip it: gone for a failed jump while an incident is active, still there for a failed speed', async () => {
    const { client, user, store } = setup({ client: fakeClient({ kind: 'timeout' }) });
    const retry = () => screen.queryByRole('button', { name: id['control.retry'] });
    await user.click(btn(id['control.jump.apply']));
    await screen.findByText(id['control.timeout']);
    expect(retry()).not.toBeNull();
    act(() => void store.receive(makeDelta(101, { incidents: [outage] })));
    expect(retry()).toBeNull();
    expect(screen.getByText(id['control.timeout'])).toBeTruthy();
    expect(client.jump).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('radio', { name: '60×' }));
    await screen.findByText(id['control.timeout']);
    expect(retry()).not.toBeNull();
  });
});

describe('a recording the api replays', () => {
  it('turns every control off, like mock mode', () => {
    setup({ mode: 'recording' });
    for (const el of [...screen.getAllByRole('button'), ...screen.getAllByRole('radio')]) expect(el).toBeDisabled();
  });
});

describe('who may control (DASH-17)', () => {
  function panel(session: Partial<SessionView>, over: Partial<AppContextValue> = {}, body = <ControlsPanel />) {
    const store = createStationStore();
    store.receive(makeSnapshot(1));
    store.setConnection('connected');
    const tree = (s: Partial<SessionView>) => (
      <I18nProvider initialLang="id">
        <StoreProvider store={store}>
          <AppContextProvider value={makeApp({ session: makeSession(s), ...over })}>
            <ControlsProvider>{body}</ControlsProvider>
          </AppContextProvider>
        </StoreProvider>
      </I18nProvider>
    );
    const { rerender } = render(tree(session));
    return { store, become: (s: Partial<SessionView>) => rerender(tree(s)) };
  }
  const buttons = () => screen.queryAllByRole('button').map((b) => b.textContent);
  const signIn = () => screen.queryByRole('link', { name: id['account.sign_in'] });

  it('an operator gets the live controls', () => {
    panel({});
    expect(screen.getByRole('button', { name: id['control.incident.facility'] })).toBeEnabled();
    expect(signIn()).toBeNull();
  });

  it.each([
    ['a visitor', { user: null }, {}, 'gate.visitor', true],
    ['a visitor where nobody can sign in', { user: null }, { config: readConfig({}, '') }, 'gate.no_auth', false],
    ['a person without the permission', { user: { ...OPERATOR, permissions: ['content.view'] } }, {}, 'gate.no_permission', false],
    ['a person whose session ended', { user: null, ended: true }, {}, 'gate.ended', true],
  ] as const)('%s reads why, and can play the recording', async (_who, session, over, why, link) => {
    const play = vi.fn(() => Promise.resolve(true));
    panel(session as Partial<SessionView>, { ...over, play });
    expect(screen.getByText(id[why])).toBeTruthy();
    expect(buttons()).toEqual([id['recording.play']]);
    expect(signIn() !== null).toBe(link);
    await userEvent.click(screen.getByRole('button', { name: id['recording.play'] }));
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('says nothing about sign-in before auth has answered', () => {
    panel({ user: undefined });
    expect(screen.getByText(id['panel.waiting'])).toBeTruthy();
    expect(buttons()).toEqual([]);
  });

  it('a recording that cannot be loaded says so and can be tried again', async () => {
    const play = vi.fn(() => Promise.resolve(false));
    panel({ user: null }, { play });
    await userEvent.click(screen.getByRole('button', { name: id['recording.play'] }));
    expect(screen.getByRole('status')).toHaveTextContent(id['recording.failed']);
    await userEvent.click(screen.getByRole('button', { name: id['recording.play'] }));
    expect(play).toHaveBeenCalledTimes(2);
  });

  it('the keyboard goes to the reason when the session ends under a focused control, and stays elsewhere otherwise', () => {
    const { become } = panel({});
    screen.getByRole('button', { name: id['control.pause'] }).focus();
    become({ user: null, ended: true });
    expect(document.activeElement).toHaveTextContent(id['gate.ended']);
  });

  it('a refused token ends the session; a missing permission asks auth again', async () => {
    const end = vi.fn();
    const reload = vi.fn();
    const client = fakeClient({ kind: 'unauthorized' });
    const { user } = setup({ client, app: { session: makeSession({ end, reload }) } });
    await user.click(screen.getByRole('button', { name: id['control.pause'] }));
    expect(end).toHaveBeenCalledTimes(1);
    expect(screen.getByText(id['control.unauthorized'])).toBeTruthy();
    expect(screen.queryByRole('button', { name: id['control.retry'] })).toBeNull();
    expect(signIn()).toHaveAttribute('href', expect.stringMatching(/^http:\/\/auth\.test\/sign-in\?return_to=http%3A.*&theme=system&lang=id$/));
    client.pause.mockResolvedValueOnce({ kind: 'reject', reason: 'permission_denied', status: 403 });
    await user.click(screen.getByRole('button', { name: id['control.pause'] }));
    expect(reload).toHaveBeenCalledTimes(1);
    expect(screen.getByText(id['reason.permission_denied'])).toBeTruthy();
  });

  it('the controls of a live station say why they are off', () => {
    const { store } = panel({});
    expect(document.querySelector('.off-note')).toBeNull();
    act(() => store.setConnection('disconnected'));
    expect(screen.getByText(id['control.offline'])).toBeTruthy();
    act(() => {
      store.setConnection('connected');
      store.receive(makeDelta(2, { clock: { day_type: 'weekday', multiplier: 1, paused: false, seed: 1, mode: 'recording' } }));
    });
    expect(screen.getByText(id['reason.replay_mode'])).toBeTruthy();
  });
});

describe('the recording in this browser (decision 232)', () => {
  const at = (n: number) => `2026-11-20T03:00:${String(n).padStart(2, '0')}Z`;
  const messages = [
    makeSnapshot(1, { sim_time: '07:00:00', emitted_at: at(0) }),
    makeDelta(2, { sim_time: '07:04:45', emitted_at: at(1) }),
    makeSnapshot(2, { sim_time: '07:04:50', emitted_at: at(1) }),
    makeDelta(3, { sim_time: '07:05:00', emitted_at: at(2), incidents: [{ id: 'i1', type: 'facility_out_of_service', facility_id: 'ESC-P2', started_at: '07:05:00' }] }),
    makeDelta(4, { sim_time: '07:10:00', emitted_at: at(3) }),
  ];

  function play(config = {}) {
    const client = fakeClient();
    const live = vi.fn();
    const player = createPlayer(messages);
    player.start();
    const app = makeApp({ client, player, live, session: makeSession({ user: null }) });
    render(
      <I18nProvider initialLang="id">
        <StoreProvider store={player.store}>
          <AppContextProvider value={{ ...app, config: { ...app.config, ...config } }}>
            <ControlsProvider>
              <ControlsPanel />
            </ControlsProvider>
          </AppContextProvider>
        </StoreProvider>
      </I18nProvider>,
    );
    return { client, live, player, user: userEvent.setup(), time: () => player.store.getState().station?.snapshot.sim_time };
  }

  it('pause, speed, jump and the incident preset act on the playback, and nothing is sent', async () => {
    const { client, player, user, time } = play();
    await user.click(screen.getByRole('button', { name: id['control.pause'] }));
    expect(player.getState().paused).toBe(true);
    expect(screen.getByRole('button', { name: id['control.resume'] })).toBeTruthy();
    await user.click(screen.getByRole('radio', { name: '30×' }));
    expect(player.getState().rate).toBe(30);
    expect(screen.getByRole('radio', { name: '30×' })).toBeChecked();
    fireEvent.change(screen.getByLabelText(id['control.jump']), { target: { value: '07:10' } });
    await user.click(screen.getByRole('button', { name: id['control.jump.apply'] }));
    expect(time()).toBe('07:10:00');
    await user.click(screen.getByRole('button', { name: id['recording.preset'], description: '07.04.50, sesaat sebelum Eskalator 2, peron tidak beroperasi.' }));
    expect(time()).toBe('07:04:50');
    expect(player.getState().paused).toBe(false);
    for (const command of Object.values(client)) expect(command).not.toHaveBeenCalled();
    player.stop();
  });

  it('refuses a time outside the recording', async () => {
    const { player, user, time } = play();
    const input = screen.getByLabelText(id['control.jump']);
    fireEvent.change(input, { target: { value: '08:00' } });
    expect(input).toBeInvalid();
    expect(input).toHaveAccessibleDescription('Isi jam dari 07.00 sampai 07.10.');
    await user.click(screen.getByRole('button', { name: id['control.jump.apply'] }));
    expect(time()).toBe('07:00:00');
    player.stop();
  });

  it('offers the way back, except where there is no live stream, and says what a recording cannot do', async () => {
    const { live, player, user } = play();
    expect(screen.getByText(id['recording.limits'])).toBeTruthy();
    expect(screen.queryByRole('button', { name: id['control.incident.facility'] })).toBeNull();
    await user.click(screen.getByRole('button', { name: id['recording.live'] }));
    expect(live).toHaveBeenCalledTimes(1);
    player.stop();
    cleanup();
    play({ mockMode: true }).player.stop();
    expect(screen.queryByRole('button', { name: id['recording.live'] })).toBeNull();
  });
});

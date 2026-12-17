import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiClient, ControlOutcome } from '../api/client';
import { AppContextProvider } from '../AppContext';
import { readConfig } from '../config';
import id from '../i18n/id.json';
import { I18nProvider } from '../i18n/I18nProvider';
import type { Clock } from '../contracts/types';
import { createStationStore } from '../state/store';
import { StoreProvider } from '../state/StoreProvider';
import { makeDelta, makeSnapshot } from '../state/testMessages';
import { ControlsPanel } from './ControlsPanel';
import { IncidentControls } from './IncidentControls';
import { TimeControls } from './TimeControls';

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
    getTimetable: vi.fn(),
  } satisfies ApiClient;
}

function setup(opts: { client?: ReturnType<typeof fakeClient>; mock?: boolean; paused?: boolean; mode?: Clock['mode'] } = {}) {
  const client = opts.client ?? fakeClient();
  const store = createStationStore();
  store.receive(
    makeSnapshot(100, {
      clock: { day_type: 'weekday', multiplier: 10, paused: opts.paused ?? false, seed: 1, ...(opts.mode ? { mode: opts.mode } : {}) },
      incidents: [{ id: 'inc-0001', type: 'facility_out_of_service', facility_id: 'ESC-P2', started_at: '07:00:00' }],
    }),
  );
  const config = { ...readConfig({}, ''), mockMode: opts.mock ?? false };
  const user = userEvent.setup();
  render(
    <I18nProvider initialLang="id">
      <StoreProvider store={store}>
        <AppContextProvider value={{ config, client }}>
          <TimeControls />
          <IncidentControls />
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

  it('day type radiogroup', async () => {
    const { client, user } = setup();
    expect(screen.getByRole('radio', { name: id['daytype.weekday'] }).getAttribute('aria-checked')).toBe('true');
    await user.click(screen.getByRole('radio', { name: id['daytype.weekend_holiday'] }));
    expect(client.setDayType).toHaveBeenCalledWith('weekend_holiday');
  });

  it('keyboard: tab reaches speed group, arrows move focus, Enter sends the choice once', async () => {
    const { client, user } = setup();
    await user.tab();
    const checked = screen.getByRole('radio', { name: '10×' });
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
    const select = screen.getByLabelText(id['control.facility.select']) as HTMLSelectElement;
    expect(select.value).toBe('ESC-P2');
    expect(select.options).toHaveLength(20);
    await user.click(screen.getByRole('button', { name: id['control.incident.facility'] }));
    expect(client.injectIncident).toHaveBeenCalledWith({ type: 'facility_out_of_service', facility_id: 'ESC-P2' });
  });

  it('Enter on inject triggers it', async () => {
    const { client, user } = setup();
    screen.getByRole('button', { name: id['control.incident.facility'] }).focus();
    await user.keyboard('{Enter}');
    expect(client.injectIncident).toHaveBeenCalledTimes(1);
  });

  it('inject delay default 3, clamps, ignores NaN', async () => {
    const { client, user } = setup();
    const btn = screen.getByRole('button', { name: id['control.incident.delay'] });
    await user.click(btn);
    expect(client.injectIncident).toHaveBeenLastCalledWith({ type: 'train_delay', delay_minutes: 3 });
    const input = screen.getByLabelText(id['control.minutes']) as HTMLInputElement;
    await waitFor(() => expect(btn.getAttribute('aria-disabled')).toBeNull());
    await user.clear(input);
    await user.type(input, '99');
    await user.click(btn);
    expect(client.injectIncident).toHaveBeenLastCalledWith({ type: 'train_delay', delay_minutes: 60 });
    await waitFor(() => expect(btn.getAttribute('aria-disabled')).toBeNull());
    await user.clear(input);
    const calls = client.injectIncident.mock.calls.length;
    await user.click(btn);
    expect(client.injectIncident).toHaveBeenCalledTimes(calls);
  });

  it('lists active incidents with clear button', async () => {
    const { client, user } = setup();
    const item = screen.getByText('Eskalator 2, peron', { selector: '.incident-name' });
    expect(item).toBeTruthy();
    await user.click(screen.getByRole('button', { name: new RegExp(id['control.clear']) }));
    expect(client.clearIncident).toHaveBeenCalledWith('inc-0001');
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
    expect(await screen.findByText('API tidak terjangkau')).toBeTruthy();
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

describe('incident labels', () => {
  it('composes train delay labels from catalog keys', () => {
    const store = createStationStore();
    store.receive(
      makeSnapshot(100, {
        incidents: [
          { id: 'inc-2', type: 'train_delay', train_id: 'TS-07', delay_minutes: 5, started_at: '07:00:00' },
          { id: 'inc-3', type: 'train_delay', delay_minutes: 2, started_at: '07:00:00' },
        ],
      }),
    );
    const config = readConfig({}, '');
    render(
      <I18nProvider initialLang="id">
        <StoreProvider store={store}>
          <AppContextProvider value={{ config, client: fakeClient() }}>
            <IncidentControls />
          </AppContextProvider>
        </StoreProvider>
      </I18nProvider>,
    );
    expect(screen.getByText('TS-07, 5 menit', { selector: '.incident-name' })).toBeTruthy();
    expect(screen.getByText('2 menit', { selector: '.incident-name' })).toBeTruthy();
  });
});

describe('mock mode', () => {
  it('disables every control', () => {
    setup({ mock: true });
    const all = [
      ...screen.getAllByRole('radio'),
      ...screen.getAllByRole('button'),
      ...screen.getAllByRole('combobox'),
      ...screen.getAllByRole('spinbutton'),
      screen.getByLabelText(id['control.jump']),
    ];
    expect(all.length).toBeGreaterThan(8);
    for (const el of all) expect((el as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('return to real time', () => {
  const button = () => screen.getByRole('button', { name: id['control.realtime'] });

  it('calls the api outside real time, also while paused, and shows the result beside the button', async () => {
    const { client, user } = setup({ mode: 'simulated', paused: true });
    expect(button()).not.toHaveAttribute('aria-disabled');
    expect(button()).toHaveAccessibleDescription(id['control.realtime.effect']);
    await user.click(button());
    expect(client.returnToRealtime).toHaveBeenCalledTimes(1);
    expect(button().closest('.control-row')).toHaveTextContent(id['control.ack']);
  });

  it.each([
    [{ kind: 'reject', reason: 'internal_error', status: 500 }, id['reason.internal_error']],
    [{ kind: 'timeout' }, id['control.timeout']],
  ] as [ControlOutcome, string][])('shows %o in words', async (outcome, words) => {
    const { user } = setup({ mode: 'simulated', client: fakeClient(outcome) });
    await user.click(button());
    expect(button().closest('.control-row')).toHaveTextContent(words);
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

describe('a recording the api replays', () => {
  it('turns every control off, like mock mode', () => {
    setup({ mode: 'recording' });
    for (const el of [...screen.getAllByRole('button'), ...screen.getAllByRole('radio')]) expect(el).toBeDisabled();
  });
});

describe('recording note', () => {
  const panel = (mockRate: number, mockMode = true) => {
    const store = createStationStore();
    store.receive(makeSnapshot(1));
    render(
      <I18nProvider initialLang="id">
        <StoreProvider store={store}>
          <AppContextProvider value={{ config: { ...readConfig({}, ''), mockMode, mockRate }, client: fakeClient() }}>
            <ControlsPanel />
          </AppContextProvider>
        </StoreProvider>
      </I18nProvider>,
    );
  };
  const rate = (n: number) => new RegExp(id['mock.rate'].replace('{rate}', String(n)));

  it('says why the controls are off, with the playback rate only when it is not 1', () => {
    panel(10);
    expect(screen.getByText(new RegExp(id['mock.notice']))).toHaveTextContent(rate(10));
  });
  it('omits the default rate', () => {
    panel(1);
    expect(screen.getByText(new RegExp(id['mock.notice']))).not.toHaveTextContent(rate(1));
  });
  it('is absent in a live stream', () => {
    panel(1, false);
    expect(screen.queryByText(new RegExp(id['mock.notice']))).toBeNull();
  });
});

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { rootOptions } from './errors/ErrorBoundary';
import type { ApiClient } from './api/client';
import { readConfig, type AppConfig } from './config';
import type { Snapshot } from './contracts/types';
import en from './i18n/en.json';
import id from './i18n/id.json';
import { setShortcuts } from './controls/shortcuts';
import { I18nProvider, type Lang } from './i18n/I18nProvider';
import type { SessionUser } from './session/session';
import type { SessionView } from './session/useSession';
import { makeDelta } from './state/testMessages';
import { INTRO_MS, OUTRO_MS } from './splash/Splash';
import { createStationStore } from './state/store';
import { makeSession, OPERATOR } from './testApp';
import { setTheme } from './theme/theme';

const stream = vi.hoisted(() => ({ player: null, recording: false, play: () => Promise.resolve(true), live: () => {} }));
const session = vi.hoisted(() => ({ view: null as SessionView | null }));
vi.mock('./source/useStream', () => ({ useStream: () => stream }));
vi.mock('./session/useSession', async (original) => ({ ...(await original<object>()), useSession: () => session.view }));

const firstSnapshot = JSON.parse(
  readFileSync(resolve(__dirname, '../public/mock/bhi-weekday-am-peak.ndjson'), 'utf8').split('\n')[0] ?? '',
) as Snapshot;

const client = {} as ApiClient;
const baseConfig = readConfig(
  { VITE_VIEWER_URL: 'http://viewer.test/', VITE_WEB_URL: 'http://web.test/', VITE_AUTH_URL: 'http://auth.test' },
  '',
);

function setup(opts: { seeded?: boolean; lang?: Lang; config?: Partial<AppConfig>; client?: ApiClient } = {}) {
  const { seeded = true, lang = 'id', config = {} } = opts;
  const api = opts.client ?? client;
  const store = createStationStore();
  if (seeded) store.receive(firstSnapshot);
  if (seeded) store.setConnection('connected');
  render(
    <I18nProvider initialLang={lang}>
      <App config={{ ...baseConfig, ...config }} store={store} client={api} />
    </I18nProvider>,
  );
  return store;
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.setItem('splashSeen', '1');
  localStorage.setItem('tour', 'seen');
  location.hash = '';
  session.view = makeSession();
});

const go = (hash: string) =>
  act(() => {
    location.hash = hash;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
const areas = () => Array.from(document.querySelectorAll('[data-area]')).map((e) => e.getAttribute('data-area'));
const clockButton = () => document.querySelector('.clock') as HTMLButtonElement;
const chip = () => document.querySelector('.mode-chip');

describe('App header', () => {
  it('shows one clock in WIB, named once a minute, and the day type under the view name', () => {
    setup();
    expect(clockButton()).toHaveTextContent('06.55.00 WIB');
    expect(clockButton()).toHaveAccessibleName('Jam 06.55 WIB, Rekaman jam sibuk');
    expect(screen.getByRole('heading', { level: 1, name: id['nav.station'] })).toBeTruthy();
    expect(screen.getByText(id['daytype.weekday'], { selector: '.page-daytype' })).toBeTruthy();
  });

  it.each([
    ['realtime', { mode: 'realtime' as const }, 'connected' as const, 'Waktu nyata'],
    ['simulated', { mode: 'simulated' as const, multiplier: 60 as const }, 'connected' as const, 'Simulasi 60×'],
    ['paused', { mode: 'simulated' as const, paused: true }, 'connected' as const, 'Dijeda'],
    ['a recording, even paused', { mode: 'recording' as const, paused: true }, 'connected' as const, 'Rekaman jam sibuk'],
    ['disconnected beats every mode', { mode: 'recording' as const }, 'disconnected' as const, 'Terputus· mencoba lagi'],
    ['connecting', { mode: 'realtime' as const }, 'connecting' as const, 'Menghubungkan'],
  ])('mode chip: %s', (_name, clock, connection, text) => {
    const store = setup();
    act(() => {
      store.receive(makeDelta(firstSnapshot.seq + 1, { clock: { ...firstSnapshot.clock, ...clock } }));
      store.setConnection(connection);
    });
    expect(chip()).toHaveTextContent(text);
  });

  it('clock and chip open one popover with mode, day type and the return to real time', async () => {
    const user = userEvent.setup();
    const returnToRealtime = vi.fn(() => Promise.resolve({ kind: 'ack', result: {} as never }));
    const store = setup({ client: { ...client, returnToRealtime } as unknown as ApiClient });
    act(() => store.receive(makeDelta(firstSnapshot.seq + 1, { clock: { ...firstSnapshot.clock, mode: 'simulated' } })));
    await user.click(clockButton());
    const pop = screen.getByRole('dialog', { name: 'Simulasi 1×' });
    expect(pop).toHaveTextContent(id['daytype.weekday']);
    expect(pop).toHaveTextContent(id['mode.note']);
    await user.click(within(pop).getByRole('button', { name: id['control.realtime'] }));
    expect(returnToRealtime).toHaveBeenCalledTimes(1);
    // The button goes once the clock is back: focus moves to the clock, never to the page.
    act(() => store.receive(makeDelta(firstSnapshot.seq + 2, { clock: { ...firstSnapshot.clock, mode: 'realtime' } })));
    expect(clockButton()).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('the popover asks for a second press while an incident is active; Esc calls that off before it closes the popover', async () => {
    vi.useFakeTimers({ toFake: ['performance'] });
    try {
      const user = userEvent.setup();
      const returnToRealtime = vi.fn(() => Promise.resolve({ kind: 'ack', result: {} as never }));
      const store = setup({ client: { ...client, returnToRealtime } as unknown as ApiClient });
      act(() =>
        store.receive(
          makeDelta(firstSnapshot.seq + 1, {
            clock: { ...firstSnapshot.clock, mode: 'simulated' },
            incidents: [{ id: 'i1', type: 'facility_out_of_service', facility_id: 'ESC-P2', started_at: '06:55:00' }],
          }),
        ),
      );
      await user.click(clockButton());
      const pop = screen.getByRole('dialog', { name: 'Simulasi 1×' });
      const press = () => user.click(within(pop).getByRole('button', { name: new RegExp(`${id['control.realtime']}$`) }));
      await press();
      expect(pop).toHaveTextContent('Kembali ke waktu nyata akan menghapus insiden aktif.');
      await user.keyboard('{Escape}');
      expect(pop).toBeInTheDocument();
      expect(pop).not.toHaveTextContent('akan menghapus');
      await press();
      expect(returnToRealtime).not.toHaveBeenCalled();
      vi.advanceTimersByTime(600);
      await press();
      expect(returnToRealtime).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a closed station says so and disconnected data says how old it is', () => {
    const store = setup();
    act(() =>
      store.receive({ ...firstSnapshot, sim_time: '01:30:00', trains: [], platforms: [{ track: 1, waiting: 0, occupancy: 0, crowd_level: 'normal' }] }),
    );
    // No row of zeros and no empty chart: when it opens, and the way to the recording.
    const closed = screen.getByRole('region', { name: id['closed.title'] });
    expect(closed).toHaveTextContent('Kereta pertama 05.06');
    expect(within(closed).getByRole('button', { name: id['recording.play'] })).toBeEnabled();
    expect(screen.queryByRole('region', { name: id['kpi.title'] })).toBeNull();
    expect(areas()).toEqual(['closed', 'alerts', 'details', 'controls', 'timetable', 'headway']);
    go('#trains');
    expect(document.querySelector('.page-head')).toHaveTextContent(id['closed.title']);
    act(() => store.setConnection('disconnected'));
    expect(screen.getByText('Data berhenti pada 01.30.00. Dasbor mencoba menyambung lagi.')).toBeTruthy();
  });

  it('the bell counts active alerts and lists them', async () => {
    const user = userEvent.setup();
    const store = setup();
    expect(screen.getByRole('button', { name: 'Pusat peringatan, 0 aktif' })).toBeTruthy();
    const alert = { id: 'a1', key: 'alert.platform_crowded', params: { track: '1' }, severity: 'warning', raised_at: '06:56:00', subject: { kind: 'platform', id: '1' } };
    act(() => store.receive(makeDelta(firstSnapshot.seq + 1, { alerts: [alert as never] })));
    await user.click(screen.getByRole('button', { name: 'Pusat peringatan, 1 aktif' }));
    const pop = screen.getByRole('dialog', { name: id['panel.alerts'] });
    expect(pop).toHaveFocus();
    expect(pop).toHaveTextContent('Peron jalur 1 padat');
    act(() => store.receive(makeDelta(firstSnapshot.seq + 2, { alerts: [{ ...alert, cleared_at: '06:57:00' } as never] })));
    expect(pop).toHaveTextContent(id['alert.empty.active']);
    await user.click(within(pop).getByRole('tab', { name: /Semua/ }));
    expect(pop).toHaveTextContent(id['alert.cleared']);
  });
});

describe('App shell', () => {
  it('ID mode shows only the ID disclaimer line, in the footer bar, not in the header (decisions 131, 142)', () => {
    setup();
    expect(within(screen.getByRole('banner')).queryByText(id['disclaimer.id'])).toBeNull();
    const footer = screen.getByRole('contentinfo');
    expect(within(footer).getByText(id['disclaimer.id']).getAttribute('lang')).toBe('id');
    expect(within(footer).queryByText(id['disclaimer.en'])).toBeNull();
  });

  it('EN mode shows only the EN disclaimer line', () => {
    setup({ lang: 'en' });
    const footer = screen.getByRole('contentinfo');
    expect(within(footer).getByText(en['disclaimer.en']).getAttribute('lang')).toBe('en');
    expect(within(footer).queryByText(id['disclaimer.id'])).toBeNull();
  });

  it('links point at configured URLs', () => {
    setup();
    const viewer = screen.getByRole('link', { name: id['link.viewer'] });
    const web = screen.getByRole('link', { name: /MRT3D Sim/, description: id['link.web'] });
    expect(viewer.getAttribute('href')).toBe('http://viewer.test/?replay=off&theme=system&lang=id');
    // Decision 133: one named tab, reused; noopener would stop the browser from finding it again.
    expect(viewer.getAttribute('target')).toBe('mrt3d-viewer');
    expect(viewer.getAttribute('rel')).toBeNull();
    expect(viewer).toHaveAttribute('title', id['link.viewer.tab']);
    expect(web.getAttribute('href')).toBe('http://web.test/?theme=system&lang=id');
    expect(web.getAttribute('target')).toBeNull();
  });

  it('cross-app links follow a theme or language change (decision 144)', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(screen.getByRole('button', { name: /^Tema/ }));
    await user.click(screen.getByRole('menuitemradio', { name: id['theme.dark'] }));
    await user.click(screen.getByRole('button', { name: 'Bahasa: Bahasa Indonesia' }));
    await user.click(screen.getByRole('menuitemradio', { name: 'English' }));
    expect(screen.getByRole('link', { name: en['link.viewer'] })).toHaveAttribute('href', 'http://viewer.test/?replay=off&theme=dark&lang=en');
    expect(screen.getByRole('link', { name: /MRT3D Sim/, description: en['link.web'] })).toHaveAttribute('href', 'http://web.test/?theme=dark&lang=en');
    act(() => setTheme('system'));
  });

  it('renders the waiting state before the first snapshot', () => {
    setup({ seeded: false });
    expect(screen.getAllByText(id['panel.waiting']).length).toBeGreaterThan(4);
    expect(clockButton()).toHaveTextContent('--:--:-- WIB');
  });

  it('Stasiun is the overview; no waiting text once seeded', () => {
    setup();
    expect(areas()).toEqual(['occupancy', 'alerts', 'details', 'controls', 'timetable', 'headway']);
    expect(screen.getByRole('region', { name: id['kpi.title'] })).toBeTruthy();
    expect(screen.queryByText(id['panel.waiting'])).toBeNull();
  });

  it('the rail switches views through the URL hash and marks the current one', () => {
    setup();
    const rail = screen.getByRole('navigation', { name: id['nav.label'] });
    const links = within(rail).getAllByRole('link');
    expect(links.map((l) => l.getAttribute('aria-label'))).toEqual(['Semua stasiun', 'Stasiun', 'Kereta', 'Fasilitas', 'Insiden', 'Kontrol']);
    expect(links.map((l) => l.getAttribute('aria-keyshortcuts'))).toEqual(['1', '2', '3', '4', '5', '6']);
    // Decision 139 moves Semua stasiun to the top; the landing view without a hash stays Stasiun.
    expect(links[1]).toHaveAttribute('aria-current', 'page');
    for (const [hash, want] of [
      ['#trains', ['occupancy', 'trains', 'headway', 'alerts']],
      ['#facilities', ['facilities', 'alerts']],
      ['#incidents', ['alerts', 'incidents']],
      ['#controls', ['controls', 'occupancy', 'alerts', 'facilities']],
    ] as const) {
      go(hash);
      expect(areas()).toEqual(want);
      expect(within(rail).getByRole('link', { current: 'page' })).toHaveAttribute('href', hash);
      expect(document.title).toBe(`${id[`nav.${hash.slice(1)}` as keyof typeof id]} · Dasbor · MRT3D Sim`);
      expect(screen.getByText(id['disclaimer.id'])).toBeTruthy();
    }
    go('#unknown');
    expect(areas()[0]).toBe('occupancy');
    expect(links[1]).toHaveAttribute('aria-current', 'page');
  });

  it('Semua stasiun: the line schematic in line order, Bundaran HI with its KPIs and alerts (decision 134)', () => {
    setup();
    go('#network');
    expect(areas()).toEqual(['line', 'live', 'alerts']);
    expect(screen.getByRole('heading', { level: 1, name: id['nav.network'] })).toBeTruthy();
    const map = screen.getByRole('list', { name: 'Lin Utara–Selatan: 13 stasiun dari Lebak Bulus sampai Bundaran HI' });
    const stops = within(map).getAllByRole('listitem');
    expect(stops).toHaveLength(13);
    expect(stops[0]).toHaveTextContent('Lebak Bulus, belum disimulasikan');
    expect(stops[12]).toHaveTextContent('Bundaran HI, Disimulasikan');
    expect(within(map).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['#station']);
    const live = screen.getByRole('region', { name: 'Stasiun Bundaran HI' });
    expect(within(live).getByRole('region', { name: id['kpi.title'] })).toBeTruthy();
    expect(within(live).getByRole('link', { name: id['station.open'] })).toHaveAttribute('href', '#station');
    expect(screen.getByRole('region', { name: id['panel.alerts'] })).toBeTruthy();
  });

  it('Semua stasiun on a phone: Bundaran HI first, then the line, in the DOM too', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(width < 600px)', addEventListener() {}, removeEventListener() {} }));
    try {
      setup();
      go('#network');
      expect(areas()).toEqual(['live', 'line', 'alerts']);
      go('#station');
      expect(areas()[0]).toBe('occupancy');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('the station menu lists the line; only Bundaran HI and Semua stasiun can be chosen', async () => {
    const user = userEvent.setup();
    setup({ lang: 'en' });
    await user.click(screen.getByRole('button', { name: 'Station: BHI Bundaran HI' }));
    const menu = screen.getByRole('menu', { name: 'Station: BHI Bundaran HI' });
    const items = within(menu).getAllByRole('menuitemradio');
    expect(items.map((i) => i.textContent)).toEqual([
      'All stations',
      ...['Lebak Bulus', 'Fatmawati', 'Cipete Raya', 'Haji Nawi', 'Blok A', 'Blok M', 'ASEAN', 'Senayan', 'Istora', 'Bendungan Hilir', 'Setiabudi', 'Dukuh Atas'].map(
        (n) => n,
      ),
      'Bundaran HI',
    ]);
    // Said once over the 12, and still read with each of them.
    const off = within(menu).getByRole('group', { name: 'Not simulated yet' });
    expect(within(menu).getAllByText(/not simulated/i)).toHaveLength(1);
    const disabled = items.filter((i) => i.getAttribute('aria-disabled') === 'true');
    expect(disabled).toHaveLength(12);
    for (const item of disabled) {
      expect(off).toContainElement(item);
      expect(item).toHaveAccessibleDescription('Not simulated yet');
    }
    expect(off).not.toContainElement(items[0]!);
    expect(off).not.toContainElement(items[13]!);
    expect(items[13]).toHaveAttribute('aria-checked', 'true');
    expect(items[13]).toHaveFocus();
    await user.click(items[1]!);
    expect(screen.getByRole('menu')).toBeTruthy();
    expect(location.hash).toBe('');
    await user.click(items[0]!);
    expect(location.hash).toBe('#network');
    go('#network');
    expect(screen.queryByRole('menu')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Station: All stations' }));
    await user.keyboard('{End}{Enter}');
    expect(location.hash).toBe('#station');
  });

  it('the rail, the bell and the phone menu carry one count', () => {
    const store = setup();
    act(() =>
      store.receive(
        makeDelta(firstSnapshot.seq + 1, {
          alerts: [{ id: 'a1', key: 'alert.platform_crowded', params: { track: '1' }, severity: 'warning', raised_at: '06:55:00', subject: { kind: 'platform', id: '1' } }],
        }),
      ),
    );
    expect(screen.getByRole('link', { name: 'Insiden, 1 peringatan aktif' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pusat peringatan, 1 aktif' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Menu, 1 peringatan aktif' })).toBeTruthy();
  });
});

describe('pause shortcut', () => {
  const run = (over: Partial<ApiClient> = {}, config = {}) => {
    const pause = vi.fn(() => Promise.resolve({ kind: 'ack' as const, result: {} as never }));
    const resume = vi.fn(() => Promise.resolve({ kind: 'ack' as const, result: {} as never }));
    const store = setup({ client: { ...client, pause, resume, ...over } as unknown as ApiClient, config });
    act(() => store.receive(makeDelta(firstSnapshot.seq + 1, { clock: { ...firstSnapshot.clock, mode: 'simulated' } })));
    return { pause, resume, store, user: userEvent.setup() };
  };

  it('P pauses on any view, then resumes, with the result under the view name', async () => {
    const { pause, resume, store, user } = run();
    go('#facilities');
    await user.keyboard('p');
    expect(pause).toHaveBeenCalledTimes(1);
    expect(document.querySelector('.page-head')).toHaveTextContent(`${id['control.pause']}: ${id['control.ack']}`);
    act(() => store.receive(makeDelta(firstSnapshot.seq + 2, { clock: { ...firstSnapshot.clock, mode: 'simulated', paused: true } })));
    await user.keyboard('P');
    expect(resume).toHaveBeenCalledTimes(1);
  });

  it('does nothing while typing, held down, with Ctrl or Cmd, or while controls are off', async () => {
    const { pause, store, user } = run();
    go('#controls');
    for (const field of [screen.getByLabelText(id['control.minutes']), screen.getByRole('combobox')]) {
      field.focus();
      await user.keyboard('p');
    }
    (document.activeElement as HTMLElement).blur();
    await user.keyboard('{Control>}p{/Control}{Meta>}p{/Meta}');
    act(() => void document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', repeat: true, bubbles: true })));
    act(() => store.setConnection('disconnected'));
    await user.keyboard('p');
    expect(pause).not.toHaveBeenCalled();
  });

  it('the switch in Bantuan turns P and 1 to 5 off, stores it, and no control names a key that does nothing', async () => {
    const { pause, user } = run();
    try {
      await user.click(screen.getByRole('button', { name: id['help.title'] }));
      const toggle = screen.getByRole('switch', { name: id['keys.single'] });
      expect(toggle).toBeChecked();
      expect(toggle).toHaveAccessibleDescription(id['keys.single.hint']);
      await user.click(toggle);
      expect(toggle).not.toBeChecked();
      expect(localStorage.getItem('shortcuts')).toBe('off');
      expect(document.querySelector('[aria-keyshortcuts]')).toBeNull();
      expect(document.querySelector('.btn .key')).toBeNull();
      expect(screen.getByRole('link', { name: id['nav.trains'] })).toHaveAttribute('title', id['nav.trains']);
      for (const b of screen.getAllByRole('button', { name: id['control.pause'] })) expect(b).not.toHaveAttribute('title');
      await user.keyboard('p2');
      expect(pause).not.toHaveBeenCalled();
      expect(screen.getByRole('heading', { level: 1, name: id['nav.station'] })).toBeTruthy();
      // Named keys keep working.
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).toBeNull();
      // The tour's button comes first.
      await user.keyboard('{Enter}{Tab}{Tab} ');
      expect(screen.getByRole('switch')).toBeChecked();
      expect(localStorage.getItem('shortcuts')).toBe('on');
      await user.keyboard('p');
      expect(pause).toHaveBeenCalledTimes(1);
    } finally {
      setShortcuts(true);
    }
  });

  it.each([['off', false], ['on', true], ['nonsense', true], [null, true]])('starts from the stored value %s', async (stored, expected) => {
    if (stored !== null) localStorage.setItem('shortcuts', stored);
    vi.resetModules();
    expect((await import('./controls/shortcuts')).shortcutsOn()).toBe(expected);
  });

  it('a failure stays over a view change until it is closed', async () => {
    const { user } = run({ pause: () => Promise.resolve({ kind: 'unreachable' }) });
    await user.keyboard('p');
    go('#trains');
    expect(screen.getByText(id['control.unreachable'])).toBeTruthy();
    await user.click(screen.getByRole('button', { name: id['control.dismiss'] }));
    expect(screen.queryByText(id['control.unreachable'])).toBeNull();
  });
});

describe('who is signed in (decision 225)', () => {
  const tools = () => document.querySelector('.header-tools') as HTMLElement;
  const order = () => Array.from(tools().querySelectorAll('.header-control, .sign-in')).map((e) => e.getAttribute('aria-label') ?? e.textContent);
  const person = (over: { [K in keyof SessionUser]?: SessionUser[K] | undefined }) => {
    session.view = makeSession({ user: { ...OPERATOR, ...over } as SessionUser });
    setup();
    return screen.getByRole('button', { name: `Akun: ${over.display_name ?? OPERATOR.display_name}` });
  };

  it('a visitor: "Masuk" last, after language and theme, and it comes back to this view', () => {
    session.view = makeSession({ user: null });
    setup();
    expect(order().slice(1)).toEqual(['Bahasa: Bahasa Indonesia', 'Tema: Ikuti sistem', id['a11y.title'], id['help.title'], id['link.viewer'], id['account.sign_in']]);
    go('#controls');
    const url = new URL(within(tools()).getByRole('link', { name: id['account.sign_in'] }).getAttribute('href')!);
    expect(url.origin + url.pathname).toBe('http://auth.test/sign-in');
    expect(Object.fromEntries(url.searchParams)).toEqual({ return_to: location.href, theme: 'system', lang: 'id' });
    expect(location.href).toMatch(/#controls$/);
  });

  it('a signed-in person: initials, name and role, account, admin, and a form that ends the session', async () => {
    const name = 'Orang Contoh Dengan Nama Yang Sangat Panjang Sekali';
    const button = person({ display_name: name, roles: ['owner', 'shift_lead'], admin_url: 'http://cms.test/admin' });
    expect(order().at(-1)).toBe(`Akun: ${name}`);
    expect(button.querySelector('.avatar')).toHaveTextContent(/^OS$/);
    await userEvent.click(button);
    const menu = screen.getByRole('menu', { name: `Akun: ${name}` });
    expect(menu).toHaveAccessibleDescription(`${name} Pemilik, shift_lead`);
    expect(within(menu).getAllByRole('menuitem').map((e) => e.textContent)).toEqual(['Akun saya', 'Admin', 'Keluar']);
    const mine = new URL(within(menu).getByRole('menuitem', { name: 'Akun saya' }).getAttribute('href')!);
    expect(mine.origin + mine.pathname).toBe('http://auth.test/account');
    expect(Object.fromEntries(mine.searchParams)).toEqual({ return_to: location.href, theme: 'system', lang: 'id' });
    expect(within(menu).getByRole('menuitem', { name: 'Admin' })).toHaveAttribute('href', 'http://cms.test/admin?theme=system&lang=id');
    const form = within(menu).getByRole('menuitem', { name: 'Keluar' }).closest('form')!;
    expect([form.method, form.action, Object.fromEntries(new FormData(form))]).toEqual(['post', 'http://auth.test/v1/session/sign-out?theme=system&lang=id', { return_to: location.href }]);
  });

  it('the picture from auth over the initials, and none from elsewhere', () => {
    const picture = 'http://auth.test/avatars/AAAAAAAAAAAAAAAAAAAAAA.jpg';
    const button = person({ avatar_url: picture });
    const avatar = button.querySelector('.avatar')!;
    expect(avatar).toHaveTextContent(/^OO$/);
    expect(avatar.querySelector('img')).toHaveAttribute('src', picture);
    expect(avatar.querySelector('img')).toHaveAttribute('alt', '');
    cleanup();
    const other = person({ avatar_url: 'https://lh3.googleusercontent.com/a/x' });
    expect(other.querySelector('.avatar img')).toBeNull();
  });

  it('the account menu by keyboard: opens on the first item, arrows, Home and End move, Space presses, Esc and Tab close', async () => {
    const button = person({ admin_url: 'http://cms.test/admin' });
    const user = userEvent.setup();
    const at = () => document.activeElement?.textContent;
    for (const key of ['{Enter}', ' ', '{ArrowDown}']) {
      button.focus();
      await user.keyboard(key);
      expect(at()).toBe('Akun saya');
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('menu')).toBeNull();
      expect(button).toHaveFocus();
    }
    await user.keyboard('{Enter}{ArrowUp}');
    expect(at()).toBe('Keluar');
    await user.keyboard('{ArrowDown}{End}');
    expect(at()).toBe('Keluar');
    await user.keyboard('{Home}{ArrowDown}');
    expect(at()).toBe('Admin');
    const pressed = vi.fn((e: Event) => e.preventDefault());
    document.activeElement!.addEventListener('click', pressed);
    await user.keyboard(' ');
    expect(pressed).toHaveBeenCalledTimes(1);
    await user.tab();
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('an auth that sends no roles yet: the name alone', async () => {
    await userEvent.click(person({ roles: undefined }));
    expect(screen.getByRole('menu')).toHaveAccessibleDescription(OPERATOR.display_name);
  });

  it('no admin link without the right; nothing before auth has answered, nor without an auth service', async () => {
    await userEvent.click(person({}));
    expect(screen.getAllByRole('menuitem').map((e) => e.textContent)).toEqual(['Akun saya', 'Keluar']);
    for (const [view, config] of [[{ user: undefined }, {}], [{ user: null }, { authUrl: '' }]] as const) {
      cleanup();
      session.view = makeSession(view);
      setup({ config });
      expect(order()).toHaveLength(6);
    }
  });

  it('a visitor sees the incident but no button that would be refused, also in the clock popover and with P', async () => {
    session.view = makeSession({ user: null });
    const pause = vi.fn();
    const store = setup({ client: { pause } as unknown as ApiClient });
    act(() =>
      store.receive(
        makeDelta(firstSnapshot.seq + 1, {
          clock: { ...firstSnapshot.clock, mode: 'simulated' },
          alerts: [{ id: 'a1', key: 'alert.facility_out_of_service', params: { facility_id: 'ESC-P2' }, severity: 'warning', raised_at: '06:55:00', subject: { kind: 'facility', id: 'ESC-P2' }, incident_id: 'i1' }],
        }),
      ),
    );
    const alerts = screen.getByRole('region', { name: id['panel.alerts'] });
    expect(within(alerts).getByText('Eskalator 2, peron tidak beroperasi')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Hapus insiden/ })).toBeNull();
    const user = userEvent.setup();
    await user.keyboard('p');
    expect(pause).not.toHaveBeenCalled();
    await user.click(clockButton());
    const pop = screen.getByRole('dialog', { name: 'Simulasi 1×' });
    expect(within(pop).queryByRole('button')).toBeNull();
  });
});

describe('App splash gate', () => {
  it('shows only the splash until it finishes', async () => {
    sessionStorage.removeItem('splashSeen');
    vi.useFakeTimers();
    try {
      setup();
      expect(screen.queryByRole('banner')).toBeNull();
      expect(screen.getByLabelText(id['splash.loading'])).toBeTruthy();
      act(() => void vi.advanceTimersByTime(INTRO_MS));
      act(() => void vi.advanceTimersByTime(OUTRO_MS));
      expect(screen.getByRole('banner')).toBeTruthy();
      expect(sessionStorage.getItem('splashSeen')).toBe('1');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('App panel error boundary', () => {
  it('a panel that throws shows its fallback while header and other panels render', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    location.hash = '#trains';
    try {
      const store = createStationStore();
      const train = firstSnapshot.trains[0]!;
      store.receive({ ...firstSnapshot, trains: [{ ...train, state: 'bogus' as typeof train.state }] });
      store.setConnection('connected');
      render(
        <I18nProvider initialLang="id">
          <App config={baseConfig} store={store} client={client} />
        </I18nProvider>,
        rootOptions,
      );
      const trains = screen.getByRole('region', { name: id['panel.trains'] });
      expect(within(trains).getByRole('alert')).toHaveTextContent(id['error.panel']);
      expect(within(trains).getByText(id['error.status'])).toBeInTheDocument();
      expect(within(trains).getByRole('button', { name: id['error.reload'] })).toBeInTheDocument();
      const header = screen.getByRole('contentinfo');
      expect(within(header).getByText(id['disclaimer.id'])).toBeVisible();
      const headway = screen.getByRole('region', { name: id['panel.headway'] });
      expect(within(headway).queryByRole('alert')).toBeNull();
      expect(within(headway).getByRole('table')).toBeTruthy();
      const hits = consoleError.mock.calls.filter((args) => args.some((a) => a instanceof Error));
      expect(hits).toHaveLength(1);
    } finally {
      consoleError.mockRestore();
    }
  });
});

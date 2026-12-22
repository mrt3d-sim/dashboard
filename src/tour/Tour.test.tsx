import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import id from '../i18n/id.json';
import { I18nProvider } from '../i18n/I18nProvider';
import { makeSnapshot } from '../state/testMessages';
import { createStationStore } from '../state/store';
import { Tour } from './Tour';
import { useTour } from './useTour';

function Page({ store, shown = true }: { store: ReturnType<typeof createStationStore>; shown?: boolean }) {
  const tour = useTour(store, shown);
  return (
    <I18nProvider initialLang="id">
      <button type="button" onClick={tour.start}>
        help
      </button>
      {tour.open ? <Tour onClose={tour.close} /> : null}
    </I18nProvider>
  );
}

const seeded = () => {
  const store = createStationStore();
  store.receive(makeSnapshot(1));
  return store;
};
const tour = () => screen.queryByRole('dialog');

beforeEach(() => {
  localStorage.clear();
  location.hash = '';
});

describe('the tour opens by itself', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
  const wait = () => act(() => vi.advanceTimersByTime(1000));

  it('once per browser, when the page and its first data are there', () => {
    const store = createStationStore();
    const { rerender, unmount } = render(<Page store={store} shown={false} />);
    act(() => void store.receive(makeSnapshot(1)));
    wait();
    expect(tour()).toBeNull();
    rerender(<Page store={store} />);
    wait();
    expect(tour()).toHaveAccessibleName(id['tour.1.title']);
    expect(tour()).toHaveAccessibleDescription(id['tour.1.body']);
    expect(localStorage.getItem('tour')).toBe('seen');
    unmount();
    render(<Page store={store} />);
    wait();
    expect(tour()).toBeNull();
  });

  it('not on a link to another view, and that visit does not count', () => {
    location.hash = '#facilities/ESC-P2';
    render(<Page store={seeded()} />);
    wait();
    expect(tour()).toBeNull();
    expect(localStorage.getItem('tour')).toBeNull();
  });

  it('not where storage is blocked, and not for a script', () => {
    const blocked = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { unmount } = render(<Page store={seeded()} />);
    wait();
    expect(tour()).toBeNull();
    unmount();
    blocked.mockRestore();
    vi.stubGlobal('navigator', { ...navigator, webdriver: true });
    render(<Page store={seeded()} />);
    wait();
    expect(tour()).toBeNull();
  });
});

describe('the tour', () => {
  it('goes on and back through six steps by keyboard and gives the focus back', async () => {
    const user = userEvent.setup();
    render(<Page store={seeded()} />);
    const help = screen.getByRole('button', { name: 'help' });
    vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
    await user.click(help);
    const next = () => screen.getByRole('button', { name: id['tour.next'] });
    expect(next()).toHaveFocus();
    expect(screen.queryByRole('button', { name: id['tour.back'] })).toBeNull();
    await user.keyboard('{Enter}');
    expect(tour()).toHaveAccessibleName(id['tour.2.title']);
    expect(document.documentElement).toHaveAttribute('data-tour', '2');
    expect(next()).toHaveFocus();
    await user.click(screen.getByRole('button', { name: id['tour.back'] }));
    expect(tour()).toHaveTextContent('Langkah 1 dari 6');
    expect(next()).toHaveFocus();
    for (let n = 0; n < 5; n++) await user.keyboard('{Enter}');
    expect(tour()).toHaveAccessibleName(id['tour.6.title']);
    expect(screen.queryByRole('button', { name: id['tour.skip'] })).toBeNull();
    await user.click(screen.getByRole('button', { name: id['tour.done'] }));
    expect(tour()).toBeNull();
    expect(help).toHaveFocus();
    expect(document.documentElement).not.toHaveAttribute('data-tour');
    vi.restoreAllMocks();
  });

  it('Esc closes it, unless something open took the key', async () => {
    const user = userEvent.setup();
    render(<Page store={seeded()} />);
    await user.click(screen.getByRole('button', { name: 'help' }));
    const menu = (e: KeyboardEvent) => e.preventDefault();
    document.addEventListener('keydown', menu);
    await user.keyboard('{Escape}');
    expect(tour()).not.toBeNull();
    document.removeEventListener('keydown', menu);
    await user.keyboard('{Escape}');
    expect(tour()).toBeNull();
  });
});

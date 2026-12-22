import { createEvent, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppContextProvider } from '../AppContext';
import { readConfig } from '../config';
import { I18nProvider } from '../i18n/I18nProvider';
import { createPlayer, type Player } from '../source/recording';
import { makeSnapshot } from '../state/testMessages';
import { makeApp } from '../testApp';
import { ViewerLink } from './ViewerLink';

const T0 = 1_797_900_000;
const config = readConfig({ VITE_VIEWER_URL: 'http://viewer.test/' }, '');

function link(player: Player | null) {
  render(
    <I18nProvider initialLang="id">
      <AppContextProvider value={makeApp({ config, player })}>
        <ViewerLink focus="ESC-P2">3D</ViewerLink>
      </AppContextProvider>
    </I18nProvider>,
  );
  return screen.getByRole('link', { name: '3D' });
}
const replay = (a: HTMLElement) => new URL((a as HTMLAnchorElement).href).searchParams.get('replay');

beforeEach(() => vi.useFakeTimers({ now: T0 * 1000 }));
afterEach(() => vi.useRealTimers());

describe('ViewerLink', () => {
  it('live: replay=off, in the one 3D tab', () => {
    const a = link(null);
    expect(a).toHaveAttribute('href', 'http://viewer.test/?focus=ESC-P2&replay=off&theme=system&lang=id');
    expect(a).toHaveAttribute('target', 'mrt3d-viewer');
  });

  it.each(['click', 'pointerDown', 'contextMenu'] as const)('recording: the moment of the press (%s)', (press) => {
    const player = createPlayer([makeSnapshot(1)], 1, T0);
    const a = link(player);
    expect(replay(a)).toBe(String(T0));
    player.pause();
    vi.setSystemTime((T0 + 90) * 1000);
    const event = createEvent[press](a);
    // jsdom cannot follow a link.
    a.parentElement!.addEventListener('click', (e) => e.preventDefault(), { once: true });
    fireEvent(a, event);
    expect(replay(a)).toBe(String(T0 + 90));
  });
});

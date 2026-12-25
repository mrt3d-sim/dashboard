import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import id from '../i18n/id.json';
import { I18nProvider } from '../i18n/I18nProvider';
import { INTRO_MS, OUTRO_MS, REDUCED_MS, Splash } from './Splash';
import { useSplashGate } from './useSplashGate';

function mount(reducedMotion = false) {
  const onDone = vi.fn();
  const view = render(
    <I18nProvider initialLang="id">
      <Splash onDone={onDone} reducedMotion={reducedMotion} />
    </I18nProvider>,
  );
  return { onDone, ...view };
}
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const leaving = () => document.querySelector('.splash')!.hasAttribute('data-leaving');

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
});
afterEach(() => vi.useRealTimers());

describe('Splash', () => {
  it('shows the drawing at once, hidden from a screen reader, with the disclaimer, a loading label and busy state', () => {
    const { container } = mount();
    expect(container.querySelectorAll('.splash-mark[aria-hidden="true"] svg')).toHaveLength(5);
    expect(screen.getByText(id['disclaimer.id'])).toBeTruthy();
    expect(screen.queryByText(id['disclaimer.en'])).toBeNull();
    expect(screen.getByLabelText(id['splash.loading']).getAttribute('aria-busy')).toBe('true');
  });

  it('draws the mark, fades it, then is done, once, within 3 s', () => {
    const { onDone } = mount();
    wait(INTRO_MS - 1);
    expect(leaving()).toBe(false);
    wait(1);
    expect(leaving()).toBe(true);
    wait(OUTRO_MS - 1);
    expect(onDone).not.toHaveBeenCalled();
    wait(1);
    expect(onDone).toHaveBeenCalledTimes(1);
    wait(5000);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(INTRO_MS + OUTRO_MS).toBeLessThan(3000);
  });

  it.each(['Escape', 'Enter', ' '])('key %s goes on to the fade', (key) => {
    const { onDone } = mount();
    fireEvent.keyDown(window, { key });
    expect(leaving()).toBe(true);
    expect(onDone).not.toHaveBeenCalled();
    wait(OUTRO_MS);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['the button', () => screen.getByRole('button', { name: id['splash.skip'] })],
    ['anywhere', () => document.querySelector('.splash')!],
  ])('a click on %s skips', (_, target) => {
    const { onDone } = mount();
    fireEvent.click(target());
    wait(OUTRO_MS);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('reduced motion: no fade, done after 1.5 s, or at once when skipped', () => {
    const { onDone, unmount } = mount(true);
    wait(REDUCED_MS - 1);
    expect(onDone).not.toHaveBeenCalled();
    wait(1);
    wait(0);
    expect(onDone).toHaveBeenCalledTimes(1);
    unmount();
    const skipped = mount(true);
    fireEvent.click(screen.getByRole('button', { name: id['splash.skip'] }));
    wait(0);
    expect(skipped.onDone).toHaveBeenCalledTimes(1);
  });
});

describe('useSplashGate', () => {
  it('opens once per session', () => {
    const first = renderHook(() => useSplashGate());
    expect(first.result.current.open).toBe(true);
    act(() => first.result.current.done());
    expect(first.result.current.open).toBe(false);
    expect(sessionStorage.getItem('splashSeen')).toBe('1');
    const second = renderHook(() => useSplashGate());
    expect(second.result.current.open).toBe(false);
  });

  it('opens when storage throws', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { result } = renderHook(() => useSplashGate());
    expect(result.current.open).toBe(true);
    spy.mockRestore();
  });

  it('less motion, asked for by the visitor or the system, stops the animation', () => {
    expect(renderHook(() => useSplashGate()).result.current.reducedMotion).toBe(false);
    document.documentElement.dataset['motion'] = 'less';
    expect(renderHook(() => useSplashGate()).result.current.reducedMotion).toBe(true);
    delete document.documentElement.dataset['motion'];
  });
});

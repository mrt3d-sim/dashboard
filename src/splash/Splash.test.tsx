import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import id from '../i18n/id.json';
import { I18nProvider } from '../i18n/I18nProvider';
import { setTheme } from '../theme/theme';
import { INTRO, OUTRO, SPLASH_HARD_CAP_MS, SPLASH_SPEED } from './markers';
import { Splash } from './Splash';
import { useSplashGate } from './useSplashGate';

type Listener = () => void;
class FakeLottie {
  isLoaded = false;
  listeners = new Map<string, Set<Listener>>();
  setFrame = vi.fn();
  setSegment = vi.fn();
  play = vi.fn();
  addEventListener(type: string, cb: Listener) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)?.add(cb);
  }
  removeEventListener(type: string, cb: Listener) {
    this.listeners.get(type)?.delete(cb);
  }
  emit(type: string) {
    if (type === 'load') this.isLoaded = true;
    for (const cb of [...(this.listeners.get(type) ?? [])]) cb();
  }
}

const h = vi.hoisted(() => ({ props: [] as Record<string, unknown>[], fake: null as unknown }));
const fake = () => h.fake as FakeLottie;
const lastProps = () => h.props[h.props.length - 1] ?? {};

vi.mock('@lottiefiles/dotlottie-react', async () => {
  const React = await import('react');
  return {
    setWasmUrl: vi.fn(),
    DotLottieReact: (props: Record<string, unknown>) => {
      h.props.push(props);
      const cb = props.dotLottieRefCallback as ((d: unknown) => void) | undefined;
      const segment = props.segment as [number, number] | undefined;
      React.useEffect(() => {
        if (segment) (h.fake as FakeLottie).setSegment(segment[0], segment[1]);
      }, [segment]);
      React.useEffect(() => {
        cb?.(h.fake);
        return () => cb?.(null);
      }, [cb]);
      return React.createElement('canvas', { 'data-testid': 'lottie' });
    },
  };
});

function mount(reducedMotion = false) {
  const onDone = vi.fn();
  const view = render(
    <I18nProvider initialLang="id">
      <Splash onDone={onDone} reducedMotion={reducedMotion} />
    </I18nProvider>,
  );
  return { onDone, ...view };
}

beforeEach(() => {
  vi.useFakeTimers();
  h.props.length = 0;
  h.fake = new FakeLottie();
  sessionStorage.clear();
});
afterEach(() => vi.useRealTimers());

describe('Splash', () => {
  it('renders the disclaimer, loading label and busy state; animation hidden', () => {
    mount();
    expect(screen.getByText(id['disclaimer.id'])).toBeTruthy();
    expect(screen.queryByText(id['disclaimer.en'])).toBeNull();
    const region = screen.getByLabelText(id['splash.loading']);
    expect(region.getAttribute('aria-busy')).toBe('true');
    expect(screen.getByTestId('lottie').closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('plays intro segment then outro, then done', () => {
    const { onDone } = mount();
    expect(lastProps().autoplay).toBe(true);
    expect(lastProps().loop).toBe(false);
    expect(lastProps().speed).toBe(SPLASH_SPEED);
    expect(lastProps().segment).toEqual([0, 72]);
    expect(String(lastProps().src)).toContain('splash-light.lottie');
    act(() => fake().emit('load'));
    act(() => fake().emit('complete'));
    expect(fake().setSegment).toHaveBeenCalledWith(120, 135);
    expect(fake().setFrame).toHaveBeenCalledWith(120);
    expect(fake().play).toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
    act(() => fake().emit('complete'));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('plays the dark splash in the dark theme', () => {
    act(() => setTheme('dark'));
    try {
      mount();
      expect(String(lastProps().src)).toContain('splash-dark.lottie');
    } finally {
      act(() => setTheme('system'));
    }
  });

  it('a re-render mid-outro does not reset the segment to intro', () => {
    const { rerender } = mount();
    act(() => fake().emit('load'));
    act(() => fake().emit('complete'));
    const calls = () => fake().setSegment.mock.calls.map((c) => c.join(','));
    expect(calls().at(-1)).toBe('120,135');
    rerender(
      <I18nProvider initialLang="id">
        <Splash onDone={vi.fn()} reducedMotion={false} />
      </I18nProvider>,
    );
    expect(calls().at(-1)).toBe('120,135');
  });

  it('the hard cap leaves room for the whole animation at its playing speed', () => {
    const frames = INTRO[1] - INTRO[0] + (OUTRO[1] - OUTRO[0]);
    expect((frames / 30 / SPLASH_SPEED) * 1000 + 300).toBeLessThan(SPLASH_HARD_CAP_MS);
  });

  it('calls onDone once by the 2300 ms hard cap', () => {
    const { onDone } = mount();
    act(() => void vi.advanceTimersByTime(2299));
    expect(onDone).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(1));
    expect(onDone).toHaveBeenCalledTimes(1);
    act(() => void vi.advanceTimersByTime(5000));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('Esc when player not ready finishes immediately', () => {
    const { onDone } = mount();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it.each(['Escape', 'Enter', ' '])('key %s when ready jumps to outro then done', (key) => {
    const { onDone } = mount();
    act(() => fake().emit('load'));
    fireEvent.keyDown(window, { key });
    expect(fake().setSegment).toHaveBeenCalledWith(120, 135);
    expect(onDone).not.toHaveBeenCalled();
    act(() => fake().emit('complete'));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('Lewati button skips', () => {
    const { onDone } = mount();
    fireEvent.click(screen.getByRole('button', { name: id['splash.skip'] }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('click anywhere skips', () => {
    const { onDone, container } = mount();
    fireEvent.click(container.querySelector('.splash') as Element);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('reduced motion: no autoplay, static frame 72, done after 1500 ms', () => {
    const { onDone } = mount(true);
    expect(lastProps().autoplay).toBe(false);
    act(() => fake().emit('load'));
    expect(fake().setFrame).toHaveBeenCalledWith(72);
    expect(fake().play).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(1499));
    expect(onDone).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(1));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('reduced motion: skip button finishes immediately', () => {
    const { onDone } = mount(true);
    fireEvent.click(screen.getByRole('button', { name: id['splash.skip'] }));
    expect(onDone).toHaveBeenCalledTimes(1);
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

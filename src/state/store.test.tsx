import { act, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { StoreProvider, useStation } from './StoreProvider';
import { createStationStore } from './store';
import { makeDelta, makeSnapshot } from './testMessages';

it('a failing listener does not keep the others from the new state', () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const store = createStationStore();
  const after = vi.fn();
  store.subscribe(() => {
    throw new Error('bad data');
  });
  store.subscribe(after);
  store.setConnection('connected');
  expect(after).toHaveBeenCalledTimes(1);
  expect(log).toHaveBeenCalledTimes(1);
  log.mockRestore();
});

describe('station store', () => {
  it('starts empty and connecting', () => {
    expect(createStationStore().getState()).toEqual({ station: null, connection: 'connecting' });
  });

  it('subscribe fires on receive and setConnection', () => {
    const store = createStationStore();
    const fn = vi.fn();
    const off = store.subscribe(fn);
    expect(store.receive(makeSnapshot()).kind).toBe('applied');
    expect(fn).toHaveBeenCalledTimes(1);
    store.setConnection('connected');
    expect(fn).toHaveBeenCalledTimes(2);
    expect(store.getState().station?.snapshot.seq).toBe(100);
    off();
    store.setConnection('disconnected');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('does not notify on dropped or gap, keeps last good state', () => {
    const store = createStationStore();
    store.receive(makeSnapshot());
    const fn = vi.fn();
    store.subscribe(fn);
    expect(store.receive(makeDelta(100)).kind).toBe('dropped');
    expect(store.receive(makeDelta(105)).kind).toBe('gap');
    store.setConnection('connected');
    store.setConnection('connected');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(store.getState().station?.snapshot.seq).toBe(100);
  });

  it('useStation re-renders only on selected change', () => {
    const store = createStationStore();
    const renders = vi.fn();
    function Probe() {
      const conn = useStation((s) => s.connection);
      renders(conn);
      return null;
    }
    render(
      <StoreProvider store={store}>
        <Probe />
      </StoreProvider>,
    );
    expect(renders).toHaveBeenCalledTimes(1);
    act(() => void store.receive(makeSnapshot()));
    expect(renders).toHaveBeenCalledTimes(1);
    act(() => store.setConnection('connected'));
    expect(renders).toHaveBeenCalledTimes(2);
    expect(renders).toHaveBeenLastCalledWith('connected');
  });
});

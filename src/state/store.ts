import type { StreamMessage } from '../contracts/types';
import { applyMessage, type ApplyResult, type StationState } from './reducer';

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected' | 'mock';

export interface StoreState {
  station: StationState | null;
  connection: ConnectionStatus;
}

/** The one badge count: bell, Insiden and the phone menu. Every incident raises an alert, a crowded platform only an alert. */
export function activeAlertCount({ station }: StoreState): number {
  return station?.alertLog.filter((l) => !l.cleared).length ?? 0;
}

export interface StationStore {
  getState(): StoreState;
  subscribe(fn: () => void): () => void;
  receive(msg: StreamMessage): ApplyResult;
  setConnection(c: ConnectionStatus): void;
}

export function createStationStore(): StationStore {
  let state: StoreState = { station: null, connection: 'connecting' };
  const listeners = new Set<() => void>();

  const set = (next: StoreState): void => {
    state = next;
    for (const fn of [...listeners]) {
      // One listener failing on bad data (a chart recorder) must not keep the others from this state.
      try {
        fn();
      } catch (e) {
        console.error(e);
      }
    }
  };

  return {
    getState: () => state,
    subscribe(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    receive(msg) {
      const result = applyMessage(state.station, msg);
      if (result.kind === 'applied') set({ ...state, station: result.state });
      return result;
    },
    setConnection(c) {
      if (c !== state.connection) set({ ...state, connection: c });
    },
  };
}

import type { History, Snapshot, StreamMessage } from '../contracts/types';
import { applyMessage, type ApplyResult, type StationState } from './reducer';

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected' | 'mock';

/** A state with the 110 minutes before it (platform/contracts/README.md "History"). */
export type Past = Snapshot & { history: History };

export interface StoreState {
  station: StationState | null;
  connection: ConnectionStatus;
  /** What came before this page, or before the recording; `awaited` until the answer for a new connection or a new day, absent when nobody can say. */
  past?: Past | 'awaited' | undefined;
}

const hasPast = (msg: StreamMessage): msg is Past => msg.type === 'snapshot' && msg.history !== undefined;

/** The one badge count: bell, Insiden and the phone menu. Every incident raises an alert, a crowded platform only an alert. */
export function activeAlertCount({ station }: StoreState): number {
  return station?.alertLog.filter((l) => !l.cleared).length ?? 0;
}

export interface StationStore {
  getState(): StoreState;
  subscribe(fn: () => void): () => void;
  receive(msg: StreamMessage): ApplyResult;
  setPast(past: StoreState['past']): void;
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
      if (result.kind === 'applied') set({ ...state, station: result.state, past: hasPast(msg) ? msg : result.anew && state.past ? 'awaited' : state.past });
      return result;
    },
    setPast(past) {
      set({ ...state, past });
    },
    setConnection(c) {
      if (c !== state.connection) set({ ...state, connection: c });
    },
  };
}

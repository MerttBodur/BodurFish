import type { PositionEval } from '../core/types';

export type Evaluate =
  (fen: string, signal: AbortSignal, onProgress: (ev: PositionEval) => void) => Promise<PositionEval>;
export interface AnalystEvents {
  onProgress(fen: string, ev: PositionEval): void;
  onDone(fen: string, ev: PositionEval): void;
  onError(e: unknown): void;
}
export interface LineAnalyst {
  /** Analyzes these positions, the first one first. Replaces the earlier list; an empty list stops. */
  want(fens: readonly string[]): void;
  /** Resolves once nothing is wanted. */
  idle(): Promise<void>;
  listen(events: AnalystEvents): void;
}

const SILENT: AnalystEvents = { onProgress: () => {}, onDone: () => {}, onError: () => {} };

// Promises that all resolve at the next release.
function createGate() {
  let waiting: ReadonlyArray<() => void> = [];
  return {
    wait: () => new Promise<void>(resolve => { waiting = [...waiting, resolve]; }),
    release: () => { waiting.forEach(resolve => resolve()); waiting = []; },
  };
}

export function createLineAnalyst(evaluate: Evaluate): LineAnalyst {
  let wanted: readonly string[] = [];
  let running: { fen: string; stop: AbortController } | null = null;
  let events = SILENT;
  const idleGate = createGate();

  // Makes the running search match the first wanted position. The evaluator runs searches one after
  // another, so the new one can be asked for before the replaced one has ended.
  function follow(): void {
    const fen = wanted[0];
    if (running?.fen !== fen) {
      running?.stop.abort();
      running = null;
      if (fen !== undefined) start(fen);
    }
    if (wanted.length === 0) idleGate.release();
  }

  function start(fen: string): void {
    const search = { fen, stop: new AbortController() };
    running = search;
    // A replaced search can still answer or fail; nothing of it is reported.
    const isCurrent = () => running === search;
    evaluate(fen, search.stop.signal, ev => { if (isCurrent()) events.onProgress(fen, ev); }).then(
      ev => { if (isCurrent()) finish(fen, ev); },
      e => { if (isCurrent()) fail(e); },
    );
  }

  // The list is updated before the listener runs, so it can call want and idle.
  function finish(fen: string, ev: PositionEval): void {
    running = null;
    wanted = wanted.filter(f => f !== fen);
    events.onDone(fen, ev);
    follow();
  }

  function fail(e: unknown): void {
    running = null;
    wanted = [];
    events.onError(e);
    follow();
  }
  return {
    want: fens => { wanted = [...fens]; follow(); },
    idle: () => wanted.length === 0 ? Promise.resolve() : idleGate.wait(),
    listen: listener => { events = listener; },
  };
}

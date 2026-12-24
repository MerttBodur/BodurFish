import type { EngineLine, PositionEval } from '../core/types';

export const ENGINE_NODES = 400_000;
export const ENGINE_ID = `sf19-lite-n${ENGINE_NODES}-pv2-v2`;
const START_TIMEOUT_MS = 60_000;

export interface UciPort {
  send(command: string): void;
  onLine(cb: (line: string) => void): void;
  onError(cb: (e: Error) => void): void;
  close(): void;
}

export class EngineError extends Error {
  constructor(message = 'The chess engine could not start in this browser. Try a recent version of Chrome, Firefox or Safari.') {
    super(message);
    this.name = 'EngineError';
  }
}

const INFO = /^info .*\bscore (cp|mate) (-?\d+)\b.*\bpv (.+)$/;

function parseInfo(line: string): [number, EngineLine] | null {
  const m = INFO.exec(line);
  if (!m || / (lowerbound|upperbound)\b/.test(line)) return null;
  const pv = m[3].trim().split(/\s+/);
  const multipv = Number(/\bmultipv (\d+)/.exec(line)?.[1] ?? 1);
  return [multipv, { move: pv[0], score: { type: m[1] as 'cp' | 'mate', value: Number(m[2]) }, pv }];
}

function depths(history: ReadonlyArray<{ depth: number; move: string }>): { depth: number; bestDepth: number } {
  const last = history[history.length - 1];
  if (!last) return { depth: 0, bestDepth: 0 };
  let first = history.length - 1;
  while (first > 0 && history[first - 1].move === last.move) first--;
  return { depth: last.depth, bestDepth: history[first].depth };
}

export class EngineClient {
  private listener: ((line: string) => void) | null = null;
  private rejectRead: ((e: Error) => void) | null = null;
  private error: EngineError | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  private constructor(private readonly port: UciPort) {
    port.onLine(line => this.listener?.(line));
    port.onError(() => this.fail());
  }

  static async start(port: UciPort): Promise<EngineClient> {
    const client = new EngineClient(port);
    const timer = setTimeout(() => client.fail(), START_TIMEOUT_MS);
    try {
      port.send('uci');
      await client.read(line => line === 'uciok');
      port.send('setoption name MultiPV value 2');
      port.send('setoption name Hash value 32');
      port.send('isready');
      await client.read(line => line === 'readyok');
      return client;
    } catch (e) {
      port.close();
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }

  /** `onProgress` gets the best line each time the running search completes it anew. */
  evaluate(fen: string, signal?: AbortSignal, searchMoves?: readonly string[],
    onProgress?: (ev: PositionEval) => void): Promise<PositionEval> {
    const result = this.queue.then(() => this.run(fen, signal, searchMoves, onProgress));
    this.queue = result.catch(() => {});
    return result;
  }

  close(): void {
    this.fail();
    this.port.close();
  }

  private async run(fen: string, signal?: AbortSignal, searchMoves: readonly string[] = [],
    onProgress?: (ev: PositionEval) => void): Promise<PositionEval> {
    signal?.throwIfAborted();
    this.port.send(`setoption name MultiPV value ${searchMoves.length || 2}`);
    this.port.send('ucinewgame');
    this.port.send('isready');
    await this.read(line => line === 'readyok');
    signal?.throwIfAborted();

    const best = new Map<number, EngineLine>();
    const history: Array<{ depth: number; move: string }> = [];
    const stop = () => this.port.send('stop');
    signal?.addEventListener('abort', stop, { once: true });
    try {
      this.port.send(`position fen ${fen}`);
      this.port.send(`go nodes ${ENGINE_NODES}${searchMoves.length ? ` searchmoves ${searchMoves.join(' ')}` : ''}`);
      await this.read(line => {
        if (line.startsWith('bestmove')) return true;
        const info = parseInfo(line);
        if (!info) return false;
        best.set(info[0], info[1]);
        if (info[0] !== 1) return false;
        history.push({ depth: Number(/\bdepth (\d+)/.exec(line)![1]), move: info[1].move });
        onProgress?.({ lines: [info[1]], ...depths(history) });
        return false;
      });
    } finally {
      signal?.removeEventListener('abort', stop);
    }
    signal?.throwIfAborted();
    const lines = [...best.keys()].sort((a, b) => a - b).map(k => best.get(k)!);
    return { lines, ...depths(history) };
  }

  private read(isDone: (line: string) => boolean): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.error) return reject(this.error);
      const finish = () => { this.listener = null; this.rejectRead = null; };
      this.listener = line => { if (isDone(line)) { finish(); resolve(); } };
      this.rejectRead = e => { finish(); reject(e); };
    });
  }

  private fail(): void {
    this.error ??= new EngineError();
    this.rejectRead?.(this.error);
  }
}

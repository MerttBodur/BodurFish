import type { EngineLine, PositionEval } from '../core/types';

export const ENGINE_NODES = 800_000;
export const ENGINE_ID = `sf19-lite-n${ENGINE_NODES}-pv2`;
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

  evaluate(fen: string, signal?: AbortSignal): Promise<PositionEval> {
    const result = this.queue.then(() => this.run(fen, signal));
    this.queue = result.catch(() => {});
    return result;
  }

  close(): void {
    this.fail();
    this.port.close();
  }

  private async run(fen: string, signal?: AbortSignal): Promise<PositionEval> {
    signal?.throwIfAborted();
    this.port.send('ucinewgame');
    this.port.send('isready');
    await this.read(line => line === 'readyok');
    signal?.throwIfAborted();

    const best = new Map<number, EngineLine>();
    const stop = () => this.port.send('stop');
    signal?.addEventListener('abort', stop, { once: true });
    try {
      this.port.send(`position fen ${fen}`);
      this.port.send(`go nodes ${ENGINE_NODES}`);
      await this.read(line => {
        if (line.startsWith('bestmove')) return true;
        const info = parseInfo(line);
        if (info) best.set(...info);
        return false;
      });
    } finally {
      signal?.removeEventListener('abort', stop);
    }
    signal?.throwIfAborted();
    return { lines: [...best.keys()].sort((a, b) => a - b).map(k => best.get(k)!) };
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

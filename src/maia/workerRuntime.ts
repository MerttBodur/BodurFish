import { MaiaError, type MaiaRuntime } from './maia';

const START_TIMEOUT_MS = 60_000;

export type ToWorker =
  | { type: 'start'; folder: string }
  | { type: 'run'; id: number; tokens: Float32Array; eloSelf: Float32Array; eloOppo: Float32Array; batch: number };

export type FromWorker =
  | { type: 'ready'; downloaded: number }
  | { type: 'failed'; message: string }
  | { type: 'result'; id: number; logits: Float32Array }
  | { type: 'error'; id: number; message: string };

export interface WorkerRuntime extends MaiaRuntime {
  /** Bytes the worker downloaded while starting (model and ONNX Runtime). */
  readonly downloaded: number;
}

interface Pending { resolve(logits: Float32Array): void; reject(e: Error): void }

function startWorker(): Worker {
  try {
    return new Worker(new URL('./maia.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    throw new MaiaError();
  }
}

/**
 * Loads Maia-3 in a worker. Rejects with MaiaError if the worker or the model fails, or after 60 s.
 * run() transfers its arrays to the worker, so the caller's arrays are empty afterwards.
 */
export async function startWorkerRuntime(): Promise<WorkerRuntime> {
  const worker = startWorker();
  const pending = new Map<number, Pending>();
  let nextId = 0;
  let broken: MaiaError | null = null;

  const fail = () => {
    broken ??= new MaiaError();
    worker.terminate();
    for (const p of pending.values()) p.reject(broken);
    pending.clear();
  };

  const run: MaiaRuntime['run'] = (tokens, eloSelf, eloOppo, batch) => new Promise((resolve, reject) => {
    if (broken) return reject(broken);
    const id = nextId++;
    pending.set(id, { resolve, reject });
    const message: ToWorker = { type: 'run', id, tokens, eloSelf, eloOppo, batch };
    worker.postMessage(message, [tokens.buffer, eloSelf.buffer, eloOppo.buffer]);
  });

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { fail(); reject(broken); }, START_TIMEOUT_MS);
    const settle = (result: WorkerRuntime | null) => {
      clearTimeout(timer);
      if (result) resolve(result); else { fail(); reject(broken); }
    };
    // After 'ready' the start promise is settled, so a later error only rejects the runs in flight.
    worker.addEventListener('error', e => { console.error('Maia-3 worker:', e.message); settle(null); });
    worker.addEventListener('message', (e: MessageEvent<FromWorker>) => {
      const msg = e.data;
      if (msg.type === 'ready') return settle({ run, downloaded: msg.downloaded });
      if (msg.type === 'failed') { console.error('Maia-3 failed to load:', msg.message); return settle(null); }
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.type === 'result') return p?.resolve(msg.logits);
      console.error('Maia-3 run failed:', msg.message);
      p?.reject(new MaiaError());
    });
    const start: ToWorker = { type: 'start', folder: new URL('maia/', document.baseURI).href };
    worker.postMessage(start);
  });
}

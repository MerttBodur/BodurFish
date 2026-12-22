/// <reference lib="webworker" />
// Runs Maia-3 with ONNX Runtime (wasm backend, one thread). Protocol: see workerRuntime.ts.
import * as ort from 'onnxruntime-web/wasm';
import { MAIA_MOVES } from './encoding';
import type { FromWorker, ToWorker } from './workerRuntime';

const MODEL_FILE = 'maia3-5m.fp16.onnx';
const scope = self as unknown as DedicatedWorkerGlobalScope;
let session: ort.InferenceSession | null = null;

const post = (message: FromWorker, transfer: Transferable[] = []) => scope.postMessage(message, transfer);
const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Bytes this worker fetched (the model and the ONNX Runtime files). */
function downloaded(): number {
  return performance.getEntriesByType('resource')
    .reduce((sum, entry) => sum + (entry as PerformanceResourceTiming).transferSize, 0);
}

async function start(folder: string): Promise<void> {
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = folder;
  session = await ort.InferenceSession.create(new URL(MODEL_FILE, folder).href, {
    executionProviders: ['wasm'],
    graphOptimizationLevel: 'basic',
  });
  post({ type: 'ready', downloaded: downloaded() });
}

async function run(id: number, tokens: Float32Array, eloSelf: Float32Array, eloOppo: Float32Array, batch: number) {
  if (!session) throw new Error('Maia-3 is not loaded');
  const out = await session.run({
    tokens: new ort.Tensor('float32', tokens, [batch, 64, 12]),
    elo_self: new ort.Tensor('float32', eloSelf, [batch]),
    elo_oppo: new ort.Tensor('float32', eloOppo, [batch]),
  }, ['logits_move']);
  const logits = out.logits_move.data as Float32Array;
  if (logits.length !== batch * MAIA_MOVES) throw new Error(`logits_move has ${logits.length} values`);
  post({ type: 'result', id, logits }, [logits.buffer]);
}

scope.addEventListener('message', (e: MessageEvent<ToWorker>) => {
  const msg = e.data;
  if (msg.type === 'start') {
    start(msg.folder).catch(err => post({ type: 'failed', message: messageOf(err) }));
  } else {
    run(msg.id, msg.tokens, msg.eloSelf, msg.eloOppo, msg.batch)
      .catch(err => post({ type: 'error', id: msg.id, message: messageOf(err) }));
  }
});

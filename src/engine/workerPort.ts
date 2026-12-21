import type { UciPort } from './engineClient';

export function workerPort(url: string): UciPort {
  const worker = new Worker(url);
  return {
    send: command => worker.postMessage(command),
    onLine: cb => worker.addEventListener('message', e => { if (typeof e.data === 'string') cb(e.data); }),
    onError: cb => worker.addEventListener('error', e => cb(new Error(e.message))),
    close: () => worker.terminate(),
  };
}

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { createInterface } from 'node:readline';
import type { UciPort } from '../../src/engine/engineClient';

const require = createRequire(import.meta.url);

export function nodePort(kind: 'lite-single' | 'single' = 'lite-single'): UciPort {
  const child = spawn(process.execPath, [require('stockfish').findEngine(kind)]);
  const lines = createInterface({ input: child.stdout });
  return {
    send: command => { child.stdin.write(command + '\n'); },
    onLine: cb => { lines.on('line', cb); },
    onError: cb => {
      child.on('error', cb);
      child.on('exit', code => { if (code) cb(new Error(`Stockfish exited with code ${code}`)); });
    },
    close: () => { child.kill(); },
  };
}

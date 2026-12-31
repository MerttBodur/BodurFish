import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { createRequire } from 'node:module';
import { createInterface, type Interface } from 'node:readline';
import type { Score } from '../../src/core/types';

const require = createRequire(import.meta.url);

export interface Variation {
  score: Score;
  depth: number;
  moves: string[];
}

export interface Search {
  best: string | null;
  lines: Variation[];
}

interface Query {
  finish(line: string): void;
  fail(error: Error): void;
}

export class PuzzleEngine {
  private pending: Query | null = null;
  private error: Error | null = null;
  private readonly output: Interface;
  private readonly child: ChildProcessWithoutNullStreams;
  name = '';
  private pv = 0;

  constructor(executable?: string) {
    const sf = executable ? [executable, [] as string[]] as const
      : [process.execPath, [require('stockfish').findEngine('single') as string]] as const;
    this.child = spawn(sf[0], sf[1], { windowsHide: true });
    this.output = createInterface({ input: this.child.stdout });
    this.output.on('line', line => this.pending?.finish(line));
    this.child.on('error', error => this.fail(error));
    this.child.stdin.on('error', error => this.fail(error));
    this.child.on('exit', (code, signal) => this.fail(new Error('Stockfish exited: ' + (signal ?? code))));
    this.child.stderr.on('data', data => process.stderr.write(data));
  }

  async start(elo?: number): Promise<void> {
    const lines = await this.exchange(['uci'], line => line === 'uciok');
    this.name = lines.find(line => line.startsWith('id name '))?.slice(8) ?? 'Stockfish';
    const options = [
      'setoption name Threads value 1', 'setoption name Hash value 32',
      'setoption name UCI_LimitStrength value ' + (elo !== undefined),
    ];
    if (elo !== undefined) {
      const range = lines.find(line => line.startsWith('option name UCI_Elo '))?.match(/min (\d+) max (\d+)/);
      if (!range || elo < Number(range[1]) || elo > Number(range[2])) {
        throw new Error(this.name + ' does not support UCI_Elo ' + elo);
      }
      options.push('setoption name UCI_Elo value ' + elo);
    }
    await this.ready(options);
  }

  async reset(): Promise<void> { await this.ready(['ucinewgame']); }

  async search(history: readonly string[], limit: string, count = 1, fen?: string): Promise<Search> {
    if (count !== this.pv) {
      await this.ready(['setoption name MultiPV value ' + count]);
      this.pv = count;
    }
    const start = fen ? 'fen ' + fen : 'startpos';
    const position = 'position ' + start + (history.length ? ' moves ' + history.join(' ') : '');
    const output = await this.exchange([position, 'go ' + limit], line => line.startsWith('bestmove '));
    return parseSearch(output, count);
  }

  close(): void {
    this.output.close();
    this.child.kill();
  }

  private fail(error: Error): void {
    this.error ??= error;
    this.pending?.fail(this.error);
  }

  private async ready(commands: string[]): Promise<void> {
    await this.exchange([...commands, 'isready'], line => line === 'readyok');
  }

  private exchange(commands: string[], done: (line: string) => boolean): Promise<string[]> {
    if (this.error) return Promise.reject(this.error);
    if (this.pending) return Promise.reject(new Error('An engine search is still running'));
    return new Promise((resolve, reject) => {
      const lines: string[] = [];
      const timeout = setTimeout(() => {
        this.fail(new Error('Stockfish timed out running ' + commands.at(-1)));
        this.close();
      }, 180_000);
      const finish = () => { clearTimeout(timeout); this.pending = null; };
      this.pending = {
        finish: line => {
          lines.push(line);
          if (done(line)) { finish(); resolve(lines); }
        },
        fail: error => { finish(); reject(error); },
      };
      this.child.stdin.write(commands.join('\n') + '\n');
    });
  }
}

/** Compare alternatives from the same, latest fully completed MultiPV depth. */
export function parseSearch(output: string[], count: number): Search {
  const depths = new Map<number, Map<number, Variation>>();
  for (const line of output) {
    if (/\b(?:lowerbound|upperbound)\b/.test(line)) continue;
    const info = /^info depth (\d+).*?\bmultipv (\d+).*?\bscore (cp|mate) (-?\d+)\b.*?\bpv (.+)$/.exec(line);
    if (!info) continue;
    const [, d, pv, kind, value, moves] = info;
    const depth = Number(d);
    const variations = depths.get(depth) ?? new Map<number, Variation>();
    variations.set(Number(pv), { depth, score: { type: kind as Score['type'], value: Number(value) }, moves: moves.split(' ') });
    depths.set(depth, variations);
  }
  const result = [...depths].filter(([, variations]) => variations.size >= count).sort(([a], [b]) => b - a)[0]?.[1];
  const best = output.at(-1)?.split(' ')[1];
  return {
    best: best && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(best) ? best : null,
    lines: result ? [...result].sort(([a], [b]) => a - b).map(([, variation]) => variation) : [],
  };
}

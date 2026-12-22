// Speed page for Maia-3: load time, time per position with all 21 levels, download size, and a check
// against the original Maia-3. Plain text only, so it also works as a quick check on a phone.
import operaPgn from '../tests/fixtures/opera.pgn?raw';
import reference from '../tests/fixtures/maia-reference.json';
import { LEVELS } from './core/moveRating';
import { parseGame } from './core/pgn';
import { Maia } from './maia/maia';
import { startWorkerRuntime } from './maia/workerRuntime';

const PARITY_LIMIT = 0.01;
const out = document.getElementById('out')!;

function say(text: string): void {
  const line = document.createElement('p');
  line.textContent = text;
  out.append(line);
}

const ms = (t: number) => `${Math.round(t)} ms`;
const mb = (bytes: number) => `${(bytes / 1_000_000).toFixed(1)} MB`;

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

async function timePositions(maia: Maia, fens: readonly string[]): Promise<number[]> {
  const times: number[] = [];
  for (const fen of fens) {
    const t0 = performance.now();
    await maia.chances(fen, LEVELS);
    times.push(performance.now() - t0);
  }
  return times;
}

async function worstDifference(maia: Maia): Promise<number> {
  const { fen, elo, top } = reference[0] as { fen: string; elo: number; top: [string, number][] };
  const chances = await maia.chances(fen, [elo]);
  return Math.max(...top.map(([uci, p]) => Math.abs((chances.get(uci)?.[0] ?? Infinity) - p)));
}

function pageDownloaded(): number {
  return performance.getEntriesByType('resource')
    .reduce((sum, entry) => sum + (entry as PerformanceResourceTiming).transferSize, 0);
}

async function main(): Promise<void> {
  const fens = parseGame(operaPgn).moves.map(m => m.fenBefore);
  say(`Running: load, one warm-up, then ${fens.length} positions...`);

  const t0 = performance.now();
  const runtime = await startWorkerRuntime();
  say(`Model loaded in ${ms(performance.now() - t0)}`);

  const maia = new Maia(runtime);
  await maia.chances(fens[0], LEVELS);              // warm-up
  const times = await timePositions(maia, fens);
  say(`Median per position, ${LEVELS.length} levels: ${ms(median(times))} (slowest ${ms(Math.max(...times))}, ${fens.length} positions)`);

  const worst = await worstDifference(maia);
  say(`Matches the original: ${worst <= PARITY_LIMIT ? 'yes' : 'no'} (worst difference ${worst.toFixed(6)})`);
  say(`Downloaded: ${mb(pageDownloaded() + runtime.downloaded)}`);
}

main().catch((e: unknown) => {
  console.error(e);
  say(`Failed: ${e instanceof Error ? e.message : String(e)}`);
});

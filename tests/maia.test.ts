import { readFileSync } from 'node:fs';
import { beforeAll, expect, test, vi } from 'vitest';
import { Chess } from 'chess.js';
import { Maia, type MaiaRuntime } from '../src/maia/maia';
import { nodeMaia } from './support/nodeMaia';

interface ReferenceRow { fen: string; elo: number; top: [string, number][] }

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const reference: ReferenceRow[] = JSON.parse(
  readFileSync(new URL('./fixtures/maia-reference.json', import.meta.url), 'utf8'),
);

function AFTER(sans: string): string {
  const chess = new Chess();
  for (const san of sans.split(' ')) chess.move(san);
  return chess.fen();
}

let maia: Maia;
beforeAll(async () => { maia = new Maia(await nodeMaia()); }, 60_000);

test('every legal move gets a chance, and each level sums to 1', async () => {
  const c = await maia.chances(START, [600, 1500, 2600]);
  expect(c.size).toBe(20);
  for (const i of [0, 1, 2]) expect([...c.values()].reduce((s, v) => s + v[i], 0)).toBeCloseTo(1, 5);
});

test('a weak player usually recaptures the pawn', async () => {
  const c = await maia.chances(AFTER('e4 d5 exd5'), [600]);
  expect(c.get('d8d5')![0]).toBeGreaterThan(0.3);
});

test('strong players find mate in one more often', async () => {
  const p = (await maia.chances('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', [600, 2600])).get('d1d8')!;
  expect(p[1]).toBeGreaterThan(0.5);
  expect(p[1]).toBeGreaterThanOrEqual(p[0]);
});

test('the only legal move has chance 1', async () => {
  expect((await maia.chances('7k/8/8/8/8/8/r7/7K w - - 0 1', [1500])).get('h1g1')).toEqual([1]);
});

test('matches the original Maia-3 within 0.01', async () => {
  for (const { fen, elo, top } of reference) {
    const c = await maia.chances(fen, [elo]);
    for (const [uci, p] of top) expect(Math.abs(c.get(uci)![0] - p)).toBeLessThanOrEqual(0.01);
  }
}, 60_000);

test('an aborted signal rejects with AbortError and never runs the model', async () => {
  const runtime: MaiaRuntime = { run: vi.fn(async () => new Float32Array(0)) };
  const controller = new AbortController();
  controller.abort();
  await expect(new Maia(runtime).chances(START, [1500], controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
  expect(runtime.run).not.toHaveBeenCalled();
});

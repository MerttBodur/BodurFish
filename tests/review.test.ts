import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { Chess } from 'chess.js';
import { parseGame } from '../src/core/pgn';
import { isCurrentReview, REVIEW_VERSION, reviewGame, type Evaluator } from '../src/core/review';
import type { EvalCache, GameReview, PositionEval } from '../src/core/types';
import { EngineClient } from '../src/engine/engineClient';
import { nodePort } from './support/nodePort';

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const signal = () => new AbortController().signal;
const memoryCache = (): EvalCache => {
  const m = new Map<string, PositionEval>();
  return { get: async k => m.get(k), put: async (k, v) => { m.set(k, v); } };
};
const knightShuffle = (n: number) => {
  const cycle = ['Nf3', 'Nf6', 'Ng1', 'Ng8'];
  return Array.from({ length: n }, (_, i) => (i % 2 === 0 ? `${i / 2 + 1}. ` : '') + cycle[i % 4]).join(' ') + ' *';
};

// Every position scores 0 for the side to move; the "best" move is the first legal one.
function fakeEngine(onEvaluate: (fen: string) => void = () => {}): Evaluator & { fens: string[] } {
  const fens: string[] = [];
  return {
    fens,
    async evaluate(fen) {
      fens.push(fen);
      onEvaluate(fen);
      const m = new Chess(fen).moves({ verbose: true })[0];
      return { depth: 20, bestDepth: 20, lines: [{ move: m.lan, score: { type: 'cp', value: 0 }, pv: [m.lan] }] };
    },
  };
}

// Like fakeEngine, but every position scores +50 centipawns for the side to move.
function fiftyEngine(): Evaluator {
  return {
    async evaluate(fen) {
      const m = new Chess(fen).moves({ verbose: true })[0];
      return { depth: 20, bestDepth: 20, lines: [{ move: m.lan, score: { type: 'cp', value: 50 }, pv: [m.lan] }] };
    },
  };
}

let engine: EngineClient;
beforeAll(async () => { engine = await EngineClient.start(nodePort()); }, 60_000);
afterAll(() => engine?.close());

test('the Opera Game', async () => {
  const r = await reviewGame(parseGame(fixture('opera.pgn')), { engine, cache: memoryCache() }, () => {}, signal());
  expect(r.opening).toEqual({ eco: 'C41', name: 'Philidor Defense' });
  expect(r.moves).toHaveLength(33);
  expect(r.moves[0].label).toBe('Book');
  for (const ply of [19, 25, 31]) expect(r.moves[ply - 1].label).toBe('Brilliant'); // Nxb5, Rxd7, Qb8+
  expect(r.moves[32]).toMatchObject({ san: 'Rd8#', loss: 0, after: 1 });
  expect(r.accuracy.w!).toBeGreaterThan(r.accuracy.b!);
}, 120_000);

test('special-moves.pgn gives 15 labeled moves', async () => {
  const fake = fakeEngine();
  const r = await reviewGame(parseGame(fixture('special-moves.pgn')), { engine: fake, cache: memoryCache() }, () => {}, signal());
  expect(r.moves).toHaveLength(15);
  expect(r.moves.every(m => m.label)).toBe(true);
  expect(fake.fens).toHaveLength(16);
  expect(new Set(fake.fens).size).toBe(16);
});

test('progress starts at 0, ends at total, and never goes down', async () => {
  const seen: [number, number][] = [];
  await reviewGame(parseGame(fixture('special-moves.pgn')), { engine: fakeEngine(), cache: memoryCache() },
    (done, total) => seen.push([done, total]), signal());
  expect(seen[0]).toEqual([0, 16]);
  expect(seen.at(-1)).toEqual([16, 16]);
  for (let i = 1; i < seen.length; i++) expect(seen[i][0]).toBeGreaterThanOrEqual(seen[i - 1][0]);
});

test('a second review of the same game makes no engine calls', async () => {
  const cache = memoryCache();
  const game = parseGame(fixture('special-moves.pgn'));
  await reviewGame(game, { engine: fakeEngine(), cache }, () => {}, signal());
  const second = fakeEngine();
  await reviewGame(game, { engine: second, cache }, () => {}, signal());
  expect(second.fens).toHaveLength(0);
});

test('two games that reach the same position by different moves share the saved result', async () => {
  const cache = memoryCache();
  await reviewGame(parseGame('1. Nf3 d5 2. g3 *'), { engine: fakeEngine(), cache }, () => {}, signal());
  const second = fakeEngine();
  await reviewGame(parseGame('1. g3 d5 2. Nf3 *'), { engine: second, cache }, () => {}, signal());
  expect(second.fens).toHaveLength(2); // after 1. g3 and after 1. g3 d5; start and final positions are shared
});

test('an abort during move 5 rejects with AbortError and starts no further evaluation', async () => {
  const c = new AbortController();
  const fake = fakeEngine(() => { if (fake.fens.length === 5) c.abort(); });
  await expect(reviewGame(parseGame(fixture('special-moves.pgn')), { engine: fake, cache: memoryCache() }, () => {}, c.signal))
    .rejects.toMatchObject({ name: 'AbortError' });
  expect(fake.fens).toHaveLength(5);
});

test('a final checkmate counts as 1 for the winner, and a final stalemate as 0.5', async () => {
  const mateEngine = fakeEngine();
  const mate = await reviewGame(parseGame('1. f3 e5 2. g4 Qh4# 0-1'), { engine: mateEngine, cache: memoryCache() }, () => {}, signal());
  expect(mate.moves.at(-1)).toMatchObject({ after: 1 });
  expect(mateEngine.fens).toHaveLength(4);

  const staleEngine = fakeEngine();
  const stale = await reviewGame(parseGame('1. e3 a5 2. Qh5 Ra6 3. Qxa5 h5 4. h4 Rah6 5. Qxc7 f6 6. Qxd7+ Kf7 7. Qxb7 Qd3 '
    + '8. Qxb8 Qh7 9. Qxc8 Kg6 10. Qe6 1/2-1/2'), { engine: staleEngine, cache: memoryCache() }, () => {}, signal());
  expect(stale.moves.at(-1)).toMatchObject({ after: 0.5 });
  expect(staleEngine.fens).toHaveLength(19);
});

test('a game that continues past 100 half-moves without a capture still labels every move', async () => {
  const r = await reviewGame(parseGame(knightShuffle(120)), { engine: fakeEngine(), cache: memoryCache() }, () => {}, signal());
  expect(r.moves).toHaveLength(120);
  expect(r.moves.every(m => m.label)).toBe(true);
});

test('book ends for good', async () => {
  const r = await reviewGame(parseGame('1. Nf3 Nf6 2. Ng1 Ng8 3. e4 *'), { engine: fakeEngine(), cache: memoryCache() }, () => {}, signal());
  expect(r.moves[0].label).toBe('Book');
  expect(r.moves[2].label).not.toBe('Book');
  expect(r.moves[4].label).not.toBe('Book'); // the 1. e4 position again, but the game already left the book
});

test('each move keeps the engine lines and the score after it, from White\'s side', async () => {
  const r = await reviewGame(parseGame(fixture('special-moves.pgn')), { engine: fiftyEngine(), cache: memoryCache() }, () => {}, signal());
  expect(r.version).toBe(REVIEW_VERSION);
  expect(r.startEval).toEqual({ type: 'cp', value: 50 });
  expect(r.moves[0].evalAfter).toEqual({ type: 'cp', value: -50 });  // Black to move after 1. e4
  expect(r.moves[1].evalAfter).toEqual({ type: 'cp', value: 50 });
  expect(r.moves[0].bestLine[0]).toBe(new Chess(r.moves[0].fenBefore).moves({ verbose: true })[0].lan);
  expect(r.moves[0].lineAfter.length).toBeGreaterThan(0);
});

test('a move that ends the game has no score and no line after it', async () => {
  const r = await reviewGame(parseGame('1. f3 e5 2. g4 Qh4# 0-1'), { engine: fakeEngine(), cache: memoryCache() }, () => {}, signal());
  expect(r.moves[3]).toMatchObject({ evalAfter: null, lineAfter: [] });
});

test('a game that Black starts gives each side its own accuracy', async () => {
  // White is winning until 24. Rh8, which gives half a point away; Black only plays best moves.
  const whiteWins = async (fen: string): Promise<PositionEval> => {
    const m = new Chess(fen).moves({ verbose: true })[0];
    const value = Number(fen.split(' ')[5]) > 24 || (fen.includes(' b ') && fen.split(' ')[5] === '24') ? 0 : 1000;
    return { depth: 20, bestDepth: 20,
      lines: [{ move: m.lan, score: { type: 'cp', value: fen.includes(' w ') ? value : -value }, pv: [m.lan] }] };
  };
  const game = parseGame('[FEN "4k3/8/8/8/8/8/8/4K2R b - - 5 23"]\n\n23... Kd7 24. Rh8 Kc7 *');
  const r = await reviewGame(game, { engine: { evaluate: whiteWins }, cache: memoryCache() }, () => {}, signal());
  expect(r.accuracy.b).toBe(100);
  expect(r.accuracy.w!).toBeLessThan(50);
  expect(r.startEval).toEqual({ type: 'cp', value: 1000 });
});

test('isCurrentReview tells old saved reviews apart', () => {
  expect(isCurrentReview({ version: REVIEW_VERSION } as GameReview)).toBe(true);
  expect(isCurrentReview({} as GameReview)).toBe(false);
});

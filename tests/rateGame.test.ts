import { afterAll, beforeAll, expect, test } from 'vitest';
import { Chess } from 'chess.js';
import { parseGame } from '../src/core/pgn';
import { rateGame, rateTurn, type RatingDeps } from '../src/core/rateGame';
import { reviewGame, type Evaluator } from '../src/core/review';
import { expectedPoints } from '../src/core/score';
import type { EngineLine, EvalCache, HumanModel, PositionEval } from '../src/core/types';
import { EngineClient } from '../src/engine/engineClient';
import { Maia } from '../src/maia/maia';
import { nodeMaia } from './support/nodeMaia';
import { nodePort } from './support/nodePort';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const signal = () => new AbortController().signal;
const memoryCache = (): EvalCache => {
  const m = new Map<string, PositionEval>();
  return { get: async k => m.get(k), put: async (k, v) => { m.set(k, v); } };
};
const line = (move: string, cp: number): EngineLine => ({ move, score: { type: 'cp', value: cp }, pv: [move] });
const flat = (n: number) => Array.from({ length: 21 }, () => n);

interface Call { fen: string; searchMoves?: readonly string[] }
function fakeEngine(lines: EngineLine[], search: EngineLine[] = [], bestDepth = 20) {
  const calls: Call[] = [];
  const engine: Evaluator = {
    async evaluate(fen, _s, searchMoves) {
      calls.push({ fen, searchMoves });
      return { depth: 20, bestDepth, lines: searchMoves ? search : lines };
    },
  };
  return { engine, calls };
}
const fakeMaia = (table: Record<string, number>): HumanModel => ({
  async chances() { return new Map(Object.entries(table).map(([m, c]) => [m, flat(c)])); },
});
const deps = (engine: Evaluator, maia: HumanModel): RatingDeps => ({ engine, maia, cache: memoryCache() });

test('three equal moves share the chance', async () => {
  const maia = fakeMaia({ e2e4: 0.3, d2d4: 0.3, g1f3: 0.3 });
  const same = fakeEngine([line('e2e4', 0), line('d2d4', 0)], [line('g1f3', 0)]);
  const r = await rateTurn(START, { uci: 'e2e4', after: 0.5 }, deps(same.engine, maia), signal());
  expect(r.rating).toEqual({ level: 600 });
  const worse = fakeEngine([line('e2e4', 0), line('d2d4', -200)], [line('g1f3', -200)]);
  const w = await rateTurn(START, { uci: 'e2e4', after: 0.5 }, deps(worse.engine, maia), signal());
  expect(w.rating).toEqual({ band: '2600+' });
});

test('the engine is asked only about new, likely moves', async () => {
  const maia = fakeMaia({ a2a3: 0.5, b2b3: 0.2, c2c3: 0.1, d2d3: 0.06, e2e3: 0.05, f2f3: 0.04 });
  const { engine, calls } = fakeEngine([line('e2e4', 0), line('d2d4', 0)], []);
  await rateTurn(START, { uci: 'e2e4', after: 0.5 }, deps(engine, maia), signal());
  expect(calls[1].searchMoves).toEqual(['a2a3', 'b2b3', 'c2c3', 'd2d3']);
});

test('no candidate search when every likely move is already scored', async () => {
  const maia = fakeMaia({ e2e4: 0.5, d2d4: 0.4, a2a3: 0.04 });
  const { engine, calls } = fakeEngine([line('e2e4', 0), line('d2d4', 0)]);
  await rateTurn(START, { uci: 'e2e4', after: 0.5 }, deps(engine, maia), signal());
  expect(calls).toHaveLength(1);
});

test('heroic needs a low chance at 2600 and a deep search', async () => {
  const maia = fakeMaia({ e2e4: 0.03, d2d4: 0.97 });
  const deep = fakeEngine([line('e2e4', 0), line('d2d4', -300)], [], 20);
  const h = await rateTurn(START, { uci: 'e2e4', after: 0.5 }, deps(deep.engine, maia), signal());
  expect(h).toMatchObject({ heroic: true, rating: { band: '2900+' } });
  const shallow = fakeEngine([line('e2e4', 0), line('d2d4', -300)], [], 12);
  const s = await rateTurn(START, { uci: 'e2e4', after: 0.5 }, deps(shallow.engine, maia), signal());
  expect(s).toMatchObject({ heroic: false, rating: { band: '2600+' } });
});

test("a missed group costs the played move's loss", async () => {
  const maia = fakeMaia({ e2e4: 0.5, d2d4: 0.5 });
  const { engine } = fakeEngine([line('e2e4', 100), line('d2d4', 100)]);
  const r = await rateTurn(START, { uci: 'a2a3', after: 0.441 }, deps(engine, maia), signal());
  expect(r.found).toBe(false);
  expect(r.missCost).toBeCloseTo(0.15, 2);
});

test('a found move costs the gap to the best move outside the group', async () => {
  const maia = fakeMaia({ e2e4: 0.5, d2d4: 0.5 });
  const { engine } = fakeEngine([line('e2e4', 100), line('d2d4', 0)]);
  const r = await rateTurn(START, { uci: 'e2e4', after: expectedPoints({ type: 'cp', value: 100 }) }, deps(engine, maia), signal());
  expect(r.found).toBe(true);
  expect(r.missCost).toBeCloseTo(0.091, 2);
  const forced = fakeEngine([line('e2e4', 100)]);
  const f = await rateTurn(START, { uci: 'e2e4', after: expectedPoints({ type: 'cp', value: 100 }) }, deps(forced.engine, maia), signal());
  expect(f.missCost).toBe(0);
});

test("the engine's best move is found even when the next search scores it lower", async () => {
  // 7rzcutsf, 24. Ke3: 0 cp before the move, but -65 cp in the search of the next position.
  const fen = 'r4r1k/1p2Np2/p2p1np1/2p5/Q1P1P2p/3B1P2/PP2K1q1/R6R w - - 2 24';
  const { engine } = fakeEngine([line('e2e3', 0), line('e2d1', -629)]);
  const after = expectedPoints({ type: 'cp', value: -65 });
  const r = await rateTurn(fen, { uci: 'e2e3', after }, deps(engine, fakeMaia({ e2e3: 0.3, e2d1: 0.7 })), signal());
  expect(r.found).toBe(true);
  expect(r.missCost).toBeCloseTo(0.5 - expectedPoints({ type: 'cp', value: -629 }), 4);
});

// Every position: the first two legal moves at 0 cp; Maia spreads evenly over the legal moves.
function gameFakes(onSee: (fen: string) => void = () => {}) {
  const calls: Call[] = [];
  const engine: Evaluator = {
    async evaluate(fen, _s, searchMoves) {
      calls.push({ fen, searchMoves });
      onSee(fen);
      const moves = new Chess(fen).moves({ verbose: true }).map(m => m.lan);
      const chosen = searchMoves ? [...searchMoves] : moves.slice(0, 2);
      return { depth: 20, bestDepth: 20, lines: chosen.map(m => line(m, 0)) };
    },
  };
  const maiaCalls: string[] = [];
  const maia: HumanModel = {
    async chances(fen) {
      maiaCalls.push(fen);
      onSee(fen);
      const moves = new Chess(fen).moves({ verbose: true }).map(m => m.lan);
      return new Map(moves.map(m => [m, flat(1 / moves.length)]));
    },
  };
  return { engine, maia, calls, maiaCalls };
}
const PGN = '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 *';

test('rateGame rates every move, reports progress, and reuses the label pass evaluations', async () => {
  const f = gameFakes();
  const cache = memoryCache();
  const review = await reviewGame(parseGame(PGN), { engine: f.engine, cache }, () => {}, signal());
  const plainBefore = f.calls.length;
  const progress: [number, number][] = [];
  const ratings = await rateGame(review, { engine: f.engine, maia: f.maia, cache }, (d, t) => progress.push([d, t]), signal());
  expect(ratings).toHaveLength(6);
  expect(progress).toEqual([0, 1, 2, 3, 4, 5, 6].map(d => [d, 6]));
  expect(f.calls.slice(plainBefore).filter(c => !c.searchMoves)).toHaveLength(0);
});

test('an abort during move 3 rejects with AbortError and asks nothing more', async () => {
  const c = new AbortController();
  let moveThree = '';
  const review = await reviewGame(parseGame(PGN), { engine: gameFakes().engine, cache: memoryCache() }, () => {}, signal());
  moveThree = review.moves[2].fenBefore;
  const f = gameFakes(fen => { if (fen === moveThree) c.abort(); });
  await expect(rateGame(review, { engine: f.engine, maia: f.maia, cache: memoryCache() }, () => {}, c.signal))
    .rejects.toMatchObject({ name: 'AbortError' });
  const engineAfter = f.calls.length;
  const maiaAfter = f.maiaCalls.length;
  await new Promise(r => setTimeout(r, 20));
  expect(f.calls.length).toBe(engineAfter);
  expect(f.maiaCalls.length).toBe(maiaAfter);
  expect(f.calls.every(call => call.fen !== review.moves[3].fenBefore)).toBe(true);
  expect(f.maiaCalls.every(fen => fen !== review.moves[3].fenBefore)).toBe(true);
});

let engine: EngineClient;
let maia: Maia;
beforeAll(async () => {
  engine = await EngineClient.start(nodePort());
  maia = new Maia(await nodeMaia());
}, 60_000);
afterAll(() => engine?.close());

test('the recapture after 1. e4 d5 2. exd5 rates 1000 or less', async () => {
  const chess = new Chess();
  for (const san of ['e4', 'd5', 'exd5']) chess.move(san);
  const fen = chess.fen();
  const cache = memoryCache();
  const ev = await engine.evaluate(fen);
  const recapture = ev.lines.find(l => l.move === 'd8d5');
  const after = expectedPoints(recapture?.score ?? { type: 'cp', value: 0 });
  const r = await rateTurn(fen, { uci: 'd8d5', after }, { engine, maia, cache }, signal());
  expect('level' in r.rating && r.rating.level <= 1000).toBe(true);
}, 120_000);

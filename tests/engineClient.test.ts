import { afterAll, beforeAll, expect, test } from 'vitest';
import { evaluateCached } from '../src/core/review';
import type { PositionEval } from '../src/core/types';
import { EngineClient, EngineError, type UciPort } from '../src/engine/engineClient';
import { nodePort } from './support/nodePort';

const FEN = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2';
const MATE_IN_ONE = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1';

let engine: EngineClient;
beforeAll(async () => { engine = await EngineClient.start(nodePort()); }, 60_000);
afterAll(() => engine?.close());

test('finds mate in one', async () => {
  const r = await engine.evaluate(MATE_IN_ONE);
  expect(r.lines).toHaveLength(2);
  expect(r.lines[0]).toMatchObject({ move: 'd1d8', score: { type: 'mate', value: 1 } });
}, 30_000);
test('one legal move gives one line', async () => {
  const r = await engine.evaluate('7k/8/8/8/8/8/r7/7K w - - 0 1');
  expect(r.lines.map(l => l.move)).toEqual(['h1g1']);
}, 30_000);
test('the same position gives the same answer twice', async () => {
  expect(await engine.evaluate(FEN)).toEqual(await engine.evaluate(FEN));
}, 60_000);
test('after an abort the next position still gets its own answer', async () => {
  const c = new AbortController();
  const first = engine.evaluate(FEN, c.signal); c.abort();
  await expect(first).rejects.toMatchObject({ name: 'AbortError' });
  expect((await engine.evaluate(MATE_IN_ONE)).lines[0].score.type).toBe('mate');
}, 30_000);

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
test('searchmoves limits the lines to those moves', async () => {
  const r = await engine.evaluate(START, undefined, ['a2a3', 'h2h3']);
  expect(r.lines.map(l => l.move).sort()).toEqual(['a2a3', 'h2h3']);
}, 30_000);
test('the next plain search has two lines again', async () => {
  await engine.evaluate(START, undefined, ['a2a3', 'h2h3', 'b2b3']);
  const r = await engine.evaluate(START);
  expect(r.lines).toHaveLength(2);
  expect(r.lines.map(l => l.move)).not.toContain('a2a3');
}, 60_000);
test('depth and bestDepth are reported', async () => {
  const r = await engine.evaluate(FEN);
  expect(r.bestDepth).toBeGreaterThanOrEqual(1);
  expect(r.bestDepth).toBeLessThanOrEqual(r.depth);
}, 30_000);

function fakePort(goReply: string[]) {
  let listener = (_line: string) => {};
  let fail = (_e: Error) => {};
  const replies: Record<string, string[]> = { uci: ['uciok'], isready: ['readyok'] };
  const port: UciPort = {
    send: c => queueMicrotask(() => (c.startsWith('go') ? goReply : replies[c] ?? []).forEach(l => listener(l))),
    onLine: cb => { listener = cb; },
    onError: cb => { fail = cb; },
    close: () => {},
  };
  return { port, fail: (e: Error) => fail(e) };
}

test('lines marked lowerbound or upperbound are ignored', async () => {
  const { port } = fakePort([
    'info depth 10 seldepth 12 multipv 1 score cp 50 nodes 100 pv e2e4 e7e5',
    'info depth 10 seldepth 12 multipv 2 score cp 20 nodes 100 pv d2d4 d7d5',
    'info depth 11 seldepth 13 multipv 1 score cp 80 lowerbound nodes 200 pv g1f3',
    'info depth 11 seldepth 13 multipv 2 score cp -10 upperbound nodes 200 pv c2c4',
    'bestmove e2e4 ponder e7e5',
  ]);
  const client = await EngineClient.start(port);
  expect(await client.evaluate(FEN)).toEqual({ depth: 10, bestDepth: 10, lines: [
    { move: 'e2e4', score: { type: 'cp', value: 50 }, pv: ['e2e4', 'e7e5'] },
    { move: 'd2d4', score: { type: 'cp', value: 20 }, pv: ['d2d4', 'd7d5'] },
  ] });
});

test('bestDepth is where the final best move took over for good', async () => {
  const { port } = fakePort([
    'info depth 1 seldepth 2 multipv 1 score cp 10 nodes 10 pv e2e4',
    'info depth 2 seldepth 3 multipv 1 score cp 10 nodes 20 pv d2d4',
    'info depth 3 seldepth 4 multipv 1 score cp 10 nodes 30 pv e2e4',
    'info depth 4 seldepth 5 multipv 1 score cp 10 nodes 40 pv e2e4',
    'bestmove e2e4',
  ]);
  const client = await EngineClient.start(port);
  const r = await client.evaluate(FEN);
  expect(r.depth).toBe(4);
  expect(r.bestDepth).toBe(3);
});

test('the MultiPV setting and searchmoves are sent before each search', async () => {
  const sent: string[] = [];
  const { port } = fakePort(['info depth 5 multipv 1 score cp 1 pv a2a3', 'bestmove a2a3']);
  const send = port.send;
  port.send = c => { sent.push(c); send(c); };
  const client = await EngineClient.start(port);
  sent.length = 0;
  await client.evaluate(FEN, undefined, ['a2a3', 'h2h3', 'b2b3']);
  await client.evaluate(FEN);
  expect(sent.filter(c => c.startsWith('setoption') || c.startsWith('go'))).toEqual([
    'setoption name MultiPV value 3', 'go nodes 400000 searchmoves a2a3 h2h3 b2b3',
    'setoption name MultiPV value 2', 'go nodes 400000',
  ]);
});

test('an error from the port rejects start and any running evaluate with EngineError', async () => {
  const silent = fakePort([]);
  silent.port.send = () => {};
  const starting = EngineClient.start(silent.port);
  silent.fail(new Error('boom'));
  await expect(starting).rejects.toBeInstanceOf(EngineError);

  const running = fakePort([]);
  const client = await EngineClient.start(running.port);
  const evaluating = client.evaluate(FEN);
  await new Promise(r => setTimeout(r, 10));
  running.fail(new Error('boom'));
  await expect(evaluating).rejects.toBeInstanceOf(EngineError);
});

test('close rejects a running evaluate and any later one', async () => {
  const { port } = fakePort([]);
  const client = await EngineClient.start(port);
  const evaluating = client.evaluate(FEN);
  await new Promise(r => setTimeout(r, 10));
  client.close();
  await expect(evaluating).rejects.toBeInstanceOf(EngineError);
  await expect(client.evaluate(FEN)).rejects.toBeInstanceOf(EngineError);
});

test('onProgress gets each complete line of the best move, in order, before the answer', async () => {
  const { port } = fakePort([
    'info depth 1 seldepth 2 multipv 1 score cp 10 nodes 10 pv e2e4 e7e5',
    'info depth 1 seldepth 2 multipv 2 score cp 5 nodes 10 pv c2c4',
    'info depth 2 seldepth 3 multipv 1 score cp 90 lowerbound nodes 20 pv g1f3',
    'info depth 2 seldepth 3 multipv 1 score cp -90 upperbound nodes 20 pv g1f3',
    'info depth 2 seldepth 3 multipv 1 score mate -3 nodes 30 pv d2d4',
    'bestmove d2d4',
  ]);
  const client = await EngineClient.start(port);
  const seen: Array<PositionEval | 'answer'> = [];
  await client.evaluate(FEN, undefined, undefined, ev => seen.push(ev)).then(() => seen.push('answer'));
  expect(seen).toEqual([
    { depth: 1, bestDepth: 1, lines: [{ move: 'e2e4', score: { type: 'cp', value: 10 }, pv: ['e2e4', 'e7e5'] }] },
    { depth: 2, bestDepth: 2, lines: [{ move: 'd2d4', score: { type: 'mate', value: -3 }, pv: ['d2d4'] }] },
    'answer',
  ]);
});

test('evaluateCached reports progress for a search, but not for a cached result', async () => {
  const { port } = fakePort(['info depth 5 multipv 1 score cp 1 pv a2a3', 'bestmove a2a3']);
  const engine = await EngineClient.start(port);
  const stored = new Map<string, PositionEval>();
  const cache = {
    get: async (key: string) => stored.get(key),
    put: async (key: string, value: PositionEval) => { stored.set(key, value); },
  };
  const seen: PositionEval[] = [];
  const run = () => evaluateCached(FEN, { engine, cache }, new AbortController().signal, undefined, ev => seen.push(ev));
  await run();
  expect(seen).toHaveLength(1);
  await run();
  expect(seen).toHaveLength(1);
});

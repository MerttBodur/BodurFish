import { afterAll, beforeAll, expect, test } from 'vitest';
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
  expect(await client.evaluate(FEN)).toEqual({ lines: [
    { move: 'e2e4', score: { type: 'cp', value: 50 }, pv: ['e2e4', 'e7e5'] },
    { move: 'd2d4', score: { type: 'cp', value: 20 }, pv: ['d2d4', 'd7d5'] },
  ] });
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

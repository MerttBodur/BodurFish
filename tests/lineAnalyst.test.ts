import { expect, test } from 'vitest';
import { EngineClient, type UciPort } from '../src/engine/engineClient';
import { createLineAnalyst, type Evaluate } from '../src/engine/lineAnalyst';
import type { PositionEval } from '../src/core/types';

const evalOf = (value: number): PositionEval =>
  ({ lines: [{ move: 'e2e4', score: { type: 'cp', value }, pv: ['e2e4'] }], depth: 1, bestDepth: 1 });

// Lets every settled promise run its handlers.
const flush = () => new Promise(r => setImmediate(r));

interface Search {
  fen: string;
  signal: AbortSignal;
  progress(ev: PositionEval): void;
  answer(ev: PositionEval): Promise<unknown>;
  fail(e: unknown): Promise<unknown>;
}

// An analyst over searches that the test answers by hand. They ignore their signal, so answers can come late.
function setup() {
  const searches: Search[] = [];
  const evaluate: Evaluate = (fen, signal, progress) => new Promise((resolve, reject) => {
    searches.push({ fen, signal, progress,
      answer: ev => { resolve(ev); return flush(); },
      fail: e => { reject(e); return flush(); } });
  });
  const analyst = createLineAnalyst(evaluate);
  const log: string[] = [];
  const errors: unknown[] = [];
  analyst.listen({
    onProgress: (fen, ev) => log.push(`progress ${fen} ${ev.lines[0].score.value}`),
    onDone: (fen, ev) => log.push(`done ${fen} ${ev.lines[0].score.value}`),
    onError: e => errors.push(e),
  });
  const fens = () => searches.map(s => s.fen);
  const idleState = () => {
    const state = { resolved: false };
    void analyst.idle().then(() => { state.resolved = true; });
    return state;
  };
  return { analyst, searches, log, errors, fens, idleState };
}

test('positions are analyzed one at a time, in order', async () => {
  const { analyst, searches, log, fens } = setup();
  analyst.want(['a', 'b']);
  expect(fens()).toEqual(['a']);
  searches[0].progress(evalOf(1));
  await searches[0].answer(evalOf(2));
  expect(fens()).toEqual(['a', 'b']);
  await searches[1].answer(evalOf(3));
  expect(log).toEqual(['progress a 1', 'done a 2', 'done b 3']);
  expect(fens()).toEqual(['a', 'b']);
});

test('another first position replaces the running search, which reports nothing and runs later', async () => {
  const { analyst, searches, log, errors, fens } = setup();
  analyst.want(['a']);
  analyst.want(['b', 'a']);
  expect(searches[0].signal.aborted).toBe(true);
  expect(fens()).toEqual(['a', 'b']);
  searches[0].progress(evalOf(1));
  await searches[0].answer(evalOf(2));
  expect(log).toEqual([]);
  await searches[1].answer(evalOf(3));
  expect(fens()).toEqual(['a', 'b', 'a']);
  expect(searches[2].signal.aborted).toBe(false);
  await searches[2].answer(evalOf(4));
  expect(log).toEqual(['done b 3', 'done a 4']);
  expect(errors).toEqual([]);
});

test('a replaced search that rejects is not an error', async () => {
  const { analyst, searches, errors } = setup();
  analyst.want(['a']);
  analyst.want(['b']);
  await searches[0].fail(new DOMException('aborted', 'AbortError'));
  expect(errors).toEqual([]);
  expect(searches[1].signal.aborted).toBe(false);
});

test('an old answer is dropped when its position is running again', async () => {
  const { analyst, searches, log } = setup();
  analyst.want(['a']);
  analyst.want(['b']);
  analyst.want(['a']);
  searches[0].progress(evalOf(1));
  await searches[0].answer(evalOf(1));
  await searches[1].answer(evalOf(2));
  expect(log).toEqual([]);
  await searches[2].answer(evalOf(3));
  expect(log).toEqual(['done a 3']);
});

test('the running position that stays first is not restarted', async () => {
  const { analyst, searches, log, fens } = setup();
  analyst.want(['a', 'b']);
  analyst.want(['a', 'c']);
  expect(fens()).toEqual(['a']);
  expect(searches[0].signal.aborted).toBe(false);
  await searches[0].answer(evalOf(1));
  expect(fens()).toEqual(['a', 'c']);
  expect(log).toEqual(['done a 1']);
});

test('an empty list stops, and a late answer is not reported', async () => {
  const { analyst, searches, log, errors, fens } = setup();
  analyst.want(['a', 'b']);
  analyst.want([]);
  expect(searches[0].signal.aborted).toBe(true);
  searches[0].progress(evalOf(1));
  await searches[0].answer(evalOf(2));
  expect([log, errors, fens()]).toEqual([[], [], ['a']]);
});

test('idle resolves at once when nothing is wanted', async () => {
  const { idleState } = setup();
  const state = idleState();
  await flush();
  expect(state.resolved).toBe(true);
});

test('idle waits for the last position', async () => {
  const { analyst, searches, idleState } = setup();
  analyst.want(['a', 'b']);
  const state = idleState();
  await searches[0].answer(evalOf(1));
  expect(state.resolved).toBe(false);
  await searches[1].answer(evalOf(2));
  expect(state.resolved).toBe(true);
});

test('idle resolves when the list is emptied', async () => {
  const { analyst, idleState } = setup();
  analyst.want(['a']);
  const first = idleState();
  const second = idleState();
  analyst.want([]);
  await flush();
  expect([first.resolved, second.resolved]).toEqual([true, true]);
});

test('a failed search is reported once and clears the list; the next want tries again', async () => {
  const { analyst, searches, errors, fens, idleState } = setup();
  analyst.want(['a', 'b']);
  const state = idleState();
  const broken = new Error('broken');
  await searches[0].fail(broken);
  expect(errors).toEqual([broken]);
  expect(state.resolved).toBe(true);
  expect(fens()).toEqual(['a']);
  analyst.want(['a']);
  expect(fens()).toEqual(['a', 'a']);
});

test('want and idle work inside onDone', async () => {
  const { analyst, searches, fens, idleState } = setup();
  let state = { resolved: false };
  analyst.listen({
    onProgress: () => {},
    onDone: fen => { if (fen === 'a') { analyst.want(['c']); state = idleState(); } },
    onError: () => {},
  });
  analyst.want(['a', 'b']);
  await searches[0].answer(evalOf(1));
  expect(fens()).toEqual(['a', 'c']);
  expect(state.resolved).toBe(false);
  await searches[1].answer(evalOf(2));
  expect(state.resolved).toBe(true);
});

test('want and idle work inside onError', async () => {
  const { analyst, searches, fens, idleState } = setup();
  let before = { resolved: false };
  let after = { resolved: false };
  analyst.listen({
    onProgress: () => {},
    onDone: () => {},
    onError: () => { before = idleState(); analyst.want(['b']); after = idleState(); },
  });
  analyst.want(['a']);
  await searches[0].fail(new Error('broken'));
  expect(fens()).toEqual(['a', 'b']);
  expect([before.resolved, after.resolved]).toEqual([true, false]);
  await searches[1].answer(evalOf(1));
  expect(after.resolved).toBe(true);
});

test('a listener can stop the analysis from onProgress', async () => {
  const { analyst, searches, fens } = setup();
  const done: string[] = [];
  analyst.listen({ onProgress: () => analyst.want([]), onDone: fen => done.push(fen), onError: () => {} });
  analyst.want(['a', 'b']);
  searches[0].progress(evalOf(1));
  expect(searches[0].signal.aborted).toBe(true);
  await searches[0].answer(evalOf(2));
  expect([done, fens()]).toEqual([[], ['a']]);
});

// A port whose searches end only when the test says so.
function handPort() {
  let listener = (_line: string) => {};
  const sent: string[] = [];
  const replies: Record<string, string> = { uci: 'uciok', isready: 'readyok' };
  const port: UciPort = {
    send: c => { sent.push(c); if (replies[c]) queueMicrotask(() => listener(replies[c])); },
    onLine: cb => { listener = cb; },
    onError: () => {},
    close: () => {},
  };
  return { port, sent, emit: (line: string) => { listener(line); return flush(); } };
}

test('three quick wants on the real client never overlap two searches', async () => {
  const { port, sent, emit } = handPort();
  const client = await EngineClient.start(port);
  const analyst = createLineAnalyst((fen, signal, onProgress) => client.evaluate(fen, signal, undefined, onProgress));
  const log: string[] = [];
  analyst.listen({
    onProgress: fen => log.push(`progress ${fen}`),
    onDone: fen => log.push(`done ${fen}`),
    onError: e => log.push(`error ${e}`),
  });
  const searched = () => sent.filter(c => c.startsWith('position') || c.startsWith('go') || c === 'stop');

  analyst.want(['a']);
  await flush();
  analyst.want(['b']);
  analyst.want(['c']);
  await flush();
  expect(searched()).toEqual(['position fen a', 'go nodes 400000', 'stop']);
  await emit('info depth 9 multipv 1 score cp 5 pv e2e4');
  await emit('bestmove e2e4');
  expect(searched().slice(3)).toEqual(['position fen c', 'go nodes 400000']);
  await emit('info depth 9 multipv 1 score cp 7 pv d2d4');
  await emit('bestmove d2d4');
  expect(log).toEqual(['progress c', 'done c']);
});

import { Chess } from 'chess.js';
import { expect, test, vi } from 'vitest';
import { readCourse } from '../src/core/lessons';
import { playOther } from '../src/core/otherMove';
import type { PositionEval } from '../src/core/types';
import { EngineError } from '../src/engine/engineClient';
import type { AnalystEvents, LineAnalyst } from '../src/engine/lineAnalyst';
import { createMoveCheck } from '../src/ui/openings/moveCheck';
import { courseData } from './support/course';

const main = readCourse(courseData).lessons[0];
const other = (uci: string) => playOther(main, 2, uci)!;
const a4 = other('a2a4');
const h4 = other('h2h4');

const evalOf = (fen: string, value = 20): PositionEval => {
  const { lan } = new Chess(fen).moves({ verbose: true })[0];
  return { depth: 10, bestDepth: 10, lines: [{ move: lan, score: { type: 'cp', value }, pv: [lan] }] };
};

/** A move check over an analyst that the test answers by hand. */
function setup() {
  const lists: (readonly string[])[] = [];
  let events!: AnalystEvents;
  const analyst: LineAnalyst = { want: fens => { lists.push(fens); }, idle: async () => {}, listen: e => { events = e; } };
  const said = vi.fn();
  const check = createMoveCheck(analyst, said);
  return { check, said, lists, answer: (fen: string, value?: number) => events.onDone(fen, evalOf(fen, value)), fail: (e: unknown) => events.onError(e) };
}

test('the verdict comes once both positions are known', () => {
  const { check, said, lists, answer } = setup();
  check.check(a4);
  expect(lists).toEqual([[a4.move.fenBefore, a4.move.fenAfter]]);
  answer(a4.move.fenBefore);
  expect(said).not.toHaveBeenCalled();
  answer(a4.move.fenAfter, -10);
  expect(said.mock.calls).toEqual([['It is a good move too.']]);
});

test('nothing is said after stop', () => {
  const { check, said, lists, answer } = setup();
  check.check(a4);
  check.stop();
  expect(lists.at(-1)).toEqual([]);
  answer(a4.move.fenBefore);
  answer(a4.move.fenAfter);
  expect(said).not.toHaveBeenCalled();
});

test('a newer move replaces the one being checked', () => {
  const { check, said, lists, answer } = setup();
  check.check(a4);
  answer(a4.move.fenBefore);
  check.check(h4);
  expect(lists.at(-1)).toEqual([h4.move.fenAfter]);       // the position before is known already
  answer(a4.move.fenAfter);
  expect(said).not.toHaveBeenCalled();
  answer(h4.move.fenAfter, 400);
  expect(said.mock.calls).toEqual([[expect.stringMatching(/^It is a mistake\./)]]);
});

test('the same move again is answered at once', () => {
  const { check, said, answer } = setup();
  check.check(a4);
  answer(a4.move.fenBefore);
  answer(a4.move.fenAfter);
  check.check(a4);
  expect(said).toHaveBeenCalledTimes(2);
});

test('a theory move is not sent to the engine', () => {
  const { check, said, lists } = setup();
  check.check(other('f1c4'));
  expect(lists.flat()).toEqual([]);
  expect(said).not.toHaveBeenCalled();
});

test('an engine that stops says nothing, and is asked again', () => {
  const { check, said, lists, fail, answer } = setup();
  check.check(a4);
  expect(() => fail(new EngineError())).not.toThrow();
  expect(said).not.toHaveBeenCalled();
  check.check(a4);
  expect(lists.at(-1)).toEqual([a4.move.fenBefore, a4.move.fenAfter]);
  answer(a4.move.fenBefore);
  answer(a4.move.fenAfter);
  expect(said).toHaveBeenCalledTimes(1);
});

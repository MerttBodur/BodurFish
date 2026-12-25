import { expect, test } from 'vitest';
import { readCourse, type Lesson } from '../src/core/lessons';
import { playOther, verdictOn } from '../src/core/otherMove';
import type { Scored } from '../src/core/review';
import { courseData } from './support/course';

const main = readCourse(courseData).lessons[0];

/** A position worth `points` to the side to move, whose best line is `pv`. */
const scored = (points: number, pv: string[]): Scored => ({
  points, whiteScore: { type: 'cp', value: 0 },
  lines: [{ move: pv[0], score: { type: 'cp', value: 0 }, pv }],
});

test('another theory move is named', () => {
  const other = playOther(main, 0, 'd2d4')!;
  expect(other.isTheory).toBe(true);
  expect(other.text).toMatch(/^d4 .+\. That is theory too: Queen's Pawn Game\.$/);
});

test('any other move says what it does', () => {
  const other = playOther(main, 2, 'f1a6')!;
  expect(other).toMatchObject({ isTheory: false, move: { san: 'Ba6', ply: 3 }, prev: { san: 'e5' } });
  expect(other.text).toMatch(/^Ba6 .+\.$/);
  expect(playOther(main, 0, 'a2a3')!.text).toMatch(/^a3 .+\./);
});

test('an illegal move is refused', () => expect(playOther(main, 0, 'e2e5')).toBeNull());

const verdictAt = (loss: number) =>
  verdictOn(playOther(main, 2, 'a2a4')!, scored(0.5, ['g1f3']), scored(0.5 + loss, ['b8c6']));

test.each([
  [0, 'It is a good move too.'], [0.05, 'It is a good move too.'],
  [0.0501, 'It is a little worse.'], [0.1, 'It is a little worse.'], [0.1001, 'It is a mistake.'],
])('a move that costs %f', (loss, text) => expect(verdictAt(loss)).toBe(text));

test('a mistake says what is wrong and names no better move', () => {
  const text = verdictOn(playOther(main, 2, 'f1a6')!, scored(0.53, ['g1f3', 'b8c6']), scored(0.77, ['b8a6', 'g1f3', 'd7d6']));
  expect(text).toBe('It is a mistake. This loses a bishop after Nxa6.');
});

test('a missed win of a piece is only called a mistake', () => {
  // After 3...Nd4?? 4. Nxd4 wins a knight; the learner plays h3 instead.
  const moves = 'e4 e5 Nf3 Nc6 Bc4 Nd4 Nxd4'.split(' ').map(san => ({ san, why: 'A reason.' }));
  const lesson: Lesson = readCourse({
    ...courseData, lessons: [{ ...courseData.lessons[0], shows: 'e4 e5', moves }],
  }).lessons[0];
  const text = verdictOn(playOther(lesson, 6, 'h2h3')!,
    scored(0.8, ['f3d4', 'e5d4', 'd2d3', 'd7d6', 'e1g1']), scored(0.5, ['d4f3', 'd1f3', 'g8f6']));
  expect(text).toBe('It is a mistake.');
});

import { expect, test } from 'vitest';
import { isFinished, isLearnersTurn, lessonFen, moveCount, stepBack } from '../src/core/lessonPlay';
import { readCourse } from '../src/core/lessons';
import { blackData, courseData } from './support/course';

const [main, knights] = readCourse(courseData).lessons;
const caro = readCourse(blackData).lessons[0];

test('the learner moves on their own turns only', () => {
  expect([0, 1, 2, 8, 9].map(n => isLearnersTurn(main, n))).toEqual([true, false, true, true, false]);
  expect([0, 1].map(n => isLearnersTurn(caro, n))).toEqual([false, true]);
  expect([8, 9].map(n => isFinished(main, n))).toEqual([false, true]);
});

test('back takes the last move of each side', () => {
  expect([0, 1, 2, 4, 9].map(n => stepBack(main, n))).toEqual([null, 0, 0, 2, 8]);
  expect([0, 1, 3, 10].map(n => stepBack(caro, n))).toEqual([null, null, 1, 9]);
  expect(stepBack(knights, 1)).toBeNull();
});

test("the count is of the learner's moves", () => {
  expect([0, 1, 2, 9].map(n => moveCount(main, n).move)).toEqual([1, 1, 2, 5]);
  expect(moveCount(main, 0).total).toBe(5);
  expect(moveCount(caro, 0)).toEqual({ move: 1, total: 5 });
});

test('the position is the one after the moves played', () => {
  expect(lessonFen(knights, 0)).toBe(knights.startFen);
  expect(lessonFen(knights, 2)).toBe(knights.moves[1].fenAfter);
});

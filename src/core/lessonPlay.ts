// Where a lesson stands. `played` is how many of its moves are on the board.
import type { Lesson } from './lessons';

export const isFinished = (lesson: Lesson, played: number): boolean => played >= lesson.moves.length;

export const isLearnersTurn = (lesson: Lesson, played: number): boolean => lesson.moves[played]?.color === lesson.side;

/** Before the last move of the learner; null when none is on the board. */
export function stepBack(lesson: Lesson, played: number): number | null {
  const last = lesson.moves.slice(0, played).findLastIndex(({ color }) => color === lesson.side);
  return last < 0 ? null : last;
}

/** "Move 2 of 5": the learner's move that is next, or the last one while the other side answers. */
export function moveCount(lesson: Lesson, played: number): { move: number; total: number } {
  const count = (moves: Lesson['moves']) => moves.filter(({ color }) => color === lesson.side).length;
  const move = count(lesson.moves.slice(0, played)) + (isLearnersTurn(lesson, played) ? 1 : 0);
  return { move: Math.max(1, move), total: count(lesson.moves) };
}

export const lessonFen = (lesson: Lesson, played: number): string =>
  (played === 0 ? lesson.startFen : lesson.moves[played - 1].fenAfter);

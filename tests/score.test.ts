import { expect, test } from 'vitest';
import { expectedPoints, gameAccuracy, moveAccuracy, moveLoss } from '../src/core/score';

test.each([[0, 0.5], [100, 0.591], [-100, 0.409], [300, 0.7511], [1000, 0.9754], [5000, 0.9754]])(
  '%i centipawns', (value, p) => expect(expectedPoints({ type: 'cp', value })).toBeCloseTo(p, 4));
test('mate is a certain win or loss', () => {
  expect(expectedPoints({ type: 'mate', value: 3 })).toBe(1);
  expect(expectedPoints({ type: 'mate', value: -2 })).toBe(0);
  expect(expectedPoints({ type: 'mate', value: 0 })).toBe(0);
});
test.each([[0, 100], [0.02, 92.4], [0.05, 80.82], [0.1, 64.58], [0.2, 41.02], [1, 0]])(
  'loss %d', (loss, acc) => expect(moveAccuracy(loss)).toBeCloseTo(acc, 2));
test('game accuracy', () => {
  expect(gameAccuracy([.5, .5, .5, .5, .5], [0, 0, 0, 0])).toEqual({ w: 100, b: 100 });
  const g = gameAccuracy([.5, .5, .7, .7, .7], [0, 0.2, 0, 0]);
  expect(g.w).toBe(100); expect(g.b).toBeCloseTo(50.9992, 3);
  expect(gameAccuracy([.5, .5], [0])).toEqual({ w: 100, b: null });
});
test('the accuracy goes to the side that moved, also when Black moves first', () => {
  expect(gameAccuracy([.5, .5], [0], 'b')).toEqual({ w: null, b: 100 });
  const g = gameAccuracy([.5, .5, .7, .7, .7], [0, 0.2, 0, 0], 'b');
  expect(g.b).toBe(100); expect(g.w).toBeCloseTo(50.9992, 3);
});
test('move loss is 0 for the best move, never negative, and rounded', () => {
  expect(moveLoss(0.6, 0.4, true)).toBe(0);
  expect(moveLoss(0.6, 0.7, false)).toBe(0);
  expect(moveLoss(0.6, 0.5, false)).toBe(0.1);
  expect(moveLoss(0.6, 0.123456, false)).toBe(0.4765);
});

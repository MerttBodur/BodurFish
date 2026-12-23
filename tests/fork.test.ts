import { expect, test } from 'vitest';
import { forkBy } from '../src/core/fork';

// Black's Nc2+ forks the white king on e1 and rook on a1.
const AFTER_KE1 = '4k3/8/8/8/3n4/8/8/R3K3 b - - 1 1';

test('a knight check that hits king and rook', () =>
  expect(forkBy(AFTER_KE1, 'd4c2')).toEqual({ forker: 'knight', targets: ['king', 'rook'] }));

test('no fork when the forking knight can simply be taken', () =>
  expect(forkBy('4k3/8/8/8/3n4/8/8/RB2K3 b - - 0 1', 'd4c2')).toBeNull());

test('attacking one piece is not a fork', () =>
  expect(forkBy('4k3/8/8/8/3n4/8/8/4K3 b - - 1 1', 'd4c2')).toBeNull());

test('a king move is never a fork', () =>
  // Ke5 is safe and attacks a hanging rook on d6 and a hanging knight on f4,
  // neither of which guards the other or attacks e5, but it is a king move.
  expect(forkBy('7k/8/3r4/8/4Kn2/8/8/8 w - - 0 1', 'e4e5')).toBeNull());

test('returns null for an illegal move', () =>
  expect(forkBy(AFTER_KE1, 'a1a8')).toBeNull());

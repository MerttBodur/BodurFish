import { expect, test } from 'vitest';
import { setsProblem } from '../src/core/tricky';

const BISHOP_C4 = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3';

test.each([
  [BISHOP_C4, 'd1h5', true],                           // threatens Qxf7#
  [BISHOP_C4, 'c4f7', true],                           // gives a bishop for a pawn
  [BISHOP_C4, 'g1f3', false],                          // a quiet move
  ['4k2r/8/8/3N4/8/8/8/4K3 w - - 0 1', 'd5c7', false], // a check that attacks the king only
  ['r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', 'd5c7', true],  // forks king and rook
] as const)('%s %s: %s', (fen, uci, expected) => expect(setsProblem(fen, uci)).toBe(expected));

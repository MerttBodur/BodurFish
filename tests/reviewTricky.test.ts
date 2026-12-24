import { Chess } from 'chess.js';
import { expect, test, vi } from 'vitest';
import { parseGame } from '../src/core/pgn';
import { reviewGame, type Evaluator } from '../src/core/review';
import type { EngineLine } from '../src/core/types';

// The opening list knows 3. Qh5, and a Book move gets no other label.
vi.mock('../src/core/openings', async original =>
  ({ ...await original<typeof import('../src/core/openings')>(), isBookPosition: () => false }));

const BEFORE_QH5 = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3';
const line = (move: string, value: number): EngineLine => ({ move, score: { type: 'cp', value }, pv: [move] });

// Scores 3. Qh5 as given; every other position is level.
function scriptedEngine(best: [string, number], replies: [string, number][]): Evaluator {
  return {
    async evaluate(fen) {
      const lines = fen === BEFORE_QH5 ? [line(...best), line('b1c3', 30)]
        : fen.includes('/4p2Q/') ? replies.map(r => line(...r))
          : [line(new Chess(fen).moves({ verbose: true })[0].lan, 0)];
      return { depth: 20, bestDepth: 20, lines };
    },
  };
}

async function labelOfQh5(best: [string, number], replies: [string, number][]) {
  const game = parseGame('1. e4 e5 2. Bc4 Nc6 3. Qh5 *');
  const cache = { get: async () => undefined, put: async () => {} };
  const review = await reviewGame(game, { engine: scriptedEngine(best, replies), cache }, () => {}, new AbortController().signal);
  return review.moves[4].label;
}

test('a threat with one good reply is Tricky', async () =>
  expect(await labelOfQh5(['g1f3', 60], [['d8e7', -30], ['g7g6', -400]])).toBe('Tricky'));
test('a threat that loses to the best reply is not Tricky', async () =>
  expect(await labelOfQh5(['g1f3', -200], [['d8e7', 250], ['g7g6', 50]])).toBe('Good'));
test('a threat with two good replies is not Tricky', async () =>
  expect(await labelOfQh5(['g1f3', 60], [['d8e7', -30], ['g7g6', -40]])).toBe('Good'));
test('a threat with a single legal reply is not Tricky', async () =>
  expect(await labelOfQh5(['g1f3', 60], [['d8e7', -30]])).toBe('Good'));
test('a threat is not Tricky when the best move sets a problem too', async () =>
  expect(await labelOfQh5(['d1f3', 60], [['d8e7', -30], ['g7g6', -400]])).toBe('Good'));

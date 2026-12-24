import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { explainGame, type Explanation } from '../src/core/explain';
import { parseGame } from '../src/core/pgn';
import type { GameReview, ParsedMove, ReviewedMove } from '../src/core/types';

const GAME = parseGame(readFileSync('tests/fixtures/amateur/lichess-7rzcutsf.pgn', 'utf8'));

type Engine = Pick<ReviewedMove, 'label' | 'lineAfter' | 'bestLine'> & Partial<ReviewedMove>;

const reviewed = (move: ParsedMove, engine: Engine): ReviewedMove => ({
  ...move, loss: 0.1, before: 0.5, after: 0.4, bestSan: '', evalAfter: { type: 'cp', value: 0 }, ...engine,
});

/** What the coach has to say about one move of the game, after the move before it. */
function explain(ply: number, engine: Engine): Explanation {
  const prev = reviewed(GAME.moves[ply - 2], { label: 'Good', lineAfter: [], bestLine: [GAME.moves[ply - 2].uci] });
  const moves = [prev, reviewed(GAME.moves[ply - 1], engine)];
  const review: GameReview = {
    game: GAME, opening: null, moves, accuracy: { w: null, b: null }, engineId: 'test', createdAt: 0,
  };
  return explainGame(review)[1];
}

const LATE_CASTLE: Engine = { label: 'Inaccuracy', lineAfter: ['d7g4', 'd3e2'], bestLine: ['d3e2', 'e7e5'] };

test('an inaccuracy: what it does, what it allows, and why the better move is better', () =>
  expect(explain(19, LATE_CASTLE)).toEqual({
    fact: null,
    reasons: [{ kind: 'castles' }],
    allows: { reply: 'Bg4', reason: { kind: 'pins', target: { piece: 'knight', square: 'f3' }, to: 'queen' } },
    better: [{ kind: 'opensAttack', target: { piece: 'knight', square: 'd4' } }],
  }));

test('a nice side that is the thing that fails is not said', () => {
  const { fact, reasons, allows } = explain(56, { label: 'Blunder', lineAfter: ['h1h3', 'g3h3'], bestLine: ['g2h1', 'f1h3'] });
  expect(fact?.kind).toBe('forkAllowed');
  expect(reasons).toEqual([]);
  expect(allows).toBeNull();
});

test('a good move: everything it does, and nothing about other moves', () =>
  expect(explain(15, { label: 'Excellent', lineAfter: ['f5g7', 'd1d2'], bestLine: ['d1d2', 'e7e5'] })).toEqual({
    fact: null,
    reasons: [{ kind: 'attacks', targets: [{ piece: 'knight', square: 'f5' }] }, { kind: 'center' }],
    allows: null,
    better: [],
  }));

test('no line after a bad move: nothing is allowed', () =>
  expect(explain(19, { ...LATE_CASTLE, lineAfter: [] })).toMatchObject({ allows: null, reasons: [{ kind: 'castles' }] }));

test('a best line of one move still explains that move', () =>
  expect(explain(19, { ...LATE_CASTLE, lineAfter: [], bestLine: ['d3e2'] }).better.map((reason) => reason.kind)).toEqual(['opensAttack']));

test('no best line at all: nothing is better', () =>
  expect(explain(19, { ...LATE_CASTLE, bestLine: [] }).better).toEqual([]));

test('a reply that captures is not explained as something the move allows', () =>
  expect(explain(19, { ...LATE_CASTLE, lineAfter: ['d4f3', 'd1f3'] }).allows).toBeNull());

test('the better move does not repeat what the played move does too', () => {
  const same = explain(19, { ...LATE_CASTLE, bestLine: ['e1g1'] });
  expect(same.better).toEqual([]);
});

test('a missed mate already names the best move', () => {
  const moves = parseGame('1. f3 e5 2. g4 d6').moves;
  const missed = reviewed(moves[3], { label: 'Miss', lineAfter: ['b1c3'], bestLine: ['d8h4'], bestSan: 'Qh4#' });
  const before = reviewed(moves[2], { label: 'Blunder', lineAfter: ['d8h4'], bestLine: ['e2e4'], evalAfter: { type: 'mate', value: -1 } });
  const review: GameReview = {
    game: GAME, opening: null, moves: [before, missed], accuracy: { w: null, b: null }, engineId: 'test', createdAt: 0,
  };
  expect(explainGame(review)[1]).toMatchObject({ fact: { kind: 'mateMissed' }, better: [] });
});

import { Chess } from 'chess.js';
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { explainAt, explainGame, type Explanation } from '../src/core/explain';
import { parseGame } from '../src/core/pgn';
import { reviewGame } from '../src/core/review';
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

/** The same for a move in a position of its own. */
function explainIn(fenBefore: string, uci: string, engine: Engine): Explanation {
  const chess = new Chess(fenBefore);
  const { san, color, captured } = chess.move(uci);
  const move: ParsedMove = { ply: 59, color, san, uci, captured: captured !== undefined, fenBefore, fenAfter: chess.fen() };
  return explainGame({
    game: GAME, opening: null, moves: [reviewed(move, engine)], accuracy: { w: null, b: null }, engineId: 'test', createdAt: 0,
  })[0];
}

test('defending a piece that is then taken is not a nice side', () =>
  expect(explainIn('3rr1k1/5ppp/8/8/3N4/8/5PPP/R5K1 w - - 0 30', 'a1d1',
    { label: 'Blunder', lineAfter: ['d8d4', 'd1d4', 'e8e1'], bestLine: ['d4f3'] }).reasons)
    .toEqual([{ kind: 'openFile', file: 'd', isHalf: false }]));

test('defending a piece that holds is still said', () =>
  expect(explainIn('3rr1k1/5ppp/8/8/3N4/8/5PPP/R5K1 w - - 0 30', 'a1d1',
    { label: 'Inaccuracy', lineAfter: ['h7h6'], bestLine: ['d4f3'] }).reasons)
    .toEqual([{ kind: 'defends', target: { piece: 'knight', square: 'd4' } }]));

test('what the better move allows too is not what is wrong', () =>
  expect(explain(18, { label: 'Inaccuracy', lineAfter: ['d3e2'], bestLine: ['c8g4', 'd3e2'] }).allows).toBeNull());

test('what only the played move allows is said', () =>
  expect(explain(18, { label: 'Inaccuracy', lineAfter: ['d3e2'], bestLine: ['d4f3'] }).allows).toEqual(
    { reply: 'Be2', reason: { kind: 'opensAttack', target: { piece: 'knight', square: 'd4' } } }));

test('a knight that went home is not developed a second time', () => {
  const { moves } = parseGame('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Nb8 10. d4 Nbd7');
  const said = explainGame({
    game: GAME, opening: null, moves: moves.map((move) => reviewed(move, { label: 'Good', lineAfter: [], bestLine: [] })),
    accuracy: { w: null, b: null }, engineId: 'test', createdAt: 0,
  }).map(({ reasons }) => reasons.map(({ kind }) => kind));
  expect(said[3]).toContain('develops');
  expect(said[19]).not.toContain('develops');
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

// Black threatens the pawn on b2. Bd4 defends it, d4 blocks the line to it.
test('looking after the same piece in another way is not better', () =>
  expect(explainIn('5r2/6pk/5bnp/p7/1p2Q3/1B1PB3/PP3P1P/5RK1 w - - 9 28', 'e3d4',
    { label: 'Inaccuracy', lineAfter: ['f6d4', 'e4d4', 'f8f4', 'd4d7'], bestLine: ['d3d4'] }).better)
    .toEqual([{ kind: 'passedPawn', isNew: false }]));

test('a missed mate already names the best move', () => {
  const moves = parseGame('1. f3 e5 2. g4 d6').moves;
  const missed = reviewed(moves[3], { label: 'Miss', lineAfter: ['b1c3'], bestLine: ['d8h4'], bestSan: 'Qh4#' });
  const before = reviewed(moves[2], { label: 'Blunder', lineAfter: ['d8h4'], bestLine: ['e2e4'], evalAfter: { type: 'mate', value: -1 } });
  const review: GameReview = {
    game: GAME, opening: null, moves: [before, missed], accuracy: { w: null, b: null }, engineId: 'test', createdAt: 0,
  };
  expect(explainGame(review)[1]).toMatchObject({ fact: { kind: 'mateMissed' }, better: [] });
});

test('explainAt says of every move what explainGame says of it', async () => {
  const evaluate = async (fen: string) => {
    const lines = new Chess(fen).moves({ verbose: true }).slice(0, 2)
      .map((m, i) => ({ move: m.lan, score: { type: 'cp' as const, value: ((fen.length % 7) - 3) * 60 - i * 90 }, pv: [m.lan] }));
    return { depth: 20, bestDepth: 20, lines };
  };
  const cache = { get: async () => undefined, put: async () => {} };
  const review = await reviewGame(parseGame(readFileSync('tests/fixtures/opera.pgn', 'utf8')),
    { engine: { evaluate }, cache }, () => {}, new AbortController().signal);
  const all = explainGame(review);
  expect(all).toHaveLength(33);
  all.forEach((explanation, i) => expect(explainAt(review, i)).toEqual(explanation));
});

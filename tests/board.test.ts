import { DEFAULT_POSITION as START } from 'chess.js';
import { describe, expect, test } from 'vitest';
import { lineToSan, materialBalance, nameThing, passTurn, playQuiet, uciToSan } from '../src/core/board';

const TEN_QUIET_PLIES = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'e1g1', 'g8f6', 'd2d3', 'd7d6'];
// Plies 1-5 quiet, then captures at plies 6 and 7, a quiet move at ply 8, then more quiet moves.
const TRADE_AT_PLY_6 = ['e2e4', 'd7d5', 'b1c3', 'g8f6', 'g1f3', 'f6e4', 'c3e4', 'e7e6', 'f1e2', 'f8e7'];
// Plies 1-5 quiet, then a capture at every ply from 6 to 10.
const CAPTURES_AT_PLIES_6_TO_10 = ['e2e4', 'd7d5', 'b1c3', 'g8f6', 'g1f3', 'f6e4', 'c3d5', 'e4f2', 'd5c7', 'd8c7'];
const PROMOTION = '8/2P5/8/8/8/8/8/k6K w - - 0 1';

describe('board helpers', () => {
  test('uciToSan reads promotions', () => expect(uciToSan(PROMOTION, 'c7c8q')).toBe('c8=Q'));
  test('uciToSan gives null for an illegal move', () => expect(uciToSan(START, 'e2e5')).toBeNull());
  test('lineToSan stops at an illegal move', () =>
    expect(lineToSan(START, ['e2e4', 'e7e5', 'a1a5'], 6)).toEqual(['e4', 'e5']));
  test('lineToSan stops at max moves', () => expect(lineToSan(START, TEN_QUIET_PLIES, 3)).toEqual(['e4', 'e5', 'Nf3']));
  test('materialBalance counts a promoted queen', () => {
    const p = playQuiet(PROMOTION, ['c7c8q'])!;
    expect(materialBalance(p.fen, 'w')).toBe(9);
    expect(materialBalance(p.fen, 'b')).toBe(-9);
  });
  test('playQuiet plays 6 plies of a quiet line', () => {
    const p = playQuiet(START, TEN_QUIET_PLIES)!;
    expect(p.plies).toBe(6);
    expect(p.captured).toEqual([]);
  });
  test('playQuiet finishes a trade that is still going at ply 6', () => {
    const p = playQuiet(START, TRADE_AT_PLY_6)!;
    expect(p.plies).toBe(8);
    expect(p.captured.map((c) => [c.color, c.piece, c.square])).toEqual([
      ['w', 'p', 'e4'],
      ['b', 'n', 'e4'],
    ]);
  });
  test('playQuiet stops at 10 plies', () => {
    const p = playQuiet(START, CAPTURES_AT_PLIES_6_TO_10)!;
    expect(p.plies).toBe(10);
    expect(p.captured).toHaveLength(5);
  });
  test('playQuiet counts en passant as a pawn', () => {
    const p = playQuiet('4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1', ['d7d5', 'e5d6'])!;
    expect(p.captured).toEqual([{ color: 'b', piece: 'p', square: 'd5' }]);
  });
  test('playQuiet stops early when the line ends', () => expect(playQuiet(START, ['e2e4'])!.plies).toBe(1));
  test('playQuiet gives null for an illegal move', () => expect(playQuiet(START, ['e2e4', 'e2e4'])).toBeNull());
  test.each([
    [['q'], 9, 'queen'],
    [['q'], 4, 'material'],
    [['n', 'p'], 3, 'knight'],
    [['p'], 1, 'pawn'],
    [['p', 'p'], 2, 'material'],
  ] as const)('nameThing(%j, %d) is %s', (c, net, thing) => expect(nameThing(c, net)).toBe(thing));
});

test('passing the turn clears en passant, and keeps the position when it is already that side to move', () => {
  const fen = '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 30';
  expect(passTurn(fen, 'b')?.fen()).toBe('4k3/8/8/3pP3/8/8/8/4K3 b - - 0 30');
  expect(passTurn(fen, 'w')?.fen()).toBe(fen);
});

test('a side in check cannot pass its turn', () =>
  expect(passTurn('4k3/8/8/8/8/8/4r3/4K3 w - - 0 30', 'b')).toBeNull());

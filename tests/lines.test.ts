import { describe, expect, test } from 'vitest';
import { createAnalysis } from '../src/core/analysis';
import { fenAt, isPromotion, legalMoves, lineBlocks, lineStart, pathTo, playAt, removeFrom, stepFrom } from '../src/core/lines';
import type { Lines, Place, Step } from '../src/core/lines';
import { parseGame } from '../src/core/pgn';
import type { ParsedGame } from '../src/core/types';

const game = parseGame('1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. d3 Bc5 *');
const PROMOTION = '8/P6k/8/8/8/8/8/K7 w - - 0 1';

const at = (ply: number, line: number | null = null): Place => ({ ply, line });

/** Plays the moves one after another; a move that is refused fails the test. */
function play(ucis: string[], place: Place, lines: Lines = [], on: ParsedGame = game) {
  return ucis.reduce((state, uci) => playAt(on, state.lines, state.place, uci)!, { lines, place });
}

/** A game that stands on `fen` before its first move; parseGame takes the normal start only. */
function fromPosition(fen: string): ParsedGame {
  const move = { ply: 1, color: 'w' as const, san: 'Kb1', uci: 'a1b1', fenBefore: fen, fenAfter: fen, captured: false };
  return { ...game, moves: [move] };
}

const ng5d5exd5 = () => play(['f3g5', 'd7d5', 'e4d5'], at(6)).lines;

describe('fenAt', () => {
  test('reads the start, a game position and a line position', () => {
    const { lines, place } = play(['f3g5'], at(6));
    expect(fenAt(game, lines, at(0))).toBe(game.moves[0].fenBefore);
    expect(fenAt(game, lines, at(6))).toBe(game.moves[5].fenAfter);
    expect(fenAt(game, lines, place)).toBe(lines[0].move.fenAfter);
  });
});

describe('playAt', () => {
  test('steps to the next move of the game and keeps the same lines', () => {
    const lines: Lines = [];
    const played = playAt(game, lines, at(6), 'd2d3')!;
    expect(played).toEqual({ lines: [], place: at(7) });
    expect(played.lines).toBe(lines);
  });

  test('starts a line beside the game without changing the old lines', () => {
    const lines: Lines = [];
    const played = playAt(game, lines, at(6), 'f3g5')!;
    expect(lines).toEqual([]);
    expect(played.place).toEqual(at(6, 1));
    expect(played.lines).toEqual([{ id: 1, from: 6, parent: null, move: {
      ply: 7, color: 'w', san: 'Ng5', uci: 'f3g5', captured: false,
      fenBefore: game.moves[5].fenAfter, fenAfter: expect.any(String),
    } }]);
  });

  test('plays on inside a line', () => {
    const { lines, place } = play(['f3g5', 'd7d5'], at(6));
    expect(place).toEqual(at(6, 2));
    expect(lines[1]).toMatchObject({ id: 2, from: 6, parent: 1, move: { ply: 8, color: 'b', san: 'd5' } });
    expect(lines[1].move.fenBefore).toBe(lines[0].move.fenAfter);
  });

  test('steps to a line move already played from the same place', () => {
    const { lines } = play(['f3g5', 'd7d5'], at(6));
    const again = playAt(game, lines, at(6), 'f3g5')!;
    expect(again.place).toEqual(at(6, 1));
    expect(again.lines).toBe(lines);
    const reply = playAt(game, lines, at(6, 1), 'd7d5')!;
    expect(reply.place).toEqual(at(6, 2));
    expect(reply.lines).toBe(lines);
  });

  test('the same move from another game position is a new line', () => {
    const { lines } = play(['b1c3'], at(2));
    const later = playAt(game, lines, at(6), 'b1c3')!;
    expect(later.lines).toHaveLength(2);
    expect(later.place).toEqual(at(6, 2));
  });

  test('refuses an illegal move and a move of the wrong side', () => {
    expect(playAt(game, [], at(6), 'f3f6')).toBeNull();
    expect(playAt(game, [], at(6), 'd7d5')).toBeNull();
  });

  test('starts a line from the start position and after the last move', () => {
    expect(play(['d2d4'], at(0)).lines[0]).toMatchObject({ from: 0, parent: null, move: { ply: 1, san: 'd4' } });
    expect(play(['e1g1'], at(8)).lines[0]).toMatchObject({ from: 8, parent: null, move: { ply: 9, san: 'O-O' } });
  });

  test('plays a promotion', () => {
    const setUp = fromPosition(PROMOTION);
    const { lines } = play(['a7a8q'], at(0), [], setUp);
    expect(lines[0].move).toMatchObject({ san: 'a8=Q', uci: 'a7a8q', fenBefore: PROMOTION });
    expect(lines[0].move.fenAfter.startsWith('Q7/7k/')).toBe(true);
    expect(playAt(setUp, [], at(0), 'a7a8')).toBeNull();
  });

  test('plays castling', () => {
    const { move } = play(['e1g1'], at(6)).lines[0];
    expect(move).toMatchObject({ san: 'O-O', uci: 'e1g1', captured: false });
    expect(move.fenAfter).toContain('/RNBQ1RK1 b kq ');
  });

  test('plays en passant', () => {
    const passing = parseGame('1. e4 a6 2. e5 d5 3. h3 *');
    const { move } = play(['e5d6'], at(4), [], passing).lines[0];
    expect(move).toMatchObject({ san: 'exd6', captured: true });
    expect(move.fenAfter.startsWith('rnbqkbnr/1pp1pppp/p2P4/8/')).toBe(true);
  });
});

describe('stepFrom', () => {
  const step = (lines: Lines, place: Place, to: Step) => stepFrom(game, lines, place, to);

  test('walks a line and leaves it at its start', () => {
    const lines = ng5d5exd5();
    expect(step(lines, at(6, 1), 'previous')).toEqual(at(6));
    expect(step(lines, at(6, 3), 'previous')).toEqual(at(6, 2));
    expect(step(lines, at(6, 1), 'next')).toEqual(at(6, 2));
    expect(step(lines, at(6, 1), 'last')).toEqual(at(6, 3));
    expect(step(lines, at(6, 3), 'next')).toEqual(at(6, 3));
    expect(step(lines, at(6, 3), 'first')).toEqual(at(0));
  });

  test('stops at both ends of the game', () => {
    expect(step([], at(0), 'previous')).toEqual(at(0));
    expect(step([], at(8), 'next')).toEqual(at(8));
    expect(step([], at(3), 'previous')).toEqual(at(2));
    expect(step([], at(3), 'next')).toEqual(at(4));
    expect(step([], at(3), 'first')).toEqual(at(0));
    expect(step([], at(3), 'last')).toEqual(at(8));
  });

  test('follows the first move played at a branch', () => {
    const first = play(['f3g5', 'd7d5', 'e4d5'], at(6)).lines;
    const { lines } = play(['d8e7'], at(6, 1), first);
    expect(step(lines, at(6, 1), 'next')).toEqual(at(6, 2));
    expect(step(lines, at(6, 1), 'last')).toEqual(at(6, 3));
  });
});

describe('pathTo', () => {
  test('lists the moves from the start of the line', () => {
    const { lines } = play(['d8e7'], at(6, 1), ng5d5exd5());
    expect(pathTo(lines, 3).map((l) => l.id)).toEqual([1, 2, 3]);
    expect(pathTo(lines, 4).map((l) => l.id)).toEqual([1, 4]);
  });
});

describe('lineBlocks', () => {
  test('puts a branch and a second line after the first line', () => {
    const main = play(['f3g5', 'd7d5', 'e4d5', 'c6a5'], at(6)).lines;
    const branched = play(['f6d5'], at(6, 3), main).lines;
    const { lines } = play(['e1g1', 'f6e4'], at(6), branched);
    expect(lineBlocks(lines, 6)).toEqual([
      { depth: 0, ids: [1, 2, 3, 4] }, { depth: 1, ids: [5] }, { depth: 0, ids: [6, 7] },
    ]);
    expect(lineBlocks(lines, 5)).toEqual([]);
  });

  test('breaks a line right after the move that has another choice', () => {
    const main = play(['f3g5', 'd7d5', 'e4d5'], at(6)).lines;
    const second = play(['d8e7'], at(6, 1), main).lines;                 // 4, another reply to Ng5
    const { lines } = play(['g5f3'], at(6, 4), second);                  // 5, one level further in
    const { lines: all } = play(['b1c3'], at(6, 4), lines);              // 6, another choice after 4
    expect(lineBlocks(all, 6)).toEqual([
      { depth: 0, ids: [1, 2] }, { depth: 1, ids: [4, 5] }, { depth: 2, ids: [6] }, { depth: 0, ids: [3] },
    ]);
  });
});

describe('removing from a line', () => {
  // 1 Ng5, 2 d5, 3 exd5, 4 Na5 with the branch 5 Nxd5, 6 d4 instead of 4; and 7 O-O, a line of its own.
  const branched = () => {
    const main = play(['f3g5', 'd7d5', 'e4d5', 'c6a5'], at(6)).lines;
    const second = play(['f6d5', 'd2d4'], at(6, 3), main).lines;
    return play(['e1g1'], at(6), second).lines;
  };
  const ids = (lines: Lines) => lines.map((l) => l.id);

  test.each([[1, 1], [3, 1], [4, 1], [5, 5], [6, 5], [7, 7]])('the line of move %i starts with move %i', (id, start) =>
    expect(lineStart(branched(), id)).toBe(start));

  test('takes out the move and all that follows it, and leaves the old lines as they were', () => {
    const lines = branched();
    expect(ids(removeFrom(lines, at(6, 7), 3).lines)).toEqual([1, 2, 7]);
    expect(ids(removeFrom(lines, at(6, 7), 4).lines)).toEqual([1, 2, 3, 5, 6, 7]);
    expect(ids(removeFrom(lines, at(6, 7), 1).lines)).toEqual([7]);
    expect(ids(lines)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  test('goes to the move before when the move on the board is taken out', () => {
    const lines = branched();
    expect(removeFrom(lines, at(6, 6), 3).place).toEqual(at(6, 2));
    expect(removeFrom(lines, at(6, 6), 6).place).toEqual(at(6, 5));
    expect(removeFrom(lines, at(6, 6), 1).place).toEqual(at(6));
  });

  test('stays where it is otherwise', () => {
    const lines = branched();
    expect(removeFrom(lines, at(6, 2), 3).place).toEqual(at(6, 2));
    expect(removeFrom(lines, at(2), 1).place).toEqual(at(2));
  });

  test('a move played afterwards does not take the id of one that is still there', () => {
    const { lines } = removeFrom(branched(), at(6, 3), 4);                // six are left, 7 among them
    const played = play(['f6g4'], at(6, 3), lines);
    expect(new Set(ids(played.lines)).size).toBe(7);
  });
});

describe('legalMoves', () => {
  test('lists every move from the start', () => {
    const moves = legalMoves(game.moves[0].fenBefore);
    expect([...moves.values()].flat()).toHaveLength(20);
    expect(moves.get('g1')!.slice().sort()).toEqual(['f3', 'h3']);
  });

  test.each([
    ['checkmate', 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3'],
    ['stalemate', '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'],
    ['two bare kings', '7k/8/8/8/8/8/8/K7 w - - 0 1'],
  ])('is empty after %s', (_name, fen) => expect(legalMoves(fen).size).toBe(0));

  // A real game may go on past the fifty-move mark until a draw is claimed.
  test('still lists the moves at the fifty-move mark', () => {
    expect(legalMoves('7k/8/8/8/8/8/R7/K7 w - - 100 80').get('a2')).toContain('a8');
  });

  test('lists castling as the move of the king', () => {
    expect(legalMoves(game.moves[5].fenAfter).get('e1')).toContain('g1');
  });

  test('lists a promotion square once', () => {
    expect(legalMoves(PROMOTION).get('a7')).toEqual(['a8']);
  });
});

describe('isPromotion', () => {
  test('is true for a pawn reaching the last rank', () => expect(isPromotion(PROMOTION, 'a7', 'a8')).toBe(true));
  test('is false for a king reaching the last rank', () =>
    expect(isPromotion('8/K6k/8/8/8/8/8/8 w - - 0 1', 'a7', 'a8')).toBe(false));
});

describe('in an analysis', () => {
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const analysis = createAnalysis(START).game;

  test('starts on its own position and plays from there', () => {
    const { lines, place } = play(['e2e4', 'e7e5'], at(0), [], analysis);
    expect(fenAt(analysis, [], at(0))).toBe(START);
    expect(place).toEqual(at(0, 2));
    expect(lines[1]).toMatchObject({ from: 0, parent: 1, move: { ply: 2, san: 'e5' } });
  });

  test('counts on from the move number of the position', () => {
    const late = createAnalysis('4k3/8/8/8/8/8/8/4K2R b K - 5 23').game;
    const { lines } = play(['e8d7', 'e1g1'], at(0), [], late);
    expect(lines.map((l) => l.move.ply)).toEqual([46, 47]);
  });

  test('Next and Last go into the first line from the start', () => {
    const { lines } = play(['e2e4', 'e7e5'], at(0), [], analysis);
    expect(stepFrom(analysis, lines, at(0), 'next')).toEqual(at(0, 1));
    expect(stepFrom(analysis, lines, at(0), 'last')).toEqual(at(0, 2));
    expect(stepFrom(analysis, lines, at(0), 'previous')).toEqual(at(0));
    expect(stepFrom(analysis, [], at(0), 'next')).toEqual(at(0));
  });
});

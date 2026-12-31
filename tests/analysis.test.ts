import { Chess } from 'chess.js';
import { expect, test } from 'vitest';
import { createAnalysis, isAnalysis } from '../src/core/analysis';
import { gameOnBoard, linesOf } from '../src/core/boardGame';
import { startCoach } from '../src/core/coach';
import { readFen } from '../src/core/fen';
import { isCheck, playAt, type Lines, type Place } from '../src/core/lines';
import { parseGame } from '../src/core/pgn';
import type { GameReview } from '../src/core/types';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const MESSAGE = 'This position cannot be analyzed. Check that it is a complete FEN.';

test.each([
  ['spaces around it', `  ${START} `, START],
  ['no move counters', '4k3/8/8/8/8/8/8/4K2R w K', '4k3/8/8/8/8/8/8/4K2R w K - 0 1'],
  ['castling rights without the rook', '4k3/8/8/8/8/8/8/4K2R w KQkq - 0 1', '4k3/8/8/8/8/8/8/4K2R w K - 0 1'],
  ['castling rights without the king', '8/4k3/8/8/8/8/4K3/7R w K - 0 1', '8/4k3/8/8/8/8/4K3/7R w - - 0 1'],
  ['a position that is checkmate', 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3',
    'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3'],
  ['an en passant square behind a pawn', '4k3/8/8/8/3pP3/8/8/4K3 b - e3 0 1', '4k3/8/8/8/3pP3/8/8/4K3 b - e3 0 1'],
  ['an en passant square without a pawn', '4k3/8/8/8/3p4/8/8/4K3 b - e3 0 1', '4k3/8/8/8/3p4/8/8/4K3 b - - 0 1'],
  ['an en passant square with the wrong pawn', '4k3/8/8/3PP3/8/8/8/4K3 w - e6 0 1', '4k3/8/8/3PP3/8/8/8/4K3 w - - 0 1'],
  ['an en passant square the pawn cannot have passed', '4k3/4p3/8/3Pp3/8/8/8/4K3 w - e6 0 1', '4k3/4p3/8/3Pp3/8/8/8/4K3 w - - 0 1'],
  ['nine queens', '4k3/8/8/8/8/8/QQQQQ3/QQQQK3 b - - 0 1', '4k3/8/8/8/8/8/QQQQQ3/QQQQK3 b - - 0 1'],
])('readFen accepts %s', (_name, text, fen) => expect(readFen(text)).toBe(fen));

test.each([
  ['nothing', ''],
  ['other text', 'hello'],
  ['no black king', '8/8/8/8/8/8/8/4K3 w - - 0 1'],
  ['a king that could be taken', '4k3/8/8/8/8/8/4Q3/4K3 w - - 0 1'],
  ['more than 16 pieces of one side', 'QQQQkQQQ/QQQQQQQQ/QQQQQQQQ/8/8/8/8/4K3 b - - 0 1'],
  ['nine pawns', '4k3/8/8/8/8/P7/PPPPPPPP/4K3 w - - 0 1'],
  ['more promoted pieces than missing pawns', '3qk3/8/8/8/8/8/PPPPPPPP/QQ2K3 w - - 0 1'],
  ['a third knight beside eight pawns', '4k3/8/8/8/8/N7/PPPPPPPP/1N2K1N1 w - - 0 1'],
  ['a move number beyond any game', '4k3/8/8/8/8/8/8/4K2R w K - 0 1000000'],
  ['a halfmove clock beyond any game', '4k3/8/8/8/8/8/8/4K2R w K - 1000000 1'],
])('readFen refuses %s', (_name, text) => expect(() => readFen(text)).toThrow(MESSAGE));

test('an analysis is a review without moves', () => {
  const review = createAnalysis(START);
  expect(review).toMatchObject({ moves: [], you: null, opening: null, accuracy: { w: null, b: null }, version: 3 });
  expect(review.game).toMatchObject({ white: 'White', black: 'Black', result: '*', moves: [], startFen: START });
  expect(isAnalysis(review)).toBe(true);
});

test('a reviewed game is no analysis', () => {
  expect(isAnalysis({ ...createAnalysis(START), game: parseGame('1. e4 e5 *') })).toBe(false);
});

test('the coach invites a move, unless the position is finished', () => {
  expect(startCoach(createAnalysis(START), null)).toEqual({
    tag: 'Analysis', title: 'Your move', text: 'Play a move for either side and I will tell you what I think of it. Press Review to have the whole line reviewed.',
  });
  const mated = createAnalysis('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3');
  expect(startCoach(mated, null)).toEqual({
    tag: 'Analysis', title: 'The game is over here', text: 'There is no move to play in this position. Load another one to go on.',
  });
});

test('the coach does not say that a dead drawn position has no moves', () => {
  expect(startCoach(createAnalysis('4k3/8/8/8/8/8/8/4K3 w - - 0 1'), null)).toEqual({
    tag: 'Analysis', title: 'The game is over here', text: 'Neither side can win this position. Load another one to go on.',
  });
});

test('no pawn appears from an en passant square', () => {
  const start = readFen('4k3/8/8/8/3p4/8/8/4K3 b - e3 0 1');
  expect(new Chess(start).move('Kd7').after).toBe('8/3k4/8/8/3p4/8/8/4K3 w - - 1 2');
});

test('isCheck sees a check on the side to move', () => {
  expect(isCheck('4k3/8/8/8/8/8/4Q3/4K3 b - - 0 1')).toBe(true);
  expect(isCheck(START)).toBe(false);
});

const AT_START: Place = { ply: 0, line: null };
/** Plays the moves one after another from `place`. */
const play = (on: GameReview, ucis: string, place: Place = AT_START, lines: Lines = []) =>
  ucis.split(' ').reduce((now, uci) => playAt(on.game, now.lines, now.place, uci)!, { lines, place });

const GAME = parseGame('[White "Ann"]\n[Black "Bob"]\n[Date "2024.01.02"]\n[WhiteElo "1500"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 1-0');

test('a loaded game stands on the board as one line, with its players', () => {
  const board = createAnalysis(START, GAME);
  expect(isAnalysis(board)).toBe(true);
  expect(board.game).toMatchObject({ white: 'Ann', black: 'Bob', moves: [], startFen: START });
  const lines = linesOf(GAME);
  expect(lines.map(l => [l.id, l.from, l.parent, l.move.san])).toEqual([[1, 0, null, 'e4'], [2, 0, 1, 'e5'], [3, 0, 2, 'Nf3'], [4, 0, 3, 'Nc6']]);
  expect(startCoach(board, null)).toEqual({
    tag: 'Analysis', title: 'Your game is on the board',
    text: 'Step through it and try other moves, or press Review to have the whole game reviewed.',
  });
});

test('the loaded game is reviewed as it is, from any place in it', () => {
  const board = createAnalysis(START, GAME);
  for (const line of [null, 2, 4]) expect(gameOnBoard({ review: board, lines: linesOf(GAME), place: { ply: 0, line } })).toBe(GAME);
});

test('a changed game is not the game of its players', () => {
  const board = createAnalysis(START, GAME);
  const { lines, place } = play(board, 'f1c4', { ply: 0, line: 2 }, linesOf(GAME));
  const game = gameOnBoard({ review: board, lines, place })!;
  expect(game).toMatchObject({ white: 'White', black: 'Black', date: '', result: '*' });
  expect(game.whiteElo).toBeUndefined();
  expect(game.moves.map(m => m.san)).toEqual(['e4', 'e5', 'Bc4']);
  expect(gameOnBoard({ review: board, lines, place: { ply: 0, line: 4 } })).toBe(GAME);
  const longer = play(board, 'f1b5', { ply: 0, line: 4 }, linesOf(GAME));
  expect(gameOnBoard({ review: board, lines: longer.lines, place: longer.place })).toMatchObject({ white: 'White', result: '*' });
});

test('moves played by hand are a game, with the result they lead to', () => {
  const board = createAnalysis(START);
  expect(gameOnBoard({ review: board, lines: [], place: AT_START })).toBeNull();
  const { lines, place } = play(board, 'f2f3 e7e5 g2g4 d8h4');
  const game = gameOnBoard({ review: board, lines, place })!;
  expect(game).toEqual({ ...parseGame('1. f3 e5 2. g4 Qh4# 0-1') });
});

test('a game from a FEN is the one a PGN with that FEN gives', () => {
  const fen = '4k3/8/8/8/8/8/8/4K2R b K - 5 23';
  const { lines, place } = play(createAnalysis(fen), 'e8d7 e1g1');
  expect(gameOnBoard({ review: createAnalysis(fen), lines, place })).toEqual(parseGame(`[FEN "${fen}"]\n\n23... Kd7 24. O-O *`));
});

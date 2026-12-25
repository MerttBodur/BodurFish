import { Chess } from 'chess.js';
import { expect, test } from 'vitest';
import { createAnalysis, isAnalysis, readFen } from '../src/core/analysis';
import { startCoach } from '../src/core/coach';
import { isCheck } from '../src/core/lines';
import { parseGame } from '../src/core/pgn';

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
    tag: 'Analysis', title: 'Your move', text: 'Play a move for either side and I will tell you what I think of it.',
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

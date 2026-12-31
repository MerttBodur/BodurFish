import { parseGame } from '../src/core/pgn';
import { expect, test } from 'vitest';
import type { GameReview, Label, ReviewedMove } from '../src/core/types';
import { betterMove, evalText, evalWords, graphLabel, graphPaths, graphPly, movesText, pgnText, nextMistake, playerMistakes, stickerAt, whitePoints } from '../src/ui/review/format';
import { pieceCss } from '../src/ui/review/pieces';

test.each([
  [{ type: 'cp', value: 130 }, '*', '+1.3'], [{ type: 'cp', value: -40 }, '*', '−0.4'], [{ type: 'cp', value: 0 }, '*', '+0.0'],
  [{ type: 'mate', value: 3 }, '*', '+M3'], [{ type: 'mate', value: -1 }, '*', '−M1'],
  [null, '0-1', '0–1'], [null, '1/2-1/2', '½–½'],
] as const)('evalText(%j, %s) is %s', (s, r, t) => expect(evalText(s, r)).toBe(t));
test.each([
  [{ type: 'cp', value: 20 }, 'w', 'About even'], [{ type: 'cp', value: -100 }, 'w', 'Black is better'],
  [{ type: 'cp', value: 300 }, 'w', "You're winning"], [{ type: 'mate', value: -1 }, null, 'Black mates next move'],
  [{ type: 'mate', value: 3 }, 'w', 'You mate in 3'], [null, null, 'Black won'],
] as const)('evalWords(%j, %s) is %s', (s, you, w) => expect(evalWords(s, '0-1', you)).toBe(w));
test('sticker on h8, white at the bottom', () => expect(stickerAt('h8', 'white')).toEqual({ left: '100%', top: '0%' }));
test('sticker on a1, board flipped', () => expect(stickerAt('a1', 'black')).toEqual({ left: '100%', top: '0%' }));
test('sticker on e4, white at the bottom', () => expect(stickerAt('e4', 'white')).toEqual({ left: '62.5%', top: '50%' }));

const played = (label: Label, uci: string, best: string): ReviewedMove => ({
  ply: 7, color: 'w', san: 'Nxe5', uci, fenBefore: '', fenAfter: '', captured: true, label, loss: 0, before: 0.5, after: 0.5,
  bestSan: 'Nxd4', evalAfter: null, lineAfter: [], bestLine: [best, 'e5d4'],
});
test.each(['Good', 'Tricky', 'Miss', 'Inaccuracy', 'Mistake', 'Blunder'] as const)('betterMove after a %s is the best move', label =>
  expect(betterMove(played(label, 'f3e5', 'f3d4'))).toBe('f3d4'));
test.each(['Book', 'Best', 'Excellent', 'Great', 'Brilliant'] as const)('betterMove after a %s move is null', label =>
  expect(betterMove(played(label, 'f3e5', 'f3d4'))).toBeNull());
test('betterMove is null when the best move was played', () => expect(betterMove(played('Good', 'f3d4', 'f3d4'))).toBeNull());
test('betterMove is null at the start position', () => expect(betterMove(undefined)).toBeNull());

test('pieceCss has 12 pieces', () => expect(pieceCss().match(/background-image/g)).toHaveLength(12));

const reviewOf = (...moves: Partial<ReviewedMove>[]): GameReview => ({
  game: { id: '', white: 'Ann', black: 'Bob', date: '', result: '*', moves: [] }, opening: null,
  accuracy: { w: null, b: null }, engineId: '', createdAt: 0,
  moves: moves.map((m, i) => ({ ...played('Good', 'f3e5', 'f3d4'), ply: i + 1, color: i % 2 ? 'b' : 'w', ...m })),
});
const rounded = (points: number[]) => points.map(p => Number(p.toFixed(4)));
test("whitePoints turns Black moves to White's side", () =>
  expect(rounded(whitePoints(reviewOf({ before: 0.55, after: 0.6 }, { before: 0.4, after: 0.7 })))).toEqual([0.55, 0.6, 0.3]));
test("whitePoints starts from White's side when Black moves first", () =>
  expect(rounded(whitePoints(reviewOf({ color: 'b', before: 0.4, after: 0.3 })))).toEqual([0.6, 0.7]));

test('graph with one move has two points and no NaN', () => {
  const g = graphPaths([0.5, 0.6], 1, []);
  expect(g.area).not.toMatch(/NaN|Infinity/);
  expect(g.area).toBe('M8 150L8.0 76.0L284.0 62.0L284 150Z');
  expect(g.now).toBe('M284.0 0V150');
});
test('graph marker at the start', () => expect(graphPaths([0.5, 0.6, 0.4], 0, []).now).toBe('M8.0 0V150'));
test('graph dots sit on their moves and stay inside the graph', () => {
  expect(graphPaths([0.5, 0.6, 0], 0, []).dots).toBe('');
  expect(graphPaths([0.5, 0.6, 0], 0, [1, 2]).dots)
    .toBe('M141.0 62.0a5 5 0 1 1 10 0a5 5 0 1 1 -10 0ZM279.0 141.0a5 5 0 1 1 10 0a5 5 0 1 1 -10 0Z');
});
test.each([[0, 0], [8, 0], [76, 0], [78, 1], [146, 1], [216, 2], [292, 2]])('graph x %d is nearest to ply %d', (x, ply) =>
  expect(graphPly(x, 3)).toBe(ply));
test('graphLabel puts the graph in words', () => expect(graphLabel([0.52, 0.6, 0.004], 1))
  .toBe("White's winning chance: 52% at the start, 60% at the current move, 0% at the end"));

test('playerMistakes lists the Mistake, Miss and Blunder moves of one side', () => {
  const { moves } = reviewOf({ label: 'Mistake' }, { label: 'Blunder' }, { label: 'Miss' }, { label: 'Miss' },
    { label: 'Blunder' }, {}, { label: 'Inaccuracy' });
  expect(playerMistakes(moves, 'w')).toEqual([1, 3, 5]);
  expect(playerMistakes(moves, 'b')).toEqual([2, 4]);
  expect(playerMistakes(moves, null)).toEqual([]);
});

test('playerMistakes counts from the start of the game, not from the number on paper', () => {
  const { moves } = reviewOf({ ply: 46, color: 'b', label: 'Blunder' }, { ply: 47, color: 'w' }, { ply: 48, color: 'b', label: 'Miss' });
  expect(playerMistakes(moves, 'b')).toEqual([1, 3]);
});

test('nextMistake is the first one after the current ply, else the first of all', () => {
  expect(nextMistake([3, 7, 13], 0)).toBe(3);
  expect(nextMistake([3, 7, 13], 3)).toBe(7);
  expect(nextMistake([3, 7, 13], 8)).toBe(13);
  expect(nextMistake([3, 7, 13], 13)).toBe(3);
  expect(nextMistake([], 5)).toBeNull();
});

test('pgnText can be loaded again, also from a set position', () => {
  const FEN = '4k3/8/8/8/8/8/8/4K2R b K - 5 23';
  const { moves } = parseGame(`[FEN "${FEN}"]\n\n23... Kd7 24. O-O *`);
  expect(pgnText(moves)).toBe(`[SetUp "1"] [FEN "${FEN}"] 23... Kd7 24. O-O`);
  expect(parseGame(pgnText(moves)).moves).toEqual(moves);
  expect(pgnText(parseGame('1. e4 e5 *').moves)).toBe('1. e4 e5');
  expect(pgnText([])).toBe('');
});

test('movesText numbers the moves as in a PGN', () => {
  const { moves } = reviewOf({ san: 'e4' }, { san: 'e5' }, { san: 'Nf3' });
  expect(movesText(moves)).toBe('1. e4 e5 2. Nf3');
  const late = reviewOf({ ply: 46, color: 'b', san: 'Kd7' }, { ply: 47, color: 'w', san: 'O-O' });
  expect(movesText(late.moves)).toBe('23... Kd7 24. O-O');
  expect(movesText([])).toBe('');
});

import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { listGames, parseGame } from '../src/core/pgn';

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const knightShuffle = (n: number) => {
  const cycle = ['Nf3', 'Nf6', 'Ng1', 'Ng8'];
  return Array.from({ length: n }, (_, i) => (i % 2 === 0 ? `${i / 2 + 1}. ` : '') + cycle[i % 4]).join(' ') + ' *';
};

test('special moves keep their exact UCI form', () => {
  const uci = parseGame(fixture('special-moves.pgn')).moves.map(m => m.uci);
  expect(uci).toHaveLength(15);
  expect(uci[4]).toBe('e5d6');    // en passant
  expect(uci[8]).toBe('c7b8q');   // promotion
  expect(uci[14]).toBe('e1g1');   // castling
});
test('clock comments, variations, NAGs and 0-0 are accepted', () => {
  const g = parseGame('1. e4 {[%clk 0:03:00]} e5 $1 (1... c5 2. Nf3) 2. Nf3 Nc6 3. Bc4 Bc5 4. 0-0 Nf6 1-0');
  expect(g.moves.map(m => m.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O', 'Nf6']);
});
test('a byte-order mark, Windows line endings and two games', () => {
  const games = listGames('\uFEFF[White "A"]\r\n[Black "B"]\r\n\r\n1. e4 *\r\n\r\n[White "C"]\r\n[Black "D"]\r\n\r\n1. d4 *\r\n');
  expect(games.map(g => g.white)).toEqual(['A', 'C']);
  expect(parseGame(games[1].pgn).moves[0].san).toBe('d4');
});
test('a bracket inside a comment does not start a new game', () => {
  expect(listGames('[White "A"]\n\n1. e4 {see\n[Note "x"]} e5 *')).toHaveLength(1);
});
test.each([
  ['', 'empty'], ['hello world', 'unreadable'], ['1. e4 e5 2. Ke3 *', 'unreadable'],
  ['[Variant "Chess960"]\n\n1. e4 *', 'variant'],
  ['[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4Q3/4K3 w - - 0 1"]\n\n1. Qd2 *', 'bad-fen'],
  ['[Fen "4k3/8/8/8/8/8/4Q3/4K3 w - - 0 1"]\n\n1. Qd2 *', 'bad-fen'],
  ['[White "A"]\n\n*', 'no-moves'], [knightShuffle(602), 'too-long'],
])('rejects %#', (pgn, code) => expect(() => parseGame(pgn)).toThrow(expect.objectContaining({ code })));
test('exactly 600 single moves is accepted', () => expect(parseGame(knightShuffle(600)).moves).toHaveLength(600));
test('the opera game reads its tags and moves', () => {
  const g = parseGame(fixture('opera.pgn'));
  expect([g.white, g.black, g.date, g.result]).toEqual(['Morphy', 'Duke and Count', '1858.??.??', '1-0']);
  expect(g.moves).toHaveLength(33);
  expect(g.moves[0]).toMatchObject({ ply: 1, color: 'w', san: 'e4', uci: 'e2e4', captured: false });
  expect(g.moves[6].captured).toBe(true);
  expect(g.id.startsWith('Morphy|Duke and Count|1858.??.??|e2e4 e7e5 ')).toBe(true);
});

test('escaped quotes in a tag are read', () => {
  const pgn = '[Event "The \\"Big\\" Open"]\n[White "Foo \\"Bar\\""]\n[Black "B"]\n\n1. e4 e5 *';
  expect(listGames(pgn)[0].white).toBe('Foo "Bar"');
  expect(parseGame(pgn).white).toBe('Foo "Bar"');
});
test('a brace in a tag value or after a semicolon does not merge games', () => {
  expect(listGames('[Event "Club {A"]\n[White "A"]\n\n1. e4 *\n\n[White "C"]\n\n1. d4 *')).toHaveLength(2);
  expect(listGames('[White "A"]\n\n1. e4 ; note {\n*\n\n[White "C"]\n\n1. d4 *')).toHaveLength(2);
});
test('a game from a set position is numbered from its FEN', () => {
  const g = parseGame('[Variant "From Position"]\n[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/8/4K2R b K - 5 23"]\n\n23... Kd7 24. O-O *');
  expect(g.moves.map(m => [m.ply, m.color, m.san])).toEqual([[46, 'b', 'Kd7'], [47, 'w', 'O-O']]);
  expect(g.moves[0].fenBefore).toBe('4k3/8/8/8/8/8/8/4K2R b K - 5 23');
});
test('a set position without its SetUp tag, and with castling rights it cannot have', () => {
  const g = parseGame('[FEN "4k3/8/8/8/8/8/8/4K2R w KQkq - 0 1"]\n\n1. O-O *');
  expect(g.moves[0].fenBefore).toBe('4k3/8/8/8/8/8/8/4K2R w K - 0 1');
});
test.each([
  ['indented tags', '[White "A"]\n  [SetUp "1"]\n  [FEN "4k3/8/8/8/8/8/8/4K2R b K - 5 23"]\n\n23... Kd7 *'],
  ['tags and moves on one line', '[SetUp "1"] [FEN "4k3/8/8/8/8/8/8/4K2R b K - 5 23"] 23... Kd7 *'],
])('the FEN is read from %s', (_name, pgn) => {
  expect(parseGame(listGames(pgn)[0].pgn).moves[0]).toMatchObject({ ply: 46, color: 'b', fenBefore: '4k3/8/8/8/8/8/8/4K2R b K - 5 23' });
});
test('a bad FEN is refused wherever its tag stands', () => {
  expect(() => parseGame('[SetUp "1"] [FEN "4k3/8/8/8/8/8/4Q3/4K3 w - - 0 1"] 1. Qd2 *')).toThrow(expect.objectContaining({ code: 'bad-fen' }));
});
test('a FEN in a comment is not the start of the game', () => {
  expect(parseGame('1. e4 {\n[FEN "4k3/8/8/8/8/8/8/4K3 w - - 0 1"]\n} e5 *').moves).toHaveLength(2);
});
test('the same moves from two positions are two games', () => {
  const from = (fen: string) => parseGame(`[FEN "${fen}"]\n\n1. Kd2 *`).id;
  expect(from('4k3/8/8/8/8/8/8/4K3 w - - 0 1')).not.toBe(from('4k3/8/8/8/8/8/P7/4K3 w - - 0 1'));
  expect(from('rnbqkbnr/pppppppp/8/8/8/8/PPP2PPP/RNBQKBNR w KQkq - 0 1')).not.toBe(parseGame('1. e4 *').id);
});
test('the normal start as a set position is a normal game', () => {
  const start = '[Variant "From Position"]\n[SetUp "1"]\n[FEN "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"]\n\n1. e4 *';
  expect(parseGame(start).id).toBe(parseGame('1. e4 *').id);
});
test('the game list takes the result from the moves when there is no Result tag', () => {
  expect(listGames('[White "A"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0')[0].result).toBe('1-0');
});

test('keeps the site and both ratings', () => {
  const g = parseGame('[Site "https://lichess.org/abc"]\n[WhiteElo "1840"]\n[BlackElo "?"]\n\n1. e4 *');
  expect(g).toMatchObject({ site: 'https://lichess.org/abc', whiteElo: 1840 });
  expect(g.blackElo).toBeUndefined();
});

test('the time control is kept, and an unknown one is left out', () => {
  expect(parseGame('[TimeControl "180+2"]\n\n1. e4 *').timeControl).toBe('180+2');
  expect(parseGame('[TimeControl "-"]\n\n1. e4 *').timeControl).toBe('-');
  expect('timeControl' in parseGame('[TimeControl "?"]\n\n1. e4 *')).toBe(false);
  expect('timeControl' in listGames('[TimeControl ""]\n\n1. e4 *')[0]).toBe(false);
  expect(listGames('[Site "Chess.com"]\n[WhiteElo "1200"]\n[BlackElo "?"]\n[TimeControl "600"]\n\n1. e4 *')[0])
    .toMatchObject({ site: 'Chess.com', whiteElo: 1200, timeControl: '600' });
});

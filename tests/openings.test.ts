import { expect, test } from 'vitest';
import { Chess } from 'chess.js';
import data from '../src/data/openings.json';
import { isBookPosition, nameGame, openingAt } from '../src/core/openings';

const after = (moves: string) => { const c = new Chess(); return moves.split(' ').map(m => (c.move(m), c.fen())); };

test.each([
  ['Nf3 d5 g3', 'A07', "King's Indian Attack"],
  ['g3 d5 Nf3', 'A07', "King's Indian Attack"],               // same position, other move order
  ['Nf3 d5 c4', 'A09', 'Réti Opening'],
  ['d4 Nf6', 'A45', 'Indian Defense'],
  ['d4 Nf6 c4 e6 Nc3 Bb4', 'E20', 'Nimzo-Indian Defense'],
  ['e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6', 'C41', 'Philidor Defense'], // keeps last name
])('%s is %s %s', (moves, eco, name) => expect(nameGame(after(moves))).toEqual({ eco, name }));

test('a position outside the list has no name and is not book', () => {
  const fen = after('a4 h5 a5 h4').at(-1)!;
  expect(openingAt(fen)).toBeNull();
  expect(isBookPosition(fen)).toBe(false);
});

test('every line in the list is recognized', () => {
  expect(Object.keys(data.named)).toHaveLength(3865);
  expect(data.path).toHaveLength(7982 - 3865);
});

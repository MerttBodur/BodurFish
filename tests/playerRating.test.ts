import { expect, test } from 'vitest';
import { parseGame } from '../src/core/pgn';
import { playerRating } from '../src/core/playerRating';

const game = (site: string) => ({ ...parseGame('1. e4 *'), site, whiteElo: 1000, blackElo: 1500 });
test.each([
  ['https://lichess.org/x', 'w', 1000],
  ['https://lichess.org/x', 'b', 1500],
  ['Chess.com', 'w', 1425],                // through the Chess.com table
  ['Some club', 'w', null],                // unknown site: nobody knows what its ratings mean
  ['https://lichess.org/x', null, null],
] as const)('%s as %s gives %s', (site, you, expected) => expect(playerRating(game(site), you)).toBe(expected));
test('a game without a rating gives none', () =>
  expect(playerRating({ ...game('https://lichess.org/x'), whiteElo: undefined }, 'w')).toBeNull());
test('an Elo out of range gives none', () =>
  expect(playerRating({ ...game('lichess.org'), whiteElo: 100 }, 'w')).toBeNull());

// The older cases keep their numbers, because a game without a time control counts as blitz.
test('the game type decides the conversion', () => {
  const g = { ...game('Chess.com'), whiteElo: 1085, timeControl: '600' };
  expect(playerRating(g, 'w')).toBe(1290);
  expect(playerRating({ ...game('https://lichess.org/x'), whiteElo: 1740, timeControl: '900+10' }, 'w')).toBe(1555);
});

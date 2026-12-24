import { expect, test } from 'vitest';
import { parseGame } from '../src/core/pgn';
import { playerRating } from '../src/core/playerRating';

const game = (site: string) => ({ ...parseGame('1. e4 *'), site, whiteElo: 1000, blackElo: 1500 });
test.each([
  ['https://lichess.org/x', 'w', 1700, 1000],
  ['https://lichess.org/x', 'b', null, 1500],
  ['Chess.com', 'w', null, 1425],          // through the Chess.com table
  ['Some club', 'w', 1700, 1700],          // unknown site: the saved rating
  ['Some club', 'w', null, null],
  ['https://lichess.org/x', null, 1700, 1700],
] as const)('%s as %s with saved %s gives %s', (site, you, saved, expected) =>
  expect(playerRating(game(site), you, saved)).toBe(expected));
test('an Elo out of range falls back to the saved rating', () =>
  expect(playerRating({ ...game('lichess.org'), whiteElo: 100 }, 'w', 1600)).toBe(1600));

// The older cases keep their numbers, because a game without a time control counts as blitz.
test('the game type decides the conversion', () => {
  const g = { ...game('Chess.com'), whiteElo: 1085, timeControl: '600' };
  expect(playerRating(g, 'w', null)).toBe(1290);
  expect(playerRating({ ...game('https://lichess.org/x'), whiteElo: 1740, timeControl: '900+10' }, 'w', null)).toBe(1555);
});

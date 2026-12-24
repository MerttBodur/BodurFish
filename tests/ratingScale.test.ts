import { expect, test } from 'vitest';
import { LEVEL_CHOICES, MAX_RATING, MIN_RATING, isValidRating, scaleOf, toLichessBlitz } from '../src/core/ratingScale';

test.each([
  ['chesscomBlitz', 1000, 1425],
  ['chesscomBlitz', 1050, 1458],
  ['chesscomBlitz', 400, 990],
  ['chesscomBlitz', 3100, 2845],
  ['fide', 1800, 1850],
  ['fide', 1500, 1455],
  ['fide', 2485, 2745],
] as const)('%s %i converts to %i', (scale, rating, expected) => {
  expect(toLichessBlitz(scale, rating)).toBe(expected);
});

test.each([
  ['chesscomRapid', 1085, 1290], ['chesscomRapid', 1995, 2080], ['chesscomBullet', 1900, 2080],
  ['lichessBullet', 2135, 2080], ['lichessRapid', 1740, 1555], ['lichessClassical', 1770, 1555], ['lichessBlitz', 1777, 1777],
] as const)('%s %i converts to %i', (scale, rating, expected) => expect(toLichessBlitz(scale, rating)).toBe(expected));
test.each([
  ['lichess', 'ultraBullet', 'lichessBullet'], ['lichess', 'correspondence', 'lichessClassical'], ['chesscom', 'daily', 'chesscomRapid'],
  ['lichess', null, 'lichessBlitz'], ['chesscom', null, 'chesscomBlitz'],
] as const)('%s %s uses %s', (site, type, scale) => expect(scaleOf(site, type)).toBe(scale));

test('the result is limited to the allowed range', () => {
  expect(toLichessBlitz('chesscomBlitz', -500)).toBe(MIN_RATING);
  expect(toLichessBlitz('fide', 9000)).toBe(MAX_RATING);
});

test('isValidRating wants a whole number in range', () => {
  expect(isValidRating(MIN_RATING)).toBe(true);
  expect(isValidRating(MAX_RATING)).toBe(true);
  expect(isValidRating(MIN_RATING - 1)).toBe(false);
  expect(isValidRating(MAX_RATING + 1)).toBe(false);
  expect(isValidRating(1500.5)).toBe(false);
  expect(isValidRating(NaN)).toBe(false);
});

test('level choices', () => {
  expect(LEVEL_CHOICES).toHaveLength(7);
  expect(LEVEL_CHOICES[0]).toEqual({ name: 'Beginner', rating: 800 });
  expect(LEVEL_CHOICES.every(l => isValidRating(l.rating))).toBe(true);
});

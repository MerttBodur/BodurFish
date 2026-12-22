import { expect, test } from 'vitest';
import { LEVEL_CHOICES, MAX_RATING, MIN_RATING, isValidRating, toLichessBlitz } from '../src/core/ratingScale';

test.each([
  ['chesscom', 1000, 1425],
  ['chesscom', 1050, 1458],
  ['chesscom', 400, 990],
  ['chesscom', 3100, 2845],
  ['fide', 1800, 1850],
  ['fide', 1500, 1455],
  ['fide', 2485, 2745],
] as const)('%s %i converts to %i', (scale, rating, expected) => {
  expect(toLichessBlitz(scale, rating)).toBe(expected);
});

test('the result is limited to the allowed range', () => {
  expect(toLichessBlitz('chesscom', -500)).toBe(MIN_RATING);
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

import { describe, expect, test } from 'vitest';
import type { MoveRating } from '../src/core/types';
import { LEVELS, formatRating, isHeroic, ratingFromCurve, ratingValue, smoothCurve } from '../src/core/moveRating';

/** A 21-value curve: `below` at every level under `level`, `from` at `level` and above. */
function ramp(level: number, below: number, from: number): number[] {
  return LEVELS.map(l => (l < level ? below : from));
}

describe('move rating', () => {
  test.each([
    [[0.1, 0.3, 0.2, 0.6], [0.1, 0.25, 0.25, 0.6]],
    [[0.5, 0.4, 0.3], [0.4, 0.4, 0.4]],
    [[0.1, 0.2, 0.9], [0.1, 0.2, 0.9]],
  ])('smooths %j', (input, expected) =>
    smoothCurve(input).forEach((v, i) => expect(v).toBeCloseTo(expected[i], 6)));

  test.each([
    [ramp(1900, 0.4, 0.6), false, { level: 1850 }],
    [ramp(1900, 0.49, 0.9), false, { level: 1800 }], // 1802.4 rounds to the nearest 10
    [ramp(600, 0, 0.7), false, { level: 600 }],
    [ramp(2600, 0.1, 0.3), false, { band: '2600+' }],
    [ramp(2600, 0.01, 0.03), true, { band: '2900+' }],
  ])('rating %#', (curve, heroic, expected) => expect(ratingFromCurve(curve, heroic)).toEqual(expected));

  test.each([[0.04, 18, true], [0.05, 30, false], [0.01, 17, false]])(
    'heroic with %d at 2600 and best from depth %i', (p, depth, expected) =>
      expect(isHeroic(ramp(600, 0, p), depth)).toBe(expected));

  test('text', () => expect(([{ level: 1840 }, { level: 600 }, { band: '2600+' }, { band: '2900+' }] as MoveRating[]).map(formatRating))
    .toEqual(['1840', '≤600', '2600+', '2900+']));

  test('value of a level and of the bands', () => expect(
    [{ level: 1840 }, { band: '2600+' as const }, { band: '2900+' as const }].map(ratingValue),
  ).toEqual([1840, 2600, 2900]));
});

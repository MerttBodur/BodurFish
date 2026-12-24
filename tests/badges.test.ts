import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { badgeFor, badgeText, guessSide } from '../src/core/badges';
import { parseGame } from '../src/core/pgn';
import type { ReviewedMove, TurnRating } from '../src/core/types';

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const opera = parseGame(fixture('opera.pgn'));

const turn = (o: Partial<TurnRating> = {}): TurnRating =>
  ({ rating: { level: 1840 }, found: false, missCost: 0.15, heroic: false, ...o });
const move = (o: Partial<ReviewedMove> = {}): ReviewedMove =>
  ({ ...opera.moves[0], label: 'Mistake', loss: 0.2, before: 0.5, after: 0.3, bestSan: 'e4', evalAfter: null, lineAfter: [], bestLine: [], ...o });

test.each([
  ['Growth chance', {}, {}, 1500],
  ['Growth', { found: true, missCost: 0.12 }, { label: 'Brilliant' }, 1500],
  [null, { rating: { level: 1590 } }, {}, 1500],
  ['Growth chance', { rating: { level: 1600 } }, {}, 1500],
  [null, { missCost: 0.0499 }, {}, 1500],
  ['Growth chance', { rating: { band: '2600+' } }, {}, 2500],
  [null, { rating: { band: '2600+' } }, {}, 2501],
  ['Heroic chance', { heroic: true, rating: { band: '2900+' } }, {}, 2700],
  ['Heroic', { heroic: true, found: true, rating: { band: '2900+' } }, { label: 'Best' }, 1200],
  [null, { heroic: true, missCost: 0.04, rating: { band: '2900+' } }, {}, 1200],
  [null, {}, { label: 'Book' }, 1500],
  ['Heroic chance', { heroic: true, rating: { band: '2900+' } }, {}, null],
  [null, {}, {}, null],    // Growth needs a rating
] as const)('%s', (text, t, m, player) => {
  const b = badgeFor(move(m), turn(t), player);
  expect(b && badgeText(b)).toBe(text);
});
test.each([false, true])('a saved rating that says the best move was missed gives no badge (heroic: %s)', heroic => {
  const best = move({ label: 'Great', bestLine: [opera.moves[0].uci] });
  expect(badgeFor(best, turn({ heroic }), 1500)).toBeNull();
  expect(badgeFor(best, turn({ heroic, found: true }), 1500)?.found).toBe(true);
});
test.each([
  [['magnus'], 'w'], [[' DUKE and Count '], 'b'], [['someone'], null],
  [['magnus', 'duke and count'], null], [['duke and count', 'magnus'], null],    // both names match: no telling
] as const)(
  'side for %j', (names, side) => expect(guessSide({ ...opera, white: 'Magnus', black: 'Duke and Count' }, names)).toBe(side));

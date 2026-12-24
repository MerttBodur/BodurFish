import { expect, test } from 'vitest';
import { SITE_TYPES, TYPE_NAMES, gameType, siteOf, timeText } from '../src/core/gameTypes';

test.each([
  ['lichess', '15+0', 'ultraBullet'], ['lichess', '60+0', 'bullet'], ['lichess', '120+1', 'bullet'],
  ['lichess', '180+0', 'blitz'], ['lichess', '300+3', 'blitz'], ['lichess', '480+0', 'rapid'],
  ['lichess', '900+10', 'rapid'], ['lichess', '1500+0', 'classical'], ['lichess', '-', 'correspondence'],
  ['chesscom', '60', 'bullet'], ['chesscom', '120+1', 'bullet'], ['chesscom', '180', 'blitz'], ['chesscom', '300+5', 'blitz'],
  ['chesscom', '600', 'rapid'], ['chesscom', '900+10', 'rapid'], ['chesscom', '3600', 'rapid'], ['chesscom', '1/86400', 'daily'],
  ['lichess', undefined, null], ['chesscom', '?', null], ['chesscom', '-', null], ['lichess', '40/7200:3600', null],
] as const)('%s %s is %s', (site, tc, type) => expect(gameType(site, tc)).toBe(type));

test.each([
  ['180+0', '3+0'], ['180', '3+0'], ['900+10', '15+10'], ['90+1', '1½+1'], ['30+0', '½+0'], ['15+0', '¼+0'], ['45+0', '¾+0'],
  ['20+0', '20s+0'], ['1/86400', '1 day'], ['1/259200', '3 days'], ['-', null], [undefined, null], ['40/7200:3600', null],
] as const)('%s is written %s', (tc, text) => expect(timeText(tc)).toBe(text));

test.each([['https://lichess.org/abc', 'lichess'], ['Chess.com', 'chesscom'], ['Some club', null], [undefined, null]] as const)(
  'the Site tag %s is %s', (tag, site) => expect(siteOf(tag)).toBe(site));

test('each site lists its types, fastest first, and every type has a name', () => {
  expect(SITE_TYPES.lichess.map(t => TYPE_NAMES[t])).toEqual(
    ['UltraBullet', 'Bullet', 'Blitz', 'Rapid', 'Classical', 'Correspondence']);
  expect(SITE_TYPES.chesscom.map(t => TYPE_NAMES[t])).toEqual(['Bullet', 'Blitz', 'Rapid', 'Daily']);
});

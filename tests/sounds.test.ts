import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { parseGame } from '../src/core/pgn';
import { soundFor, soundOf } from '../src/ui/review/sounds';

const game = (name: string) => parseGame(readFileSync(new URL(`./fixtures/${name}.pgn`, import.meta.url), 'utf8')).moves;
const special = game('special-moves');
const opera = game('opera');

test.each([
  ['a plain move', special, 0, 1, 'move'],
  ['en passant', special, 4, 5, 'capture'],
  ['O-O', special, 14, 15, 'castle'],
  ['O-O-O', opera, 22, 23, 'castle'],
  ['a capture with check', opera, 20, 21, 'check'],
  ['checkmate', opera, 32, 33, 'checkmate'],
  ['a jump to the last move', opera, 0, 33, 'checkmate'],
  ['a step back', opera, 21, 20, 'move'],
  ['back to the start', opera, 1, 0, 'move'],
  ['the same move', opera, 5, 5, null],
] as const)('%s', (_, moves, from, to, sound) => expect(soundFor(moves, from, to)).toBe(sound));
test('castling with check is a check', () =>
  expect(soundFor([{ ...special[14], san: 'O-O+' }], 0, 1)).toBe('check'));

test.each([['a plain move', special[0], 'move'], ['checkmate', opera[32], 'checkmate']] as const)(
  'soundOf: %s', (_, move, sound) => expect(soundOf(move)).toBe(sound));

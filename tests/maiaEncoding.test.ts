import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { Chess } from 'chess.js';
import { parseGame } from '../src/core/pgn';
import { MAIA_MOVES, encodeBoard, moveIndex } from '../src/maia/encoding';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
const channelAt = (t: Float32Array, sq: number) => [...t.slice(sq * 12, sq * 12 + 12)].indexOf(1);
const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');

test('white to move', () => {
  const t = encodeBoard(START);
  expect([channelAt(t, 0), channelAt(t, 4), channelAt(t, 60), channelAt(t, 28)]).toEqual([3, 5, 11, -1]);
  expect(t.reduce((a, b) => a + b)).toBe(32);
});

test('black to move is mirrored and the sides swap', () => {
  const t = encodeBoard(AFTER_E4);
  expect(channelAt(t, 4)).toBe(5);
  expect(channelAt(t, 36)).toBe(6);
  expect(channelAt(t, 60)).toBe(11);
});

test.each([
  ['e2e4', 'w', 796], ['e7e5', 'b', 796], ['e1g1', 'w', 262], ['e8g8', 'b', 262],
  ['c7b8q', 'w', 4164], ['c7b8n', 'w', 4167], ['a2a1r', 'b', 4097],
] as const)('%s for %s is %i', (uci, turn, index) => expect(moveIndex(uci, turn)).toBe(index));

test.each(['opera.pgn', 'special-moves.pgn'])(
  'legal moves of every position in %s map to different indexes below 4352',
  name => {
    for (const m of parseGame(fixture(name)).moves) {
      const chess = new Chess(m.fenBefore);
      const turn = chess.turn();
      const indexes = chess.moves({ verbose: true }).map(v => moveIndex(v.from + v.to + (v.promotion ?? ''), turn));
      expect(new Set(indexes).size).toBe(indexes.length);
      for (const i of indexes) {
        expect(i).toBeGreaterThanOrEqual(0);
        expect(i).toBeLessThan(MAIA_MOVES);
      }
    }
  },
);

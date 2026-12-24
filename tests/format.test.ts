import { expect, test } from 'vitest';
import type { Label, ReviewedMove } from '../src/core/types';
import { betterMove, evalText, evalWords, stickerAt } from '../src/ui/review/format';
import { pieceCss } from '../src/ui/review/pieces';

test.each([
  [{ type: 'cp', value: 130 }, '*', '+1.3'], [{ type: 'cp', value: -40 }, '*', '−0.4'], [{ type: 'cp', value: 0 }, '*', '+0.0'],
  [{ type: 'mate', value: 3 }, '*', '+M3'], [{ type: 'mate', value: -1 }, '*', '−M1'],
  [null, '0-1', '0–1'], [null, '1/2-1/2', '½–½'],
] as const)('evalText(%j, %s) is %s', (s, r, t) => expect(evalText(s, r)).toBe(t));
test.each([
  [{ type: 'cp', value: 20 }, 'w', 'About even'], [{ type: 'cp', value: -100 }, 'w', 'Black is better'],
  [{ type: 'cp', value: 300 }, 'w', "You're winning"], [{ type: 'mate', value: -1 }, null, 'Black mates next move'],
  [{ type: 'mate', value: 3 }, 'w', 'You mate in 3'], [null, null, 'Black won'],
] as const)('evalWords(%j, %s) is %s', (s, you, w) => expect(evalWords(s, '0-1', you)).toBe(w));
test('sticker on h8, white at the bottom', () => expect(stickerAt('h8', 'white')).toEqual({ left: '100%', top: '0%' }));
test('sticker on a1, board flipped', () => expect(stickerAt('a1', 'black')).toEqual({ left: '100%', top: '0%' }));
test('sticker on e4, white at the bottom', () => expect(stickerAt('e4', 'white')).toEqual({ left: '62.5%', top: '50%' }));

const played = (label: Label, uci: string, best: string): ReviewedMove => ({
  ply: 7, color: 'w', san: 'Nxe5', uci, fenBefore: '', fenAfter: '', captured: true, label, loss: 0, before: 0.5, after: 0.5,
  bestSan: 'Nxd4', evalAfter: null, lineAfter: [], bestLine: [best, 'e5d4'],
});
test.each(['Good', 'Miss', 'Inaccuracy', 'Mistake', 'Blunder'] as const)('betterMove after a %s is the best move', label =>
  expect(betterMove(played(label, 'f3e5', 'f3d4'))).toBe('f3d4'));
test.each(['Book', 'Best', 'Excellent', 'Great', 'Brilliant'] as const)('betterMove after a %s move is null', label =>
  expect(betterMove(played(label, 'f3e5', 'f3d4'))).toBeNull());
test('betterMove is null when the best move was played', () => expect(betterMove(played('Good', 'f3d4', 'f3d4'))).toBeNull());
test('betterMove is null at the start position', () => expect(betterMove(undefined)).toBeNull());

test('pieceCss has 12 pieces', () => expect(pieceCss().match(/background-image/g)).toHaveLength(12));

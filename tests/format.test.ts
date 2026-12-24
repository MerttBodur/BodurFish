import { expect, test } from 'vitest';
import { evalText, evalWords, stickerAt } from '../src/ui/review/format';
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
test('pieceCss has 12 pieces', () => expect(pieceCss().match(/background-image/g)).toHaveLength(12));

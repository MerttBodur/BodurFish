import { expect, test } from 'vitest';
import { labelMove, type MoveFacts } from '../src/core/labels';

const facts = (o: Partial<MoveFacts>): MoveFacts => ({
  isBook: false, offersPiece: false, isTricky: false, isRecapture: false,
  before: 0.6, after: 0.6, loss: 0, second: 0.58, opponentLoss: 0, beforeOpponentMove: 0.6, ...o,
});

test.each([[0, 'Best'], [0.0001, 'Excellent'], [0.02, 'Excellent'], [0.0201, 'Good'], [0.05, 'Good'], [0.0501, 'Inaccuracy'],
  [0.1, 'Inaccuracy'], [0.1001, 'Mistake'], [0.2, 'Mistake'], [0.2001, 'Blunder']])(
  'loss %d is %s', (loss, label) => expect(labelMove(facts({ loss, after: 0.6 - loss }))).toBe(label));
test.each([
  ['Book', { isBook: true, loss: 0.09 }],
  ['Mistake', { isBook: true, loss: 0.12 }],                                     // a bad line in the list is still bad
  ['Brilliant', { offersPiece: true }],
  ['Best', { offersPiece: true, before: 0.45, after: 0.45, second: 0.44 }],      // still worse afterwards
  ['Best', { offersPiece: true, before: 0.99, after: 0.99, second: 0.96 }],      // already winning anyway
  ['Great', { second: 0.5 }],                                                    // only good move
  ['Best', { second: 0.5, isRecapture: true }],
  ['Best', { second: null }],                                                    // forced move
  ['Great', { before: 0.75, after: 0.75, second: 0.69, opponentLoss: 0.25, beforeOpponentMove: 0.5 }], // turns the game
  ['Miss', { before: 0.8, after: 0.6, loss: 0.2, opponentLoss: 0.3 }],
  ['Blunder', { before: 0.8, after: 0.3, loss: 0.5, opponentLoss: 0.3 }],        // worse than missing a chance
  ['Tricky', { isTricky: true, loss: 0.03, after: 0.57 }],
  ['Tricky', { isTricky: true, loss: 0.1, after: 0.5 }],
  ['Tricky', { isTricky: true, before: 0.45, after: 0.4, loss: 0.05 }],
  ['Good', { isTricky: true, before: 0.42, after: 0.39, loss: 0.03 }],           // lost after the best reply: a hung piece
  ['Inaccuracy', { isTricky: true, before: 0.08, after: 0, loss: 0.08 }],        // allows mate
  ['Excellent', { isTricky: true, loss: 0.02, after: 0.58 }],
  ['Mistake', { isTricky: true, loss: 0.11, after: 0.49 }],
  ['Good', { isTricky: true, isRecapture: true, loss: 0.03, after: 0.57 }],      // a simple recapture
  ['Miss', { isTricky: true, before: 0.75, after: 0.67, loss: 0.08, opponentLoss: 0.3 }],
  ['Mistake', { before: 0.8, after: 0.65, loss: 0.15, opponentLoss: 0.05 }],     // opponent made no mistake
] as const)('%s', (label, o) => expect(labelMove(facts(o))).toBe(label));

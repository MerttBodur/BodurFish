import { expect, test } from 'vitest';
import { reasonText } from '../src/core/reasonText';
import type { Reason } from '../src/core/reasons';

const KNIGHT_E5 = { piece: 'knight', square: 'e5' } as const;
const PAWN_E5 = { piece: 'pawn', square: 'e5' } as const;

test.each<[Reason, string]>([
  [{ kind: 'onlyMove' }, 'is the only legal move'],
  [{ kind: 'promotes', piece: 'queen' }, 'promotes to a queen'],
  [{ kind: 'promotes', piece: 'knight' }, 'promotes to a knight'],
  [{ kind: 'recaptures', square: 'd8' }, 'takes back on d8'],
  [{ kind: 'captures', target: PAWN_E5 }, 'takes the pawn on e5'],
  [{ kind: 'stopsMate', san: 'Rd1#' }, 'stops Rd1#'],
  [{ kind: 'threatensMate', san: 'Qxf7#' }, 'threatens Qxf7#'],
  [{ kind: 'escapes', piece: 'knight' }, 'gets the knight out of danger'],
  [{ kind: 'defends', target: PAWN_E5 }, 'defends the pawn on e5'],
  [{ kind: 'protects', target: PAWN_E5 }, 'protects the pawn on e5'],
  [{ kind: 'stalemates' }, 'ends the game in stalemate'],
  [{ kind: 'answersCheck', how: 'king' }, 'gets the king out of check'],
  [{ kind: 'answersCheck', how: 'capture' }, 'stops the check'],
  [{ kind: 'answersCheck', how: 'block' }, 'blocks the check'],
  [{ kind: 'checks' }, 'gives check'],
  [{ kind: 'castles' }, 'castles to get the king out of the center'],
  [{ kind: 'develops', piece: 'knight' }, 'develops a knight'],
  [{ kind: 'center' }, 'puts a pawn in the center'],
  [{ kind: 'offersTrade', piece: 'queen', for: 'queen' }, 'offers a trade of queens'],
  [{ kind: 'offersTrade', piece: 'bishop', for: 'knight' }, 'offers to trade the bishop for a knight'],
  [{ kind: 'openFile', file: 'd', isHalf: false }, 'puts the rook on the open d-file'],
  [{ kind: 'openFile', file: 'd', isHalf: true }, 'puts the rook on the half-open d-file'],
  [{ kind: 'passedPawn', isNew: false }, 'pushes a passed pawn'],
  [{ kind: 'passedPawn', isNew: true }, 'creates a passed pawn'],
  [{ kind: 'activeKing' }, 'brings the king closer to the center'],
  [{ kind: 'prepares', san: 'Bg2' }, 'makes Bg2 possible'],
  [{ kind: 'moreRoom', piece: 'knight' }, 'gives the knight more squares'],
])('%o: %s', (reason, text) => expect(reasonText(reason, 'your')).toBe(text));

test.each(['your', "Black's"])('the other side is named: %s', (others) => {
  const say = (reason: Reason) => reasonText(reason, others);
  expect(say({ kind: 'forks', targets: ['king', 'queen'] })).toBe(`forks ${others} king and queen`);
  expect(say({ kind: 'pins', target: { piece: 'knight', square: 'f3' }, to: 'queen' })).toBe(`pins ${others} knight on f3 to the queen`);
  expect(say({ kind: 'attacks', targets: [KNIGHT_E5] })).toBe(`attacks ${others} knight on e5`);
  expect(say({ kind: 'attacks', targets: [KNIGHT_E5, { piece: 'pawn', square: 'g2' }] }))
    .toBe(`attacks ${others} knight on e5 and pawn on g2`);
  expect(say({ kind: 'opensAttack', target: KNIGHT_E5 })).toBe(`opens an attack on ${others} knight on e5`);
  expect(say({ kind: 'keepsOut', piece: 'bishop', square: 'g4' })).toBe(`keeps ${others} bishop off g4`);
});

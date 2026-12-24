// How often each type of move was played, for the summary in the coach card.
import type { Badge } from './badges';
import type { Color, Label, ReviewedMove } from './types';

/** Best first, as Chess.com lists them. */
export const LABEL_ORDER: readonly Label[] = [
  'Brilliant', 'Great', 'Tricky', 'Book', 'Best', 'Excellent', 'Good', 'Inaccuracy', 'Mistake', 'Miss', 'Blunder',
];

export function countLabel(moves: readonly ReviewedMove[], label: Label): Record<Color, number> {
  const count = (color: Color) => moves.filter(m => m.label === label && m.color === color).length;
  return { w: count('w'), b: count('b') };
}

/** The badges of one kind: all chances, and those the player found. */
export function countBadge(badges: readonly (Badge | null)[], kind: Badge['kind']): { found: number; total: number } {
  const all = badges.filter(b => b?.kind === kind);
  return { found: all.filter(b => b?.found).length, total: all.length };
}

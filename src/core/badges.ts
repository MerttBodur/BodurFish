import { ratingValue } from './moveRating';
import type { Color, ParsedGame, ReviewedMove, TurnRating } from './types';

export interface Badge { kind: 'Heroic' | 'Growth'; found: boolean }

export const GROWTH_GAP = 100;
export const MIN_MISS_COST = 0.05;
export const GROWTH_MAX_PLAYER = 2500;

/** The caller passes only the player's own moves. */
export function badgeFor(move: ReviewedMove, turn: TurnRating, playerRating: number | null): Badge | null {
  if (move.label === 'Book' || turn.missCost < MIN_MISS_COST) return null;
  // Older saved ratings can say the engine's best move was missed; they were counted without it.
  if (!turn.found && move.uci === move.bestLine[0]) return null;
  if (turn.heroic) return { kind: 'Heroic', found: turn.found };
  const isGrowth = playerRating !== null && playerRating <= GROWTH_MAX_PLAYER
    && ratingValue(turn.rating) >= playerRating + GROWTH_GAP;
  return isGrowth ? { kind: 'Growth', found: turn.found } : null;
}

export function badgeText(b: Badge): string {
  return b.found ? b.kind : `${b.kind} chance`;
}

/** Which side the player was, from names they saved; null when neither or both match. */
export function guessSide(game: ParsedGame, names: readonly string[]): Color | null {
  const norm = (s: string) => s.trim().toLowerCase();
  const wanted = new Set(names.map(norm));
  const isWhite = wanted.has(norm(game.white));
  const isBlack = wanted.has(norm(game.black));
  if (isWhite === isBlack) return null;
  return isWhite ? 'w' : 'b';
}

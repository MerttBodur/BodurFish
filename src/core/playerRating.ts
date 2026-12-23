import { isValidRating, toLichessBlitz } from './ratingScale';
import type { Color, ParsedGame } from './types';

/** The player's rating on the Lichess scale: from the game file when its site is known, else the saved one. */
export function playerRating(game: ParsedGame, you: Color | null, saved: number | null): number | null {
  const elo = you === 'w' ? game.whiteElo : you === 'b' ? game.blackElo : undefined;
  if (elo !== undefined && game.site) {
    const onLichess = /lichess\.org/i.test(game.site)
      ? elo
      : /chess\.com/i.test(game.site) ? toLichessBlitz('chesscom', elo) : null;
    if (onLichess !== null && isValidRating(onLichess)) return onLichess;
  }
  return saved;
}

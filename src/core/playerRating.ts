import { gameType, siteOf } from './gameTypes';
import { isValidRating, scaleOf, toLichessBlitz } from './ratingScale';
import type { Color, ParsedGame } from './types';

/** The player's rating on the Lichess scale, from the game's file; null when it has none or its site is unknown. */
export function playerRating(game: ParsedGame, you: Color | null): number | null {
  const elo = you === 'w' ? game.whiteElo : you === 'b' ? game.blackElo : undefined;
  const site = siteOf(game.site);
  // The conversion keeps its result in range, so a Lichess rating is checked before it.
  if (elo === undefined || !site || (site === 'lichess' && !isValidRating(elo))) return null;
  return toLichessBlitz(scaleOf(site, gameType(site, game.timeControl)), elo);
}

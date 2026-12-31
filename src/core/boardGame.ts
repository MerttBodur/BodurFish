// Between a game and the lines on the analysis board: a loaded game becomes a line, and a line a game to review.
import { resultAt } from './lineReview';
import { pathTo, stepFrom, type Lines, type Place } from './lines';
import { gameId } from './pgn';
import type { GameReview, ParsedGame } from './types';

/** The moves of a loaded game as the first line of an analysis. */
export const linesOf = (game: ParsedGame): Lines =>
  game.moves.map((move, i) => ({ id: i + 1, from: 0, parent: i === 0 ? null : i, move }));

/**
 * The line of an analysis through `place`, to its end, as a game; null when there are no moves. It is the loaded game
 * itself while it has just its moves. With other moves it is not the game those players had, so it gets no names.
 */
export function gameOnBoard({ game, loaded }: GameReview, lines: Lines, place: Place): ParsedGame | null {
  const { line } = stepFrom(game, lines, place, 'last');
  if (line === null) return null;
  const moves = pathTo(lines, line).map(l => l.move);
  if (loaded?.moves.length === moves.length && loaded.moves.every((m, i) => m.uci === moves[i].uci)) return loaded;
  const [white, black, date] = ['White', 'Black', ''];
  return { id: gameId(white, black, date, moves), white, black, date, result: resultAt(moves[moves.length - 1].fenAfter), moves };
}

// Between a game and the lines on the analysis board: a loaded game becomes a line, and a line a game to review.
import { createAnalysis } from './analysis';
import { resultAt } from './lineReview';
import { pathTo, stepFrom, type Lines, type Place } from './lines';
import { gameId } from './pgn';
import type { GameReview, ParsedGame } from './types';

/** What stands on the analysis board: enough to leave it and come back. */
export interface Board { readonly review: GameReview; readonly lines: Lines; readonly place: Place }

/** The moves of a loaded game as the first line of an analysis. */
export const linesOf = (game: ParsedGame): Lines =>
  game.moves.map((move, i) => ({ id: i + 1, from: 0, parent: i === 0 ? null : i, move }));

/** The board on its first position, with the moves of `loaded` when it is opened with a game. */
export const openBoard = (startFen: string, loaded?: ParsedGame): Board =>
  ({ review: createAnalysis(startFen, loaded), lines: loaded ? linesOf(loaded) : [], place: { ply: 0, line: null } });

/**
 * The line of an analysis through `place`, to its end, as a game; null when there are no moves. It is the loaded game
 * itself while it has just its moves. With other moves it is not the game those players had, so it gets no names.
 */
export function gameOnBoard({ review: { game, loaded }, lines, place }: Board): ParsedGame | null {
  const { line } = stepFrom(game, lines, place, 'last');
  if (line === null) return null;
  const moves = pathTo(lines, line).map(l => l.move);
  if (loaded?.moves.length === moves.length && loaded.moves.every((m, i) => m.uci === moves[i].uci)) return loaded;
  const [white, black, date] = ['White', 'Black', ''];
  return { id: gameId(white, black, date, moves), white, black, date, result: resultAt(moves[moves.length - 1].fenAfter), moves };
}

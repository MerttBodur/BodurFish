// The player's own lines, judged and explained by the same rules as the game they branch off.
import { Chess } from 'chess.js';
import { isAnalysis } from './analysis';
import { legalMoves, pathTo, startFenOf, type LineMove, type Lines, type Place } from './lines';
import { isBookPosition, nameGame } from './openings';
import { finishedScore, judgeMove, type Scored } from './review';
import type { GameReview, ReviewedMove } from './types';

/** By line move id. */
export type Judged = ReadonlyMap<number, ReviewedMove>;
/** By FEN. */
export type Positions = ReadonlyMap<string, Scored>;

/** 1-0, 0-1, 1/2-1/2, or * while the game goes on. */
export function resultAt(fen: string): string {
  if (legalMoves(fen).size > 0) return '*';
  const chess = new Chess(fen);
  if (!chess.isCheckmate()) return '1/2-1/2';
  return chess.turn() === 'w' ? '0-1' : '1-0';
}

/** Finished positions need no engine. */
export function scoredAt(fen: string, positions: Positions): Scored | null {
  return finishedScore(fen) ?? positions.get(fen) ?? null;
}

/**
 * The positions still to be scored: those of the line on the board first, from the one shown back to
 * where the line starts, then those of the other line moves. An analysis also needs the one it starts on. The moves
 * of a loaded game wait until the board shows them: the whole game is for its review.
 */
export function neededFens(review: GameReview, lines: Lines, place: Place, positions: Positions): string[] {
  const shown = place.line === null ? [] : pathTo(lines, place.line).reverse();
  const start = isAnalysis(review) ? [startFenOf(review.game)] : [];
  const loaded = new Set(review.loaded?.moves.map((m) => m.fenAfter));
  const others = lines.filter(({ move }) => !loaded.has(move.fenAfter));
  const fens = [
    ...shown.flatMap(({ move }) => [move.fenAfter, move.fenBefore]),
    ...start,
    ...others.flatMap(({ move }) => [move.fenBefore, move.fenAfter]),
  ];
  return [...new Set(fens)].filter((fen) => !scoredAt(fen, positions));
}

// The book is left for good: every position from the start of the game has to be in it.
const isInBook = (review: GameReview, path: readonly LineMove[]) =>
  [...review.moves.slice(0, path[0].from), ...path.map((l) => l.move)].every((m) => isBookPosition(m.fenAfter));

/** Null while the move before it or a position around it is not known. */
function judgeLineMove(review: GameReview, lines: Lines, line: LineMove, positions: Positions,
  judged: Judged): ReviewedMove | null {
  const prev = line.parent === null ? review.moves[line.from - 1] : judged.get(line.parent);
  if (line.parent !== null && !prev) return null;
  const before = scoredAt(line.move.fenBefore, positions);
  const after = scoredAt(line.move.fenAfter, positions);
  if (!before || !after) return null;
  return judgeMove(line.move, prev, before, after, isInBook(review, pathTo(lines, line.id)));
}

/** `judged` with every line move that can be judged now; `judged` itself when there is none. */
export function judgeLines(review: GameReview, lines: Lines, positions: Positions, judged: Judged): Judged {
  const next = new Map(judged);
  // A move is listed after its parent, so one pass goes as far down a line as the positions allow.
  for (const line of lines) {
    if (next.has(line.id)) continue;
    const move = judgeLineMove(review, lines, line, positions, next);
    if (move) next.set(line.id, move);
  }
  return next.size === judged.size ? judged : next;
}

/**
 * The review of the game up to the line and then of the line up to `id`, for explaining and coaching it;
 * null while a move on the way is not judged. Accuracy and ratings belong to the game, so it has none.
 */
export function lineReview(review: GameReview, lines: Lines, judged: Judged, id: number): GameReview | null {
  const path = pathTo(lines, id);
  const own = path.flatMap((l) => judged.get(l.id) ?? []);
  if (own.length < path.length) return null;
  const { from } = path[0];
  const moves = [...review.moves.slice(0, from), ...own];
  const gameId = `${review.game.id}|line ${from}: ${path.map((l) => l.move.uci).join(' ')}`;
  const result = resultAt(own[own.length - 1].fenAfter);
  const { engineId, createdAt, version, startEval } = review;
  return {
    game: { ...review.game, id: gameId, result, moves: [...review.game.moves.slice(0, from), ...path.map((l) => l.move)] },
    opening: nameGame(moves.map((m) => m.fenAfter)),
    moves,
    accuracy: { w: null, b: null },
    engineId, createdAt, version, startEval,
  };
}

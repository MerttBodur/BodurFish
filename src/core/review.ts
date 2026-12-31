import { Chess } from 'chess.js';
import { ENGINE_ID } from '../engine/engineClient';
import { canBeTricky, labelMove, ONLY_MOVE_GAP } from './labels';
import { isBookPosition, nameGame, positionKey } from './openings';
import { offersPiece } from './sacrifice';
import { expectedPoints, gameAccuracy, moveLoss, round4 } from './score';
import { setsProblem } from './tricky';
import type {
  EngineLine, EvalCache, GameReview, ParsedGame, ParsedMove, PositionEval, ReviewedMove, Score,
} from './types';

export interface Evaluator {
  evaluate(fen: string, signal?: AbortSignal, searchMoves?: readonly string[],
    onProgress?: (ev: PositionEval) => void): Promise<PositionEval>;
}

// Near the 50-move limit, the half-move clock changes the result, so it becomes part of the key.
const cacheKey = (fen: string, searchMoves?: readonly string[]) =>
  ENGINE_ID + '|' + (Number(fen.split(' ')[4]) >= 60 ? fen : positionKey(fen))
  + (searchMoves ? '|' + [...searchMoves].sort().join(' ') : '');

export async function evaluateCached(fen: string, deps: { engine: Evaluator; cache: EvalCache }, signal: AbortSignal,
  searchMoves?: readonly string[], onProgress?: (ev: PositionEval) => void): Promise<PositionEval> {
  const key = cacheKey(fen, searchMoves);
  let ev = await deps.cache.get(key).catch(() => undefined);
  if (!ev) {
    ev = await deps.engine.evaluate(fen, signal, searchMoves, onProgress);
    await deps.cache.put(key, ev).catch(() => {});
  }
  return ev;
}

export const REVIEW_VERSION = 3;
export const isCurrentReview = (r: GameReview): boolean => r.version === REVIEW_VERSION;

// Expected points for the side to move, the engine's lines (none when the game is over),
// and the best line's score from White's view (null when the game is over).
export interface Scored { points: number; lines: EngineLine[]; whiteScore: Score | null }

const toWhiteView = (score: Score, fen: string): Score =>
  fen.split(' ')[1] === 'b' ? { type: score.type, value: -score.value } : score;

export const scoreFrom = (fen: string, ev: PositionEval): Scored =>
  ({ points: expectedPoints(ev.lines[0].score), lines: ev.lines, whiteScore: toWhiteView(ev.lines[0].score, fen) });

/** The score of a position with no legal move, which needs no engine; null while there is a move. */
export function finishedScore(fen: string): Scored | null {
  const c = new Chess(fen);
  return c.moves().length > 0 ? null : { points: c.inCheck() ? 0 : 0.5, lines: [], whiteScore: null };
}

async function scorePosition(fen: string, deps: { engine: Evaluator; cache: EvalCache }, signal: AbortSignal): Promise<Scored> {
  return finishedScore(fen) ?? scoreFrom(fen, await evaluateCached(fen, deps, signal));
}

const engineData = (lines: EngineLine[], next: Scored) =>
  ({ evalAfter: next.whiteScore, lineAfter: next.lines[0]?.pv ?? [], bestLine: lines[0].pv });

// The side to move has one move that is clearly better than the rest.
const hasOnlyMove = ({ points, lines }: Scored): boolean =>
  lines.length > 1 && round4(points - expectedPoints(lines[1].score)) >= ONLY_MOVE_GAP;

/**
 * The review of one move, of the game or of a line beside it. `before` and `after` score the positions
 * around it, `prev` is the reviewed move before it, and `inBook` says the game has not left the book yet.
 */
export function judgeMove(move: ParsedMove, prev: ReviewedMove | undefined, before: Scored, after: Scored,
  inBook: boolean): ReviewedMove {
  const { points, lines } = before;
  const afterPoints = 1 - after.points;
  const loss = moveLoss(points, afterPoints, move.uci === lines[0].move);
  const label = labelMove({
    isBook: inBook,
    offersPiece: offersPiece(move.fenBefore, move.uci),
    isTricky: canBeTricky({ loss, after: afterPoints }) && hasOnlyMove(after)
      && setsProblem(move.fenBefore, move.uci) && !setsProblem(move.fenBefore, lines[0].move),
    isRecapture: !!prev?.captured && move.captured && prev.uci.slice(2, 4) === move.uci.slice(2, 4),
    before: points, after: afterPoints, loss,
    second: lines[1] ? expectedPoints(lines[1].score) : null,
    opponentLoss: prev?.loss ?? 0,
    beforeOpponentMove: prev ? 1 - prev.before : 0.5,
  });
  const best = lines[0].move;
  const bestSan = new Chess(move.fenBefore).move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] }).san;
  return { ...move, label, loss, before: points, after: afterPoints, bestSan, ...engineData(lines, after) };
}

export async function reviewGame(game: ParsedGame, deps: { engine: Evaluator; cache: EvalCache },
  onProgress: (done: number, total: number) => void, signal: AbortSignal): Promise<GameReview> {
  const fens = [game.moves[0].fenBefore, ...game.moves.map(m => m.fenAfter)];
  const positions: Scored[] = [];
  onProgress(0, fens.length);
  for (const fen of fens) {
    signal.throwIfAborted();
    positions.push(await scorePosition(fen, deps, signal));
    signal.throwIfAborted();
    onProgress(positions.length, fens.length);
  }

  let inBook = true;
  const moves: ReviewedMove[] = [];
  game.moves.forEach((move, i) => {
    inBook &&= isBookPosition(move.fenAfter);
    moves.push(judgeMove(move, moves[i - 1], positions[i], positions[i + 1], inBook));
  });

  const whitePoints = positions.map((p, i) => (fens[i].split(' ')[1] === 'w' ? p.points : 1 - p.points));
  return {
    game,
    opening: nameGame(game.moves.map(m => m.fenAfter)),
    moves,
    accuracy: gameAccuracy(whitePoints, moves.map(m => m.loss), game.moves[0].color),
    engineId: ENGINE_ID,
    createdAt: Date.now(),
    version: REVIEW_VERSION,
    startEval: positions[0].whiteScore ?? undefined,
  };
}

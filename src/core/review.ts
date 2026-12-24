import { Chess } from 'chess.js';
import { ENGINE_ID } from '../engine/engineClient';
import { canBeTricky, labelMove, ONLY_MOVE_GAP } from './labels';
import { isBookPosition, nameGame, positionKey } from './openings';
import { offersPiece } from './sacrifice';
import { expectedPoints, gameAccuracy, moveLoss, round4 } from './score';
import { setsProblem } from './tricky';
import type { EngineLine, EvalCache, GameReview, ParsedGame, PositionEval, ReviewedMove, Score } from './types';

export interface Evaluator { evaluate(fen: string, signal?: AbortSignal, searchMoves?: readonly string[]): Promise<PositionEval> }

// Near the 50-move limit, the half-move clock changes the result, so it becomes part of the key.
const cacheKey = (fen: string, searchMoves?: readonly string[]) =>
  ENGINE_ID + '|' + (Number(fen.split(' ')[4]) >= 60 ? fen : positionKey(fen))
  + (searchMoves ? '|' + [...searchMoves].sort().join(' ') : '');

export async function evaluateCached(fen: string, deps: { engine: Evaluator; cache: EvalCache }, signal: AbortSignal,
  searchMoves?: readonly string[]): Promise<PositionEval> {
  const key = cacheKey(fen, searchMoves);
  let ev = await deps.cache.get(key).catch(() => undefined);
  if (!ev) {
    ev = await deps.engine.evaluate(fen, signal, searchMoves);
    await deps.cache.put(key, ev).catch(() => {});
  }
  return ev;
}

export const REVIEW_VERSION = 3;
export const isCurrentReview = (r: GameReview): boolean => r.version === REVIEW_VERSION;

// Expected points for the side to move, the engine's lines (none when the game is over),
// and the best line's score from White's view (null when the game is over).
interface Scored { points: number; lines: EngineLine[]; whiteScore: Score | null }

const toWhiteView = (score: Score, fen: string): Score =>
  fen.split(' ')[1] === 'b' ? { type: score.type, value: -score.value } : score;

async function scorePosition(fen: string, deps: { engine: Evaluator; cache: EvalCache }, signal: AbortSignal): Promise<Scored> {
  const c = new Chess(fen);
  if (c.moves().length === 0) return { points: c.inCheck() ? 0 : 0.5, lines: [], whiteScore: null };
  const ev = await evaluateCached(fen, deps, signal);
  return { points: expectedPoints(ev.lines[0].score), lines: ev.lines, whiteScore: toWhiteView(ev.lines[0].score, fen) };
}

const engineData = (lines: EngineLine[], next: Scored) =>
  ({ evalAfter: next.whiteScore, lineAfter: next.lines[0]?.pv ?? [], bestLine: lines[0].pv });

// The side to move has one move that is clearly better than the rest.
const hasOnlyMove = ({ points, lines }: Scored): boolean =>
  lines.length > 1 && round4(points - expectedPoints(lines[1].score)) >= ONLY_MOVE_GAP;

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
    const { points: before, lines } = positions[i];
    const after = 1 - positions[i + 1].points;
    const loss = moveLoss(before, after, move.uci === lines[0].move);
    const prev = game.moves[i - 1];
    inBook &&= isBookPosition(move.fenAfter);
    const label = labelMove({
      isBook: inBook,
      offersPiece: offersPiece(move.fenBefore, move.uci),
      isTricky: canBeTricky({ loss, after }) && hasOnlyMove(positions[i + 1])
        && setsProblem(move.fenBefore, move.uci) && !setsProblem(move.fenBefore, lines[0].move),
      isRecapture: !!prev?.captured && move.captured && prev.uci.slice(2, 4) === move.uci.slice(2, 4),
      before, after, loss,
      second: lines[1] ? expectedPoints(lines[1].score) : null,
      opponentLoss: i > 0 ? moves[i - 1].loss : 0,
      beforeOpponentMove: i > 0 ? 1 - positions[i - 1].points : 0.5,
    });
    const best = lines[0].move;
    const bestSan = new Chess(move.fenBefore).move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] }).san;
    moves.push({ ...move, label, loss, before, after, bestSan, ...engineData(lines, positions[i + 1]) });
  });

  const whitePoints = positions.map((p, i) => (i % 2 === 0 ? p.points : 1 - p.points));
  return {
    game,
    opening: nameGame(game.moves.map(m => m.fenAfter)),
    moves,
    accuracy: gameAccuracy(whitePoints, moves.map(m => m.loss)),
    engineId: ENGINE_ID,
    createdAt: Date.now(),
    version: REVIEW_VERSION,
    startEval: positions[0].whiteScore ?? undefined,
  };
}

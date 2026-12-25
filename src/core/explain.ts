// What is worth saying about each move: what it does, what is wrong with it, and what the better move does.
import type { Square } from 'chess.js';
import { playAll, uciToSan } from './board';
import { BAD_LABELS, factAt, type Fact } from './facts';
import { WEAK_REASONS, moveReasons, type MoveContext, type Reason } from './reasons';
import type { GameReview, ParsedMove, ReviewedMove } from './types';

const MAX_BETTER = 2;
/** What the opponent's reply can do that is a reason not to allow it. */
const PROBLEMS: ReadonlySet<Reason['kind']> = new Set<Reason['kind']>(['threatensMate', 'pins', 'attacks', 'opensAttack']);

export interface Explanation {
  fact: Fact | null;
  /** What the move does; at most 1 on a bad label. */
  reasons: Reason[];
  /** What the opponent's best reply does; only for bad labels without a fact. */
  allows: { reply: string; reason: Reason } | null;
  /** What the best move would have done and this one does not; only for bad labels, at most 2. */
  better: Reason[];
}

const captureSquare = (move: ParsedMove | undefined): Square | null =>
  (move?.captured ? (move.uci.slice(2, 4) as Square) : null);

/** The best reply's threat, unless the best move allows the same one. */
function allowedBy(move: ReviewedMove, visited: MoveContext['visited']): Explanation['allows'] {
  const [uci, ...lineAfter] = move.lineAfter;
  const reply = uci ? uciToSan(move.fenAfter, uci) : null;
  if (!uci || !reply || reply.includes('x')) return null;
  const context: MoveContext = { ply: move.ply + 1, recaptureOn: captureSquare(move), visited, lineAfter };
  const afterBest = playAll(move.fenBefore, move.bestLine.slice(0, 1));
  const anyway = afterBest ? moveReasons(afterBest.fen, uci, context) : [];
  const reason = moveReasons(move.fenAfter, uci, context)
    .find((found) => PROBLEMS.has(found.kind) && !anyway.some((other) => isSame(found, other)));
  return reason ? { reply, reason } : null;
}

/** Defending a piece and protecting it in another way look after the same piece. */
const essence = (reason: Reason) => JSON.stringify(reason.kind === 'protects' ? { ...reason, kind: 'defends' } : reason);
const isSame = (a: Reason, b: Reason) => essence(a) === essence(b);

function whyBetter(move: ReviewedMove, context: MoveContext, played: readonly Reason[]): Reason[] {
  const [best, ...lineAfter] = move.bestLine;
  if (!best) return [];
  return moveReasons(move.fenBefore, best, { ...context, lineAfter })
    .filter((reason) => !played.some((done) => isSame(reason, done)))
    .slice(0, MAX_BETTER);
}

/** What a bad move does that is still worth saying: nothing thin, and no care for a piece that is lost anyway. */
function niceSide(move: ReviewedMove, reasons: readonly Reason[]): Reason[] {
  const lost = playAll(move.fenAfter, move.lineAfter)?.captured.filter(({ color }) => color === move.color) ?? [];
  const holds = (reason: Reason) => (reason.kind !== 'defends' && reason.kind !== 'protects') ||
    !lost.some(({ square }) => square === reason.target.square);
  // Moving a piece out of danger is no nice side when the move fails: often that piece is what fails.
  return reasons.filter((reason) => !WEAK_REASONS.has(reason.kind) && reason.kind !== 'escapes' && holds(reason)).slice(0, 1);
}

/** What to say about `move`, played after `prev`; `visited` are the squares that earlier moves went to. */
export function explainMove(move: ReviewedMove, prev: ParsedMove | undefined, visited: MoveContext['visited'], fact: Fact | null): Explanation {
  const context: MoveContext = { ply: move.ply, recaptureOn: captureSquare(prev), visited, lineAfter: move.lineAfter };
  const reasons = moveReasons(move.fenBefore, move.uci, context);
  if (!BAD_LABELS.has(move.label)) return { fact, reasons, allows: null, better: [] };
  // The sentences of these facts name the best move and what it does.
  const isBestNamed = fact?.kind === 'mateMissed' || fact?.kind === 'materialMissed';
  return {
    fact,
    reasons: niceSide(move, reasons),
    allows: fact ? null : allowedBy(move, visited),
    better: isBestNamed ? [] : whyBetter(move, context, reasons),
  };
}

/** What to say about one move of the review. It depends on neither the player's side nor the ratings. */
export function explainAt(review: GameReview, index: number): Explanation {
  const { moves } = review;
  const visited = new Set(moves.slice(0, index).map(({ uci }) => uci.slice(2, 4) as Square));
  return explainMove(moves[index], moves[index - 1], visited, factAt(review, index));
}

/** What to say about each move of the review. */
export function explainGame(review: GameReview): Explanation[] {
  return review.moves.map((_, i) => explainAt(review, i));
}

// What is worth saying about each move: what it does, what is wrong with it, and what the better move does.
import type { Square } from 'chess.js';
import { uciToSan } from './board';
import { BAD_LABELS, gameFacts, type Fact } from './facts';
import { WEAK_REASONS, moveReasons, type Reason } from './reasons';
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

function allowedBy(move: ReviewedMove): Explanation['allows'] {
  const [uci, ...lineAfter] = move.lineAfter;
  const reply = uci ? uciToSan(move.fenAfter, uci) : null;
  if (!uci || !reply || reply.includes('x')) return null;
  const reasons = moveReasons(move.fenAfter, uci, { ply: move.ply + 1, recaptureOn: captureSquare(move), lineAfter });
  const reason = reasons.find(({ kind }) => PROBLEMS.has(kind));
  return reason ? { reply, reason } : null;
}

const isSame = (a: Reason, b: Reason) => JSON.stringify(a) === JSON.stringify(b);

function whyBetter(move: ReviewedMove, recaptureOn: Square | null, played: readonly Reason[]): Reason[] {
  const [best, ...lineAfter] = move.bestLine;
  if (!best) return [];
  return moveReasons(move.fenBefore, best, { ply: move.ply, recaptureOn, lineAfter })
    .filter((reason) => !played.some((done) => isSame(reason, done)))
    .slice(0, MAX_BETTER);
}

function explainMove(move: ReviewedMove, prev: ParsedMove | undefined, fact: Fact | null): Explanation {
  const recaptureOn = captureSquare(prev);
  const reasons = moveReasons(move.fenBefore, move.uci, { ply: move.ply, recaptureOn, lineAfter: move.lineAfter });
  if (!BAD_LABELS.has(move.label)) return { fact, reasons, allows: null, better: [] };
  // The sentences of these facts name the best move and what it does.
  const isBestNamed = fact?.kind === 'mateMissed' || fact?.kind === 'materialMissed';
  return {
    fact,
    // Moving a piece out of danger is no nice side when the move fails: often that piece is what fails.
    reasons: reasons.filter(({ kind }) => !WEAK_REASONS.has(kind) && kind !== 'escapes').slice(0, 1),
    allows: fact ? null : allowedBy(move),
    better: isBestNamed ? [] : whyBetter(move, recaptureOn, reasons),
  };
}

/** What to say about each move of the review. It depends on neither the player's side nor the ratings. */
export function explainGame(review: GameReview): Explanation[] {
  const facts = gameFacts(review);
  return review.moves.map((move, i) => explainMove(move, review.moves[i - 1], facts[i]));
}

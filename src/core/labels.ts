import type { Label } from './types';
import { round4 } from './score';

/** By how much one move must beat the next best to be the only good one. */
export const ONLY_MOVE_GAP = 0.10;

export interface MoveFacts {
  isBook: boolean; offersPiece: boolean; isRecapture: boolean;
  isTricky: boolean;            // a problem for the opponent, with one reply clearly better than the rest
  before: number;               // mover's expected points with the best move
  after: number;                // mover's expected points after the played move
  loss: number;
  second: number | null;        // mover's expected points with the engine's second move
  opponentLoss: number;         // loss of the opponent's previous move, 0 on ply 1
  beforeOpponentMove: number;   // mover's expected points before that move, 0.5 on ply 1
}

/** Below this the mover is losing, so what looks like a sacrifice or a threat is just a mistake. */
const STILL_PLAYABLE = 0.40;

/** Tricky moves are otherwise Good moves and Inaccuracies that leave the mover a playable position. */
export const canBeTricky = ({ loss, after }: Pick<MoveFacts, 'loss' | 'after'>): boolean =>
  loss > 0.02 && loss <= 0.10 && after >= STILL_PLAYABLE;

export function labelMove(f: MoveFacts): Label {
  const gap = f.second === null ? null : round4(f.before - f.second);
  if (f.isBook && f.loss <= 0.10) return 'Book';
  if (f.offersPiece && f.loss <= 0.02 && f.after >= 0.5 && (f.second === null || f.second < 0.95)) return 'Brilliant';
  if (f.loss <= 0.02 && !f.isRecapture && gap !== null && (gap >= ONLY_MOVE_GAP ||
    (f.opponentLoss > 0.10 && f.beforeOpponentMove <= 0.5 && f.after >= 0.70 && gap >= 0.05))) return 'Great';
  if (f.opponentLoss > 0.10 && f.before >= 0.70 && f.loss > 0.05 && f.after >= STILL_PLAYABLE && f.after < 0.70) return 'Miss';
  if (f.isTricky && !f.isRecapture && canBeTricky(f)) return 'Tricky';
  if (f.loss === 0) return 'Best';
  if (f.loss <= 0.02) return 'Excellent';
  if (f.loss <= 0.05) return 'Good';
  if (f.loss <= 0.10) return 'Inaccuracy';
  if (f.loss <= 0.20) return 'Mistake';
  return 'Blunder';
}

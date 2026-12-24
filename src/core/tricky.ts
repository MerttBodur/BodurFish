// Whether a move sets the opponent a problem: a sacrifice, a fork or a mate threat.
import { Chess } from 'chess.js';
import { passTurn } from './board';
import { forkBy } from './fork';
import { offersPiece } from './sacrifice';

/** The mover would mate if it were their turn again. Not asked after a check, which must be answered anyway. */
function threatensMate(fenBefore: string, uci: string): boolean {
  const c = new Chess(fenBefore);
  const mover = c.turn();
  c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  return passTurn(c.fen(), mover)?.moves().some((san) => san.endsWith('#')) ?? false;
}

export function setsProblem(fenBefore: string, uci: string): boolean {
  return offersPiece(fenBefore, uci) || forkBy(fenBefore, uci) !== null || threatensMate(fenBefore, uci);
}

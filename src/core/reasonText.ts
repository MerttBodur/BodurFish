// The words for each reason: a phrase that follows "This", "it" or the move itself.
import type { PieceName } from './board';
import type { Reason, Target } from './reasons';

const on = ({ piece, square }: Target) => `${piece} on ${square}`;

const CHECK_ANSWER = {
  king: 'gets the king out of check',
  capture: 'stops the check',
  block: 'blocks the check',
} as const;

function tradeText(piece: PieceName, taker: PieceName): string {
  return piece === taker ? `offers a trade of ${piece}s` : `offers to trade the ${piece} for a ${taker}`;
}

/**
 * `others` is "your", "White's" or "Black's", for the side that did not make the move. `isLine` marks a move
 * beside the game: the real game went on, so nothing there ends it.
 */
export function reasonText(reason: Reason, others: string, isLine = false): string {
  switch (reason.kind) {
    case 'stalemates': return isLine ? 'is stalemate' : 'ends the game in stalemate';
    case 'onlyMove': return 'is the only legal move';
    case 'promotes': return `promotes to a ${reason.piece}`;
    case 'forks': return `forks ${others} ${reason.targets.join(' and ')}`;
    case 'recaptures': return `takes back on ${reason.square}`;
    case 'captures': return `takes the ${on(reason.target)}`;
    case 'stopsMate': return `stops ${reason.san}`;
    case 'threatensMate': return `threatens ${reason.san}`;
    case 'pins': return `pins ${others} ${on(reason.target)} to the ${reason.to}`;
    case 'attacks': return `attacks ${others} ${reason.targets.map(on).join(' and ')}`;
    case 'escapes': return `gets the ${reason.piece} out of danger`;
    case 'defends': return `defends the ${on(reason.target)}`;
    case 'protects': return `protects the ${on(reason.target)}`;
    case 'opensAttack': return `opens an attack on ${others} ${on(reason.target)}`;
    case 'answersCheck': return CHECK_ANSWER[reason.how];
    case 'checks': return 'gives check';
    case 'castles': return 'castles to get the king out of the center';
    case 'develops': return `develops a ${reason.piece}`;
    case 'offersTrade': return tradeText(reason.piece, reason.for);
    case 'center': return 'puts a pawn in the center';
    case 'openFile': return `puts the rook on the ${reason.isHalf ? 'half-open' : 'open'} ${reason.file}-file`;
    case 'passedPawn': return reason.isNew ? 'creates a passed pawn' : 'pushes a passed pawn';
    case 'activeKing': return 'brings the king closer to the center';
    case 'keepsOut': return `keeps ${others} ${reason.piece} off ${reason.square}`;
    case 'prepares': return `makes ${reason.san} possible`;
    case 'moreRoom': return `gives the ${reason.piece} more squares`;
  }
}

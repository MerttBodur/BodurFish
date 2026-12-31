import { Chess, type Move, type Square } from 'chess.js';
import { isPassedPawn, tryMove } from '../../src/core/board';
import type { Category } from '../../src/core/puzzles';

const ENDGAME_MATERIAL: Readonly<Partial<Record<string, Category>>> = {
  b: 'bishopEndgame',
  bn: 'bishopKnightEndgame',
  n: 'knightEndgame',
  q: 'queenEndgame',
  qr: 'queenRookEndgame',
  r: 'rookEndgame',
};

function endgameVariation(chess: Chess): Category | undefined {
  const pieces = chess.board().flat().flatMap(piece => piece ? [piece.type] : []);
  const material = [...new Set(pieces.filter(piece => piece !== 'k' && piece !== 'p'))].sort().join('');
  return material ? ENDGAME_MATERIAL[material] : pieces.includes('p') ? 'pawnEndgame' : undefined;
}

function uncoversAttack(before: Chess, after: Chess, move: Move, target: Square, attacker?: Square): boolean {
  if (move.isKingsideCastle() || move.isQueensideCastle()) return false;
  const previous = before.attackers(target, move.color);
  return after.attackers(target, move.color).some(square => {
    const type = after.get(square)?.type;
    return square !== move.to && (!attacker || square === attacker) && !previous.includes(square) &&
      (type === 'b' || type === 'r' || type === 'q');
  });
}

export function themesFromMoves(start: Chess, moves: readonly Move[]): Category[] {
  const categories = new Set<Category>();
  const variation = endgameVariation(start);
  if (variation) categories.add(variation);

  for (let index = 0; index < moves.length; index += 2) {
    const move = moves[index];
    const before = new Chess(move.before);
    const after = new Chess(move.after);
    if (move.piece === 'p') {
      const passed = move.promotion ? isPassedPawn(before, move.from, move.color)
        : isPassedPawn(after, move.to, move.color) && after.fen().split(' ')[3] === '-';
      if (passed) categories.add('passedPawn');
    }

    if (after.inCheck()) {
      const king = after.findPiece({ type: 'k', color: after.turn() })[0];
      if (uncoversAttack(before, after, move, king)) categories.add('discoveredCheck');
    }
    const capture = moves[index + 2];
    if (capture?.captured && after.get(capture.to)?.color === after.turn() &&
        uncoversAttack(before, after, move, capture.to, capture.from)) categories.add('discoveredAttack');
  }
  return [...categories];
}

/** The position before the first solver move and its verified solution line. */
export function puzzleThemes(fen: string, line: readonly string[]): Category[] {
  const start = new Chess(fen);
  const chess = new Chess(fen);
  const moves = line.map(uci => {
    const move = tryMove(chess, uci);
    if (!move) throw new Error('Illegal puzzle move ' + uci);
    return move;
  });
  return themesFromMoves(start, moves);
}

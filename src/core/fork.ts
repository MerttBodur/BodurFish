// Fork detection, ported from lichess-puzzler `tagger/cook.py` (the `fork` rule)
// https://github.com/ornicar/lichess-puzzler -- AGPL-3.0, as is this project.
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { VALUES, pieceName, type PieceName } from './board';

const KING_VALUE = 99;
const MIN_TARGETS = 2;

export interface Fork {
  forker: PieceName;
  targets: [PieceName, PieceName];
}

/** Piece values for this rule, where the king outranks everything. */
function value(piece: PieceSymbol): number {
  return piece === 'k' ? KING_VALUE : VALUES[piece];
}

function other(color: Color): Color {
  return color === 'w' ? 'b' : 'w';
}

function allSquares(): Square[] {
  const squares: Square[] = [];
  for (const file of 'abcdefgh') for (const rank of '12345678') squares.push(`${file}${rank}` as Square);
  return squares;
}

/** Attacked and either undefended or attackable by a cheaper piece. */
function isInBadSpot(chess: Chess, square: Square, mover: Color, piece: PieceSymbol): boolean {
  const attackers = chess.attackers(square, other(mover));
  if (attackers.length === 0) return false;
  if (chess.attackers(square, mover).length === 0) return true;
  return attackers.some((from) => value(chess.get(from)!.type) < value(piece));
}

/** Opponent non-pawn pieces attacked from `from` that make the move a fork. */
function forkTargets(chess: Chess, from: Square, mover: Color, piece: PieceSymbol): PieceSymbol[] {
  const opponent = other(mover);
  const hitBack = new Set(chess.attackers(from, opponent));
  const targets: PieceSymbol[] = [];
  for (const square of allSquares()) {
    const target = chess.get(square);
    if (!target || target.color !== opponent || target.type === 'p') continue;
    if (!chess.attackers(square, mover).includes(from)) continue;
    const isHanging = chess.attackers(square, opponent).length === 0;
    if (value(target.type) > value(piece) || (isHanging && !hitBack.has(square))) {
      targets.push(target.type);
    }
  }
  return targets;
}

/** Plays `uci` from `fenBefore` and reports whether the moved piece forks two targets. */
export function forkBy(fenBefore: string, uci: string): Fork | null {
  const chess = new Chess(fenBefore);
  const from = uci.slice(0, 2) as Square;
  const to = uci.slice(2, 4) as Square;
  const mover = chess.turn();
  try {
    chess.move({ from, to, promotion: uci.length > 4 ? uci[4] : undefined });
  } catch {
    return null;
  }
  const piece = chess.get(to)!.type;
  if (piece === 'k' || isInBadSpot(chess, to, mover, piece)) return null;
  const targets = forkTargets(chess, to, mover, piece).sort((a, b) => value(b) - value(a));
  if (targets.length < MIN_TARGETS) return null;
  return { forker: pieceName(piece), targets: [pieceName(targets[0]), pieceName(targets[1])] };
}

// Reading a position the player loads, by itself or as the start of a game.
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { GameError } from './gameError';

// The engine is made for real positions only, and stops on others.
const MAX_PIECES = 16;    // of one side
const MAX_PAWNS = 8;      // of one side, with the pieces that must have been pawns
const MAX_CLOCK = 9999;   // for both move counters; no game is that long

/** How many of each piece a side starts with. */
const AT_START: readonly [PieceSymbol, number][] = [['q', 1], ['r', 2], ['b', 2], ['n', 2]];

/** Each castling right with its color and the squares its king and rook must still stand on. */
const CASTLING: readonly [right: string, color: Color, king: Square, rook: Square][] = [
  ['K', 'w', 'e1', 'h1'], ['Q', 'w', 'e1', 'a1'], ['k', 'b', 'e8', 'h8'], ['q', 'b', 'e8', 'a8'],
];

function load(fen: string): Chess {
  try {
    return new Chess(fen);
  } catch {
    throw new GameError('bad-fen');
  }
}

function castlingOf(chess: Chess, rights: string): string {
  const stands = (square: Square, type: 'k' | 'r', color: Color) => {
    const piece = chess.get(square);
    return piece?.type === type && piece.color === color;
  };
  return CASTLING.filter(([right, color, king, rook]) =>
    rights.includes(right) && stands(king, 'k', color) && stands(rook, 'r', color)).map(([right]) => right).join('') || '-';
}

/** `square` when a pawn can just have passed it, else `-`: chess.js would put a pawn there that is not on the board. */
function enPassantOf(chess: Chess, square: string): string {
  if (square === '-') return '-';
  const [from, to] = chess.turn() === 'w' ? [7, 5] : [2, 4];
  const at = (rank: number | string) => chess.get(`${square[0]}${rank}` as Square);
  const pawn = at(to);
  const hasPassed = pawn?.type === 'p' && pawn.color !== chess.turn() && !at(square[1]) && !at(from);
  return hasPassed ? square : '-';
}

function hasRealPieces(chess: Chess, color: Color): boolean {
  const count = (type: PieceSymbol) => chess.findPiece({ type, color }).length;
  const promoted = AT_START.reduce((sum, [type, number]) => sum + Math.max(0, count(type) - number), 0);
  const all = chess.board().flat().filter((piece) => piece?.color === color).length;
  return all <= MAX_PIECES && count('p') + promoted <= MAX_PAWNS;
}

/** The complete FEN of the position in `text`; throws a `GameError` when it cannot be analyzed. */
export function readFen(text: string): string {
  const fields = text.trim().split(/\s+/);
  load(fields.join(' '));
  const passed = fields[3] ?? '-';
  // Read without the en passant square, which can change the board.
  const chess = load(fields.map((field, i) => (i === 3 ? '-' : field)).join(' '));
  const [pieces, turn, rights, , ...clocks] = chess.fen().split(' ');
  const [king] = chess.findPiece({ type: 'k', color: turn === 'w' ? 'b' : 'w' });
  if (chess.isAttacked(king, chess.turn()) || !hasRealPieces(chess, 'w') || !hasRealPieces(chess, 'b')
    || clocks.some((clock) => Number(clock) > MAX_CLOCK)) {
    throw new GameError('bad-fen');
  }
  return load([pieces, turn, castlingOf(chess, rights), enPassantOf(chess, passed), ...clocks].join(' ')).fen();
}

/** The moves played before a position, as its move number counts them. */
export function pliesBefore(fen: string): number {
  const [, turn, , , , fullmove] = fen.split(' ');
  return (Number(fullmove) - 1) * 2 + (turn === 'b' ? 1 : 0);
}

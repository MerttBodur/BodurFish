import { Chess } from 'chess.js';
import type { Color } from '../core/types';

export const MAIA_MOVES = 4352;

const SQUARES = 64;
const CHANNELS = 12;
const PROMOTION_BASE = 4096;
const PIECE_CHANNEL: Record<string, number> = { p: 0, n: 1, b: 2, r: 3, q: 4, k: 5 };
const PROMOTION_PIECE: Record<string, number> = { q: 0, r: 1, b: 2, n: 3 };

/** Squares are a1 = 0 ... h8 = 63 (file + 8 * rank); Black's view flips the rank. */
const mirrorSquare = (square: number): number => square ^ 56;

const squareOf = (name: string): number => name.charCodeAt(0) - 97 + 8 * (name.charCodeAt(1) - 49);

export function encodeBoard(fen: string): Float32Array {
  const chess = new Chess(fen);
  const mover = chess.turn();
  const tensor = new Float32Array(SQUARES * CHANNELS);
  chess.board().forEach((rank, row) => {
    rank.forEach((piece, file) => {
      if (!piece) return;
      const square = (7 - row) * 8 + file;
      const target = mover === 'w' ? square : mirrorSquare(square);
      const channel = PIECE_CHANNEL[piece.type] + (piece.color === mover ? 0 : 6);
      tensor[target * CHANNELS + channel] = 1;
    });
  });
  return tensor;
}

export function moveIndex(uci: string, turn: Color): number {
  const from = squareOf(uci.slice(0, 2));
  const to = squareOf(uci.slice(2, 4));
  const [a, b] = turn === 'w' ? [from, to] : [mirrorSquare(from), mirrorSquare(to)];
  const promotion = uci[4];
  if (!promotion) return a * 64 + b;
  return PROMOTION_BASE + ((a % 8) * 8 + (b % 8)) * 4 + PROMOTION_PIECE[promotion];
}

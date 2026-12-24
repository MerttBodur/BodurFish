// A board without a game: a review with no moves, so every move played on it is one of the player's own lines.
import { Chess, type Color, type Square } from 'chess.js';
import { ENGINE_ID } from '../engine/engineClient';
import { GameError } from './pgn';
import { REVIEW_VERSION } from './review';
import type { GameReview } from './types';

const MAX_PIECES = 16;    // of one side; the engine is made for real positions only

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

/** The complete FEN of the position in `text`; throws a `GameError` when it cannot be analyzed. */
export function readFen(text: string): string {
  const chess = load(text.trim());
  const waiting: Color = chess.turn() === 'w' ? 'b' : 'w';
  const [king] = chess.findPiece({ type: 'k', color: waiting });
  const count = (color: Color) => chess.board().flat().filter((piece) => piece?.color === color).length;
  if (chess.isAttacked(king, chess.turn()) || count('w') > MAX_PIECES || count('b') > MAX_PIECES) {
    throw new GameError('bad-fen');
  }
  const [pieces, turn, rights, ...rest] = chess.fen().split(' ');
  return load([pieces, turn, castlingOf(chess, rights), ...rest].join(' ')).fen();
}

/** A board that starts on `startFen`. It is never saved. */
export function createAnalysis(startFen: string): GameReview {
  return {
    game: { id: `analysis|${startFen}`, white: 'White', black: 'Black', date: '', result: '*', moves: [], startFen },
    opening: null,
    moves: [],
    accuracy: { w: null, b: null },
    engineId: ENGINE_ID,
    createdAt: 0,
    version: REVIEW_VERSION,
    you: null,
  };
}

export const isAnalysis = (review: GameReview): boolean => review.game.startFen !== undefined;

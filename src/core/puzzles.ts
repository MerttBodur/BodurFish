import { Chess, type Move } from 'chess.js';
import { tryMove } from './board';

export const PHASES = ['opening', 'middlegame', 'endgame'] as const;
export const TACTICS = ['mate', 'fork', 'pin', 'skewer', 'sacrifice'] as const;
export const ENDGAME_VARIATIONS = [
  'queenEndgame', 'pawnEndgame', 'rookEndgame', 'queenRookEndgame',
  'bishopEndgame', 'knightEndgame', 'bishopKnightEndgame',
] as const;
export const MORE_TACTICS = [
  'discoveredAttack', 'discoveredCheck', 'decoy', 'deflection', 'passedPawn',
  'trappedPiece', 'defensiveMove', 'zugzwang', 'waitingMove',
] as const;
export const BASE_CATEGORIES = [...PHASES, ...TACTICS] as const;
export const CATEGORIES = [...BASE_CATEGORIES, ...ENDGAME_VARIATIONS, ...MORE_TACTICS] as const;
export const DIFFICULTIES = ['Easy', 'Medium', 'Hard'] as const;

export type Category = (typeof CATEGORIES)[number];
export type Difficulty = (typeof DIFFICULTIES)[number];
export type Origin = 'lichess' | 'pgn' | 'stockfish' | 'maia';

export interface PuzzleData {
  id: string;
  fen: string;
  setup: string;
  line: string[];
  categories: Category[];
  difficulty: Difficulty;
  origin: Origin;
  rating?: number;
  provenance?: string;
}

export interface Puzzle {
  data: PuzzleData;
  setup: Move;
  moves: Move[];
}

const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

export function readPuzzle(data: PuzzleData): Puzzle {
  const fail = () => new Error('Invalid puzzle ' + data.id);
  if (!data.id || !data.categories.length || !data.categories.every(category => CATEGORIES.includes(category)) ||
      !DIFFICULTIES.includes(data.difficulty) || !UCI.test(data.setup) ||
      data.line.length % 2 !== 1 || !data.line.every(move => UCI.test(move))) throw fail();
  const chess = new Chess(data.fen);
  const setup = tryMove(chess, data.setup);
  if (!setup) throw fail();
  const moves = data.line.map(uci => {
    if (chess.isGameOver()) throw fail();
    const move = tryMove(chess, uci);
    if (!move) throw fail();
    return move;
  });
  return { data, setup, moves };
}

/** A different move also solves this step if both moves immediately checkmate. */
export function puzzleMove(expected: Move, uci: string): Move | null {
  if (uci === expected.lan) return expected;
  if (!expected.san.endsWith('#') || !UCI.test(uci)) return null;
  const move = tryMove(new Chess(expected.before), uci);
  return move?.san.endsWith('#') ? move : null;
}

export function lichessDifficulty(rating: number): Difficulty {
  return rating < 1200 ? 'Easy' : rating < 1800 ? 'Medium' : 'Hard';
}

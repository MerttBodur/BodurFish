import { positionKey } from '../../src/core/openings';
import { DIFFICULTIES, readPuzzle, type PuzzleData } from '../../src/core/puzzles';
import type { Candidate } from './generate';

export interface ReviewedCandidate extends Candidate { difficulty: PuzzleData['difficulty'] }

export function publishPuzzles(reviewed: ReviewedCandidate[], existing: PuzzleData[]): PuzzleData[] {
  for (const origin of ['pgn', 'stockfish', 'maia'] as const) {
    if (reviewed.filter(puzzle => puzzle.origin === origin).length !== 4) throw new Error('Need four reviewed ' + origin + ' puzzles');
  }
  for (const difficulty of DIFFICULTIES) {
    if (reviewed.filter(puzzle => puzzle.difficulty === difficulty).length !== 4) throw new Error('Need four reviewed ' + difficulty + ' puzzles');
  }
  const stockfish = reviewed.filter(puzzle => puzzle.origin === 'stockfish');
  const pairs = new Set(stockfish.map(puzzle => puzzle.matchup?.slice().sort((a, b) => a - b).join('/')));
  if (reviewed.length !== 12 || pairs.size !== 4 || pairs.has(undefined) || !pairs.has('1800/2000') ||
      !stockfish.some(puzzle => typeof puzzle.solverLevel === 'number' && puzzle.solverLevel <= 1600)) {
    throw new Error('Need four Stockfish matchups including 1800 vs 2000 and a solver rated 1600 or lower');
  }
  const used = new Set(existing.map(data => positionKey(readPuzzle(data).setup.after)));
  const ids = new Set(existing.map(data => data.id));
  return reviewed.map(({
    id, fen, setup, line, categories, difficulty, origin, provenance,
  }) => {
    const data = { id, fen, setup, line, categories, difficulty, origin, provenance };
    const key = positionKey(readPuzzle(data).setup.after);
    if (used.has(key) || ids.has(id)) throw new Error('Duplicate puzzle ' + id);
    used.add(key);
    ids.add(id);
    return data;
  });
}

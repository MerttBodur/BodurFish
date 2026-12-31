import { positionKey } from '../../src/core/openings';
import { DIFFICULTIES, readPuzzle, type PuzzleData } from '../../src/core/puzzles';
import type { Candidate } from './generate';

export interface ReviewedCandidate extends Candidate { difficulty: PuzzleData['difficulty'] }

export function appendPuzzles(
  reviewed: readonly ReviewedCandidate[],
  existing: readonly PuzzleData[],
  current: readonly PuzzleData[] = [],
): PuzzleData[] {
  const used = new Set<string>();
  const ids = new Set<string>();
  function check(data: PuzzleData) {
    const key = positionKey(readPuzzle(data).setup.after);
    if (used.has(key) || ids.has(data.id)) throw new Error('Duplicate puzzle ' + data.id);
    used.add(key);
    ids.add(data.id);
  }

  for (const data of [...existing, ...current]) check(data);
  const added = reviewed.map(({ id, fen, setup, line, categories, difficulty, origin, provenance }) => {
    if (origin !== 'pgn' && origin !== 'stockfish' && origin !== 'maia') {
      throw new Error('Invalid generated source for puzzle ' + id);
    }
    const data = { id, fen, setup, line, categories, difficulty, origin, provenance };
    check(data);
    return data;
  });
  return [...current, ...added];
}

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
  return appendPuzzles(reviewed, existing);
}

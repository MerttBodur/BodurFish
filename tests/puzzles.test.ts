import { expect, test } from 'vitest';
import { CATEGORIES, DIFFICULTIES, lichessDifficulty, puzzleMove, readPuzzle, type PuzzleData } from '../src/core/puzzles';
import { positionKey } from '../src/core/openings';
import { PUZZLES } from '../src/data/puzzles/catalog';

const puzzle: PuzzleData = {
  id: 'test:mate', fen: '6k1/5Q2/6K1/8/8/8/8/8 b - - 0 1', setup: 'g8h8', line: ['f7f8'],
  origin: 'pgn', categories: ['endgame', 'mate'], difficulty: 'Easy',
};

test('applies the setup before counting any solver moves and accepts equivalent mating finishes', () => {
  const { setup, moves } = readPuzzle(puzzle);
  expect(setup.san).toBe('Kh8');
  expect(moves[0].before).toBe(setup.after);
  expect(moves[0].color).toBe('w');
  expect(puzzleMove(moves[0], 'f7f8')?.san).toBe('Qf8#');
  expect(puzzleMove(moves[0], 'f7e8')?.san).toBe('Qe8#');
  expect(puzzleMove(moves[0], 'f7f1')).toBeNull();
});

test('a promotion must match the piece in the line', () => {
  const { moves } = readPuzzle({ ...puzzle, fen: '7k/P7/6K1/8/8/8/8/8 b - - 0 1', setup: 'h8g8', line: ['a7a8n'] });
  expect(puzzleMove(moves[0], 'a7a8n')?.promotion).toBe('n');
  expect(puzzleMove(moves[0], 'a7a8q')).toBeNull();
  expect(() => readPuzzle({ ...puzzle, setup: 'g8a8' })).toThrow(/Invalid puzzle/);
  expect(() => readPuzzle({ ...puzzle, line: ['f7f8', 'h8h7', 'f8f7'] })).toThrow(/Invalid puzzle/);
});

test('the published catalogs are playable, deduplicated, and fill every category and difficulty', () => {
  const keys = PUZZLES.map(puzzle => positionKey(readPuzzle(puzzle).setup.after));
  expect(new Set(keys).size).toBe(PUZZLES.length);
  expect(new Set(PUZZLES.map(puzzle => puzzle.id)).size).toBe(PUZZLES.length);
  const imported = PUZZLES.filter(puzzle => puzzle.origin === 'lichess');
  for (const category of CATEGORIES) for (const difficulty of DIFFICULTIES) {
    expect(imported.filter(puzzle => puzzle.categories.includes(category) && puzzle.difficulty === difficulty).length).toBeGreaterThanOrEqual(10);
  }
  const own = PUZZLES.filter(puzzle => puzzle.origin !== 'lichess');
  for (const origin of ['pgn', 'stockfish', 'maia']) expect(own.filter(puzzle => puzzle.origin === origin)).toHaveLength(4);
  for (const band of DIFFICULTIES) expect(own.filter(puzzle => puzzle.difficulty === band)).toHaveLength(4);
});

test('the Lichess ratings map to adjacent bands at the boundaries', () => {
  expect([1199, 1200, 1799, 1800].map(lichessDifficulty)).toEqual(['Easy', 'Medium', 'Medium', 'Hard']);
});

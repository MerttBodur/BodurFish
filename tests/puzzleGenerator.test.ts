import { expect, test } from 'vitest';
import { parseSearch, type Search } from '../scripts/puzzles/engine';
import { classifyPhase, clearWinner, pointsFor } from '../scripts/puzzles/generate';
import { MAIA_LEVELS, STOCKFISH_LEVELS, matchups, randomStream } from '../scripts/puzzles/games';
import { csvFields } from '../scripts/puzzles/import';
import { sampleMove } from '../scripts/puzzles/maia';
import { appendPuzzles, type ReviewedCandidate } from '../scripts/puzzles/publish';
import { puzzleThemes } from '../scripts/puzzles/themes';
import type { PuzzleData } from '../src/core/puzzles';

test('reads empty fields, commas and escaped quotes from the export', () => {
  expect(csvFields('ab123,"text, here",,"say ""hi""",')).toEqual(['ab123', 'text, here', '', 'say "hi"', '']);
});

test('appends reviewed puzzles without changing existing entries or reusing an ID or position', () => {
  const current: PuzzleData = {
    id: 'bodurfish:existing', fen: '6k1/5Q2/6K1/8/8/8/8/8 b - - 0 1', setup: 'g8h8',
    line: ['f7f8'], categories: ['endgame', 'mate'], difficulty: 'Easy', origin: 'pgn',
  };
  const reviewed: ReviewedCandidate = {
    ...current, id: 'bodurfish:added', fen: '8/8/8/8/8/1k6/2q5/1K6 w - - 0 1', setup: 'b1a1',
    line: ['c2c1'], origin: 'stockfish', mate: true, gamePly: 1,
  };
  const published = appendPuzzles([reviewed], [], [current]);
  expect(published[0]).toEqual(current);
  expect(published[1]).toMatchObject({ id: reviewed.id, line: reviewed.line, origin: 'stockfish' });
  expect(published[1]).not.toHaveProperty('gamePly');
  expect(() => appendPuzzles([reviewed], [], published)).toThrow(/Duplicate puzzle/);
  expect(() => appendPuzzles([{ ...reviewed, id: current.id }], [], [current])).toThrow(/Duplicate puzzle/);
  expect(() => appendPuzzles([{ ...reviewed, id: 'bodurfish:renamed' }], [{ ...reviewed, origin: 'lichess' }], []))
    .toThrow(/Duplicate puzzle/);
});

test('derives endgame, passed-pawn, and discovered-check tags from the played position', () => {
  expect(puzzleThemes('7k/8/8/8/8/8/5BN1/7K w - - 0 1', ['g2f4'])).toEqual(['bishopKnightEndgame']);
  expect(puzzleThemes('7k/6p1/8/4P3/8/8/8/7K w - - 0 1', ['e5e6'])).toContain('passedPawn');
  expect(puzzleThemes('7k/5p2/8/4P3/8/8/8/7K w - - 0 1', ['e5e6'])).not.toContain('passedPawn');
  expect(puzzleThemes('4k3/8/8/8/8/8/4B3/4R1K1 w - - 0 1', ['e2f3'])).toContain('discoveredCheck');
});

test('keeps the deepest complete set of alternatives instead of mixing depths or bounds', () => {
  const search = parseSearch([
    'info depth 18 multipv 1 score cp 450 nodes 20 pv e2e4 e7e5',
    'info depth 18 multipv 2 score cp 0 nodes 20 pv d2d4 d7d5',
    'info depth 19 multipv 1 score cp 600 nodes 50 pv e2e4',
    'info depth 19 multipv 2 score cp 300 lowerbound nodes 50 pv d2d4',
    'bestmove e2e4',
  ], 2);
  expect(search.lines.map(line => line.depth)).toEqual([18, 18]);
  expect(clearWinner(search, 2)).toBe('e2e4');
  expect(clearWinner({ ...search, best: 'd2d4' }, 2)).toBeNull();
  const ambiguous: Search = { ...search, lines: [search.lines[0], { ...search.lines[1], score: { type: 'cp', value: 390 } }] };
  expect(clearWinner(ambiguous, 2)).toBeNull();
  expect(clearWinner({ ...search, lines: search.lines.slice(0, 1) }, 2)).toBeNull();
});

test('compares both evaluations from the solver’s point of view', () => {
  expect(pointsFor({ type: 'cp', value: 250 }, false)).toBeLessThan(0.5);
  expect(pointsFor({ type: 'mate', value: -2 }, false)).toBe(1);
  expect(pointsFor({ type: 'mate', value: 2 }, false)).toBe(0);
});

test('schedules equal and mixed strengths, and Maia probabilities permit more than one legal choice', () => {
  const stockfish = matchups(STOCKFISH_LEVELS);
  expect(stockfish).toHaveLength(28);
  expect(stockfish).toContainEqual([1800, 2000]);
  expect(stockfish).toContainEqual([1400, 2600]);
  expect(matchups(MAIA_LEVELS, true)).toHaveLength(9);

  const moves = [{ uci: 'd2d4', index: 0 }, { uci: 'e2e4', index: 1 }, { uci: 'g1h3', index: 2 }];
  const logits = Float32Array.of(1, 0, -8);
  expect(sampleMove(logits, moves, () => 0)).toBe('d2d4');
  expect(sampleMove(logits, moves, () => 0.99)).toBe('e2e4');
  const a = randomStream(71), b = randomStream(71);
  expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  expect(classifyPhase('7k/P7/6K1/8/8/8/8/8 b - - 0 1')).toBe('endgame');
});

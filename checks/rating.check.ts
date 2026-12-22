// The stage 2 done test: simple recaptures rate low, known hard moves rate high, equal moves do not inflate
// the rating, and Heroic stays rare. Positions and gates are from the stage 2 plan. The numbers are the
// owner's to tune: if a gate fails, the report says so and the check fails; nothing is adjusted here.
import { readFileSync, writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { expect, test } from 'vitest';
import { badgeFor } from '../src/core/badges';
import { LEVELS, isHeroic, ratingFromCurve, ratingValue, smoothCurve } from '../src/core/moveRating';
import { rateGame, rateTurn, type RatingDeps } from '../src/core/rateGame';
import { evaluateCached, reviewGame } from '../src/core/review';
import { expectedPoints } from '../src/core/score';
import type { HumanModel, MoveRating, PositionEval } from '../src/core/types';
import { EngineClient } from '../src/engine/engineClient';
import { Maia } from '../src/maia/maia';
import { nodeMaia } from '../tests/support/nodeMaia';
import { nodePort } from '../tests/support/nodePort';
import { MIN_MOVES, checkGames, memoryCache } from './checkGames';
import { type CheckGame, type EqualRow, type Gate, type RatedPosition, toSan, writeReport } from './ratingReport';

const REPORT = 'docs/rating-check.md';
const RECAPTURE_MAX = 1000, EASY_MEDIAN_MAX = 1400, HARD_MEDIAN_MIN = 2200, HARD_MIN = 1600;
const HEROIC_MAX_SHARE = 0.02, GROWTH_PLAYER = 1500;

const RECAPTURES: readonly (readonly string[])[] = [
  ['e4', 'd5', 'exd5'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4', 'Nxd4'],
  ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4'],
  ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'a3', 'Bxc3+'],
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6'],
];
const EQUAL_MOVES = 2; // the last two recaptures, where two recaptures are about equal

interface Puzzle { id: string; rating: number; fen: string; solution: string; kind: 'easy' | 'hard' }

const movesText = (sans: readonly string[]) =>
  sans.map((s, i) => (i % 2 === 0 ? `${i / 2 + 1}. ${s}` : s)).join(' ');
const median = (xs: readonly number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return (s[Math.floor((s.length - 1) / 2)] + s[Math.ceil((s.length - 1) / 2)]) / 2;
};

function fenAfter(sans: readonly string[]): string {
  const chess = new Chess();
  for (const san of sans) chess.move(san);
  return chess.fen();
}

/** Rates the position with rateTurn, with the engine's best move as the played move. */
async function rateBest(name: string, fen: string, deps: RatingDeps, signal: AbortSignal): Promise<RatedPosition> {
  const ev = await evaluateCached(fen, deps, signal);
  const best = ev.lines[0];
  const turn = await rateTurn(fen, { uci: best.move, after: expectedPoints(best.score) }, deps, signal);
  return { name, fen, ev, bestSan: toSan(fen, best.move), turn };
}

/** The rating when only Stockfish's first move counts as good. */
async function bestOnlyRating(fen: string, ev: PositionEval, maia: HumanModel, signal: AbortSignal): Promise<MoveRating> {
  const chances = await maia.chances(fen, LEVELS, signal);
  const best = chances.get(ev.lines[0].move);
  const curve = smoothCurve(LEVELS.map((_, i) => best?.[i] ?? 0));
  return ratingFromCurve(curve, isHeroic(curve, ev.bestDepth));
}

async function rateCheckGames(deps: RatingDeps, signal: AbortSignal): Promise<CheckGame[]> {
  const games: CheckGame[] = [];
  let outside = 0;
  for (const game of checkGames()) {
    if (outside >= MIN_MOVES) break;
    const review = await reviewGame(game, deps, () => {}, signal);
    const ratings = await rateGame(review, deps, () => {}, signal);
    games.push({ name: `${game.white} vs ${game.black}`, moves: review.moves, ratings });
    outside += review.moves.filter(m => m.label !== 'Book').length;
    console.log(`${games.at(-1)!.name}: ${outside} moves outside the book so far`);
  }
  return games;
}

function positionGates(recaptures: RatedPosition[], equal: EqualRow[],
  easy: RatedPosition[], hard: RatedPosition[]): Gate[] {
  const values = (xs: RatedPosition[]) => xs.map(x => ratingValue(x.turn.rating));
  const easyMedian = median(values(easy)), hardMedian = median(values(hard)), hardLow = Math.min(...values(hard));
  return [
    { name: 'Simple recaptures', rule: `each ${RECAPTURE_MAX} or less`, result: `highest ${Math.max(...values(recaptures))}`,
      passed: values(recaptures).every(v => v <= RECAPTURE_MAX) },
    { name: 'Equal moves', rule: 'each no higher than with only the best move as good',
      result: equal.map(e => `${ratingValue(e.full)} vs ${ratingValue(e.bestOnly)}`).join('; '),
      passed: equal.every(e => ratingValue(e.full) <= ratingValue(e.bestOnly)) },
    { name: 'Easy puzzles', rule: `median ${EASY_MEDIAN_MAX} or less`, result: `median ${easyMedian}`,
      passed: easyMedian <= EASY_MEDIAN_MAX },
    { name: 'Hard puzzles', rule: `median at least ${HARD_MEDIAN_MIN}, none below ${HARD_MIN}`,
      result: `median ${hardMedian}, lowest ${hardLow}`, passed: hardMedian >= HARD_MEDIAN_MIN && hardLow >= HARD_MIN },
  ];
}

function gameStats(games: CheckGame[]) {
  const turns = games.flatMap(g => g.moves.map((move, i) => ({ move, turn: g.ratings[i] })))
    .filter(t => t.move.label !== 'Book');
  const heroic = turns.filter(t => t.turn.heroic).length;
  const growth = turns.filter(t => badgeFor(t.move, t.turn, GROWTH_PLAYER)?.kind === 'Growth').length;
  return { outside: turns.length, heroic, growth };
}

test('move ratings pass the stage 2 done test', async () => {
  const engine = await EngineClient.start(nodePort('lite-single'));
  const maia = new Maia(await nodeMaia());
  const deps: RatingDeps = { engine, maia, cache: memoryCache() };
  const signal = new AbortController().signal;
  const { puzzles } = JSON.parse(readFileSync('checks/rating-positions.json', 'utf8')) as { puzzles: Puzzle[] };
  try {
    const recaptures: RatedPosition[] = [];
    for (const sans of RECAPTURES) recaptures.push(await rateBest(movesText(sans), fenAfter(sans), deps, signal));
    const equal: EqualRow[] = [];
    for (const r of recaptures.slice(-EQUAL_MOVES)) {
      equal.push({ position: r, full: r.turn.rating, bestOnly: await bestOnlyRating(r.fen, r.ev, maia, signal) });
    }
    const rated: Record<Puzzle['kind'], RatedPosition[]> = { easy: [], hard: [] };
    for (const p of puzzles) {
      const r = await rateBest(p.id, p.fen, deps, signal);
      rated[p.kind].push({ ...r, puzzle: { rating: p.rating, solution: toSan(p.fen, p.solution) } });
    }
    console.log('Positions rated; rating the check games');
    const games = await rateCheckGames(deps, signal);
    const stats = gameStats(games);
    const share = stats.heroic / stats.outside;
    const gates: Gate[] = [
      ...positionGates(recaptures, equal, rated.easy, rated.hard),
      { name: 'Heroic is rare', rule: `Heroic on at most ${HEROIC_MAX_SHARE * 100}% of moves outside the book`,
        result: `${stats.heroic} of ${stats.outside} (${(share * 100).toFixed(1)}%)`, passed: share <= HEROIC_MAX_SHARE },
    ];
    writeFileSync(REPORT, writeReport({ gates, recaptures, equal, easy: rated.easy, hard: rated.hard, games, stats,
      growthPlayer: GROWTH_PLAYER }));
    console.log(gates.map(g => `${g.name}: ${g.passed ? 'pass' : 'FAIL'} (${g.result})`).join('\n'));
    expect(gates.filter(g => !g.passed).map(g => g.name)).toEqual([]);
  } finally {
    engine.close();
  }
}, 3 * 3_600_000);

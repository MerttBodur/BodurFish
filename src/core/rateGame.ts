import { GOOD_LOSS, LEVELS, isHeroic, ratingFromCurve, smoothCurve } from './moveRating';
import { evaluateCached, type Evaluator } from './review';
import { expectedPoints, round4 } from './score';
import type { EvalCache, GameReview, HumanModel, TurnRating } from './types';

export interface RatingDeps { engine: Evaluator; maia: HumanModel; cache: EvalCache }
export const CANDIDATE_MIN_CHANCE = 0.05, MAX_CANDIDATES = 4;

/** Likely human moves the engine has not scored yet, most likely first. */
function pickCandidates(chances: Map<string, number[]>, scored: ReadonlyMap<string, number>): string[] {
  return [...chances.entries()]
    .map(([move, byLevel]) => ({ move, top: Math.max(...byLevel) }))
    .filter(c => !scored.has(c.move) && c.top >= CANDIDATE_MIN_CHANCE)
    .sort((a, b) => b.top - a.top)
    .slice(0, MAX_CANDIDATES)
    .map(c => c.move);
}

function groupChances(chances: Map<string, number[]>, group: readonly string[]): number[] {
  return LEVELS.map((_, i) => group.reduce((sum, move) => sum + (chances.get(move)?.[i] ?? 0), 0));
}

function missCostOf(before: number, played: { uci: string; after: number }, points: ReadonlyMap<string, number>,
  group: readonly string[]): number {
  if (!group.includes(played.uci)) return before - played.after;
  const outside = [...points].filter(([move]) => !group.includes(move)).map(([, p]) => p);
  return outside.length ? before - Math.max(...outside) : 0;
}

export async function rateTurn(fen: string, played: { uci: string; after: number }, deps: RatingDeps,
  signal: AbortSignal): Promise<TurnRating> {
  signal.throwIfAborted();
  const ev = await evaluateCached(fen, deps, signal);
  signal.throwIfAborted();
  const before = expectedPoints(ev.lines[0].score);
  const points = new Map<string, number>(ev.lines.map(l => [l.move, expectedPoints(l.score)]));
  // The best move keeps its own score: `after` comes from the next position's search, which can disagree.
  if (played.uci !== ev.lines[0].move) points.set(played.uci, played.after);

  const chances = await deps.maia.chances(fen, LEVELS, signal);
  signal.throwIfAborted();
  const candidates = pickCandidates(chances, points);
  if (candidates.length) {
    const extra = await evaluateCached(fen, deps, signal, candidates);
    signal.throwIfAborted();
    for (const l of extra.lines) points.set(l.move, expectedPoints(l.score));
  }

  const group = [...points].filter(([, p]) => round4(before - p) <= GOOD_LOSS).map(([move]) => move);
  const curve = smoothCurve(groupChances(chances, group));
  const heroic = isHeroic(curve, ev.bestDepth);
  return {
    rating: ratingFromCurve(curve, heroic),
    found: group.includes(played.uci),
    missCost: missCostOf(before, played, points, group),
    heroic,
  };
}

export async function rateGame(review: GameReview, deps: RatingDeps,
  onProgress: (done: number, total: number) => void, signal: AbortSignal): Promise<TurnRating[]> {
  const ratings: TurnRating[] = [];
  const total = review.moves.length;
  onProgress(0, total);
  for (const move of review.moves) {
    ratings.push(await rateTurn(move.fenBefore, { uci: move.uci, after: move.after }, deps, signal));
    onProgress(ratings.length, total);
  }
  return ratings;
}

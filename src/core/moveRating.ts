import type { MoveRating } from './types';

/** The Maia-3 levels, Lichess blitz scale: 600, 700, ..., 2600. */
export const LEVELS: readonly number[] = Object.freeze(Array.from({ length: 21 }, (_, i) => 600 + 100 * i));

export const GOOD_LOSS = 0.02;
export const HEROIC_MAX_CHANCE = 0.05;
export const HEROIC_MIN_DEPTH = 18;

const TARGET_CHANCE = 0.5;
const ROUND_TO = 10;
const TOP_LEVEL_VALUE = 2600;
const HEROIC_BAND_VALUE = 2900;

/** Least-squares fit that never falls as the level rises (pool adjacent violators), limited to 0-1. */
export function smoothCurve(chances: readonly number[]): number[] {
  const blocks: { sum: number; count: number }[] = [];
  for (const chance of chances) {
    blocks.push({ sum: chance, count: 1 });
    while (blocks.length > 1) {
      const last = blocks[blocks.length - 1];
      const prev = blocks[blocks.length - 2];
      if (prev.sum / prev.count <= last.sum / last.count) break;
      blocks.splice(blocks.length - 2, 2, { sum: prev.sum + last.sum, count: prev.count + last.count });
    }
  }
  return blocks.flatMap(({ sum, count }) =>
    Array.from({ length: count }, () => Math.min(1, Math.max(0, sum / count))));
}

/** Heroic: almost no 2600 player finds the good group, yet the engine's best move held from depth 18. */
export function isHeroic(curve: readonly number[], bestDepth: number): boolean {
  return curve[curve.length - 1] < HEROIC_MAX_CHANCE && bestDepth >= HEROIC_MIN_DEPTH;
}

/** The first level where the smoothed chance reaches 50%, interpolated and rounded to the nearest 10. */
export function ratingFromCurve(curve: readonly number[], heroic: boolean): MoveRating {
  const k = curve.findIndex(c => c >= TARGET_CHANCE);
  if (k < 0) return heroic ? { band: '2900+' } : { band: '2600+' };
  if (k === 0) return { level: LEVELS[0] };
  const fraction = (TARGET_CHANCE - curve[k - 1]) / (curve[k] - curve[k - 1]);
  const level = LEVELS[k - 1] + fraction * (LEVELS[k] - LEVELS[k - 1]);
  return { level: Math.round(level / ROUND_TO) * ROUND_TO };
}

export function ratingValue(r: MoveRating): number {
  if ('level' in r) return r.level;
  return r.band === '2900+' ? HEROIC_BAND_VALUE : TOP_LEVEL_VALUE;
}

export function formatRating(r: MoveRating): string {
  if ('band' in r) return r.band;
  return r.level <= LEVELS[0] ? `≤${r.level}` : String(r.level);
}

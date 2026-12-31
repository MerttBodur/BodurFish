import type { Color, Score } from './types';

export const round4 = (x: number) => Math.round(x * 1e4) / 1e4;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export function expectedPoints(score: Score): number {
  if (score.type === 'mate') return score.value > 0 ? 1 : 0;
  return 1 / (1 + Math.exp(-0.00368208 * clamp(score.value, -1000, 1000)));
}

export function moveLoss(before: number, after: number, playedBest: boolean): number {
  return playedBest ? 0 : Math.max(0, round4(before - after));
}

export function moveAccuracy(loss: number): number {
  if (loss === 0) return 100;
  return clamp(103.1668100711649 * Math.exp(-0.04354415386753951 * loss * 100) - 2.166924740191411, 0, 100);
}

function stdDev(xs: number[]): number {
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, x) => a + (x - mean) ** 2, 0) / xs.length);
}

function colorAccuracy(accs: number[], weights: number[]): number | null {
  if (!accs.length) return null;
  const weighted = accs.reduce((s, a, i) => s + a * weights[i], 0) / weights.reduce((a, b) => a + b, 0);
  const harmonic = accs.length / accs.reduce((s, a) => s + 1 / Math.max(a, 1), 0);
  return (weighted + harmonic) / 2;
}

/** Lichess method: each move is weighted by how much the position swings around it. `first` is the side of the first move. */
export function gameAccuracy(whitePoints: number[], losses: number[], first: Color = 'w'): { w: number | null; b: number | null } {
  const p = whitePoints.map(x => x * 100);
  const n = p.length;
  const size = clamp(Math.floor((n - 1) / 10), 2, 8);
  const windows = [
    ...Array.from({ length: Math.max(0, Math.min(size, n) - 2) }, () => p.slice(0, size)),
    ...Array.from({ length: Math.max(0, n - size + 1) }, (_, i) => p.slice(i, i + size)),
  ];
  const weights = windows.map(w => clamp(stdDev(w), 0.5, 12));
  const pick = (color: Color) => {
    const idx = losses.map((_, i) => i).filter(i => (i % 2 === 0) === (color === first));
    return colorAccuracy(idx.map(i => moveAccuracy(losses[i])), idx.map(i => weights[i]));
  };
  return { w: pick('w'), b: pick('b') };
}

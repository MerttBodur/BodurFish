// Text and numbers the review screen shows. Pure: no DOM.
import { DEFAULT_POSITION, type Square } from 'chess.js';
import type { Color as Orientation } from 'chessground/types';
import type { Color, GameReview, Label, ParsedMove, ReviewedMove, Score } from '../../core/types';

const MINUS = '\u2212';
const DASH = '\u2013';
const RESULTS: Record<string, string> = { '1-0': `1${DASH}0`, '0-1': `0${DASH}1`, '1/2-1/2': `½${DASH}½` };
const GAME_OVER: Record<string, string> = { '1-0': 'White won', '0-1': 'Black won', '1/2-1/2': 'Draw' };

// Pawns rounded to one decimal, so the words agree with the number shown.
const pawns = (cp: number) => Math.round(cp / 10) / 10;

/** A move with its number: 4. Ng5, or 5… Nxd5 for Black. */
export const notation = ({ ply, color, san }: ParsedMove): string => `${Math.ceil(ply / 2)}${color === 'w' ? '.' : '…'} ${san}`;

/** The moves as a PGN writes them: 1. e4 e5 2. Nf3, or 23... Kd7 when Black moves first. */
export const movesText = (moves: readonly ParsedMove[]): string => moves.map(({ ply, color, san }, i) => {
  if (color === 'w') return `${Math.ceil(ply / 2)}. ${san}`;
  return i === 0 ? `${Math.ceil(ply / 2)}... ${san}` : san;
}).join(' ');

/** The moves as a PGN that can be loaded again: from a set position it needs the FEN too. */
export function pgnText(moves: readonly ParsedMove[]): string {
  const start = moves[0]?.fenBefore ?? DEFAULT_POSITION;
  return start === DEFAULT_POSITION ? movesText(moves) : `[SetUp "1"] [FEN "${start}"] ${movesText(moves)}`;
}

/** The evaluation after `ply` moves, from White's side; null when the game is over there. */
export function scoreAt(review: GameReview, ply: number): Score | null {
  return ply === 0 ? review.startEval ?? null : review.moves[ply - 1].evalAfter;
}

/** The evaluation as a number from White's side: +1.3, −0.4, +M3; the result when the game is over. */
export function evalText(s: Score | null, result: string): string {
  if (!s) return RESULTS[result] ?? DASH;
  if (s.type === 'mate') return `${s.value > 0 ? '+' : MINUS}M${Math.abs(s.value)}`;
  const p = pawns(s.value);
  return `${p < 0 ? MINUS : '+'}${Math.abs(p).toFixed(1)}`;
}

/** The evaluation in words, from the player's seat when their side is known. */
export function evalWords(s: Score | null, result: string, you: Color | null): string {
  if (!s) return GAME_OVER[result] ?? 'Game over';
  const side: Color = s.value > 0 ? 'w' : 'b';
  const isYou = side === you;
  const name = side === 'w' ? 'White' : 'Black';
  if (s.type === 'mate') {
    const n = Math.abs(s.value);
    const mates = isYou ? 'You mate' : `${name} mates`;
    return n === 1 ? `${mates} next move` : `${mates} in ${n}`;
  }
  const p = Math.abs(pawns(s.value));
  if (p < 0.5) return 'About even';
  return `${isYou ? "You're" : `${name} is`} ${p < 2 ? 'better' : 'winning'}`;
}

/** Height of White's part of the evaluation bar, in percent. */
export function whitePercent(points: number): number {
  return points * 100;
}

/** The top right corner of a square, in percent of the board as the viewer sees it. */
export function stickerAt(square: Square, orientation: Orientation): { left: string; top: string } {
  const file = 'abcdefgh'.indexOf(square[0]);
  const rank = Number(square[1]);
  const column = orientation === 'white' ? file : 7 - file;
  const row = orientation === 'white' ? 8 - rank : rank - 1;
  return { left: `${(column + 1) * 12.5}%`, top: `${row * 12.5}%` };
}

export const MARKS: Record<Label, string> = {
  Book: '', Best: '', Excellent: '', Good: '',
  Inaccuracy: '?!', Mistake: '?', Miss: '✗', Blunder: '??', Great: '!', Brilliant: '!!', Tricky: '!?',
};

const GREEN = { bg: '#1C7F63', ink: '#FFFFFF' };
const ORANGE = { bg: '#F08A3C', ink: '#1D2321' };

/** Mark colors from the design handoff; null for labels without a mark. */
export const MARK_COLORS: Record<Label, { bg: string; ink: string } | null> = {
  Book: null, Best: null, Excellent: null, Good: null,
  Inaccuracy: { bg: '#F2C14E', ink: '#1D2321' }, Mistake: ORANGE, Miss: ORANGE,
  Blunder: { bg: '#C8322B', ink: '#FFFFFF' }, Great: GREEN, Brilliant: GREEN,
  Tricky: { bg: '#6D4BC3', ink: '#FFFFFF' },
};

const HAS_BETTER: ReadonlySet<Label> = new Set<Label>(['Good', 'Tricky', 'Miss', 'Inaccuracy', 'Mistake', 'Blunder']);

/** The move (UCI) that was better than the one just played, from the position before it; null when there is none to show. */
export function betterMove(move: ReviewedMove | undefined): string | null {
  if (!move || !HAS_BETTER.has(move.label)) return null;
  const best = move.bestLine[0];
  return best && best !== move.uci ? best : null;
}

const MISTAKES: ReadonlySet<Label> = new Set<Label>(['Mistake', 'Miss', 'Blunder']);

/** Where one side's Mistake, Miss and Blunder moves are, as `Place.ply` counts; none when the side is unknown or Neither. */
export function playerMistakes(moves: readonly ReviewedMove[], you: Color | null): number[] {
  return moves.flatMap((m, i) => (m.color === you && MISTAKES.has(m.label) ? [i + 1] : []));
}

/** The first of `plies` after the current one, else the first of all; null when there are none. */
export function nextMistake(plies: readonly number[], ply: number): number | null {
  return plies.find(p => p > ply) ?? plies[0] ?? null;
}

/** White's expected points at the start and after each move. */
export function whitePoints(review: GameReview): number[] {
  const first = review.moves[0];
  return [first.color === 'w' ? first.before : 1 - first.before,
    ...review.moves.map(m => (m.color === 'w' ? m.after : 1 - m.after))];
}

/** The graph's view box, and where its first and last points are. */
export const GRAPH = { width: 292, height: 150, left: 8, right: 284 };
const DOT_RADIUS = 5;
const LOWEST_DOT = 141;

const stepWidth = (count: number) => (GRAPH.right - GRAPH.left) / Math.max(1, count - 1);

/** SVG paths for the graph: White's area, the line at the current ply, and a dot on each ply in `dots`. */
export function graphPaths(points: readonly number[], ply: number, dots: readonly number[]): { area: string; now: string; dots: string } {
  const x = (i: number) => GRAPH.left + i * stepWidth(points.length);
  const y = (i: number) => 146 - 1.4 * points[i] * 100;
  const r = DOT_RADIUS;
  const dot = (i: number) => `M${(x(i) - r).toFixed(1)} ${Math.min(LOWEST_DOT, y(i)).toFixed(1)}`
    + `a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0Z`;
  return {
    area: `M${GRAPH.left} ${GRAPH.height}${points.map((_, i) => `L${x(i).toFixed(1)} ${y(i).toFixed(1)}`).join('')}`
      + `L${GRAPH.right} ${GRAPH.height}Z`,
    now: `M${x(ply).toFixed(1)} 0V${GRAPH.height}`,
    dots: dots.map(dot).join(''),
  };
}

/** The ply nearest to `x` in the graph's view box, when the graph has `count` points. */
export function graphPly(x: number, count: number): number {
  return Math.max(0, Math.min(count - 1, Math.round((x - GRAPH.left) / stepWidth(count))));
}

/** The graph in words, for screen readers. */
export function graphLabel(points: readonly number[], ply: number): string {
  const percent = (i: number) => `${Math.round(points[i] * 100)}%`;
  return `White's winning chance: ${percent(0)} at the start, ${percent(ply)} at the current move, `
    + `${percent(points.length - 1)} at the end`;
}

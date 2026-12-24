// Text and numbers the review screen shows. Pure: no DOM.
import type { Square } from 'chess.js';
import type { Color as Orientation } from 'chessground/types';
import type { Color, Label, ReviewedMove, Score } from '../../core/types';

const MINUS = '\u2212';
const DASH = '\u2013';
const RESULTS: Record<string, string> = { '1-0': `1${DASH}0`, '0-1': `0${DASH}1`, '1/2-1/2': `½${DASH}½` };
const GAME_OVER: Record<string, string> = { '1-0': 'White won', '0-1': 'Black won', '1/2-1/2': 'Draw' };

// Pawns rounded to one decimal, so the words agree with the number shown.
const pawns = (cp: number) => Math.round(cp / 10) / 10;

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
  Inaccuracy: '?!', Mistake: '?', Miss: '✗', Blunder: '??', Great: '!', Brilliant: '!!',
};

const GREEN = { bg: '#1C7F63', ink: '#FFFFFF' };
const ORANGE = { bg: '#F08A3C', ink: '#1D2321' };

/** Mark colors from the design handoff; null for labels without a mark. */
export const MARK_COLORS: Record<Label, { bg: string; ink: string } | null> = {
  Book: null, Best: null, Excellent: null, Good: null,
  Inaccuracy: { bg: '#F2C14E', ink: '#1D2321' }, Mistake: ORANGE, Miss: ORANGE,
  Blunder: { bg: '#C8322B', ink: '#FFFFFF' }, Great: GREEN, Brilliant: GREEN,
};

const HAS_BETTER: ReadonlySet<Label> = new Set<Label>(['Good', 'Miss', 'Inaccuracy', 'Mistake', 'Blunder']);

/** The move (UCI) that was better than the one just played, from the position before it; null when there is none to show. */
export function betterMove(move: ReviewedMove | undefined): string | null {
  if (!move || !HAS_BETTER.has(move.label)) return null;
  const best = move.bestLine[0];
  return best && best !== move.uci ? best : null;
}

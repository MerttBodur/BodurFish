// What the coach says when the learner plays another move than the lesson's: at once from the rules, and later
// with what the engine found. It never names a better move, for the engine's favorite can differ from the lesson's.
import { Chess, type Square } from 'chess.js';
import { tryMove } from './board';
import { problemText } from './coach';
import { explainMove } from './explain';
import { findFact } from './facts';
import { lessonFen } from './lessonPlay';
import type { Lesson } from './lessons';
import { isBookPosition, openingAt } from './openings';
import { moveReasons, other as opponent } from './reasons';
import { reasonText } from './reasonText';
import { judgeMove, type Scored } from './review';
import type { ParsedMove, ReviewedMove } from './types';

export interface OtherMove {
  move: ParsedMove;
  /** The move before it, and the squares that all earlier moves went to. */
  prev: ParsedMove | undefined;
  visited: ReadonlySet<Square>;
  text: string;
  isTheory: boolean;
}

const MAX_REASONS = 2;
const GOOD_LOSS = 0.05;
const WORSE_LOSS = 0.10;

const target = (move: ParsedMove) => move.uci.slice(2, 4) as Square;

function whatItDoes(move: ParsedMove, prev: ParsedMove | undefined, visited: ReadonlySet<Square>): string {
  const context = { ply: move.ply, recaptureOn: prev?.captured ? target(prev) : null, lineAfter: [], visited };
  const others = opponent(move.color) === 'w' ? "White's" : "Black's";
  const reasons = moveReasons(move.fenBefore, move.uci, context).slice(0, MAX_REASONS).map((r) => reasonText(r, others));
  return reasons.length > 0 ? `${move.san} ${reasons.join(' and ')}.` : `${move.san} is a possible move.`;
}

function theoryText(fen: string): string {
  const opening = openingAt(fen);
  return opening ? ` That is theory too: ${opening.name}.` : ' That is theory too.';
}

/** The learner's move `uci` in place of the lesson's next one; null when it is illegal. */
export function playOther(lesson: Lesson, played: number, uci: string): OtherMove | null {
  const m = tryMove(new Chess(lessonFen(lesson, played)), uci);
  if (!m) return null;
  const earlier: readonly ParsedMove[] = [...lesson.before, ...lesson.moves.slice(0, played)];
  const move: ParsedMove = {
    ply: earlier.length + 1, color: m.color, san: m.san, uci: m.lan,
    fenBefore: m.before, fenAfter: m.after, captured: m.captured !== undefined,
  };
  const prev = earlier.at(-1);
  const visited = new Set(earlier.map(target));
  const isTheory = isBookPosition(move.fenAfter);
  const text = whatItDoes(move, prev, visited) + (isTheory ? theoryText(move.fenAfter) : '');
  return { move, prev, visited, text, isTheory };
}

/** `before` and `after` score the positions around the move. */
export function verdictOn({ move, prev, visited }: OtherMove, before: Scored, after: Scored): string {
  const judged = judgeMove(move, undefined, before, after, false);
  if (judged.loss <= GOOD_LOSS) return 'It is a good move too.';
  if (judged.loss <= WORSE_LOSS) return 'It is a little worse.';
  // The explanation looks for what is wrong only on a bad label, and a review can call the same move a Miss or tricky.
  const mistake: ReviewedMove = { ...judged, label: 'Mistake' };
  const problem = problemText(mistake, explainMove(mistake, prev, visited, findFact(mistake, before.whiteScore, prev)), move.color);
  return problem ? `It is a mistake. ${problem}` : 'It is a mistake.';
}

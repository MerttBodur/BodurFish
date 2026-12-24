// What the engine finds out about the player's own lines in the review on screen.
import { judgeLines, neededFens, type Judged, type Positions } from '../../core/lineReview';
import type { Lines, Place } from '../../core/lines';
import { scoreFrom, type Scored } from '../../core/review';
import type { GameReview } from '../../core/types';
import { EngineError } from '../../engine/engineClient';
import type { LineAnalyst } from '../../engine/lineAnalyst';

export interface Known {
  /** The finished searches. */
  readonly positions: Positions;
  /** The running search so far. It has one line only, so it is shown but never judges a move. */
  readonly live: { readonly fen: string; readonly scored: Scored } | null;
  readonly judged: Judged;
  /** The engine stopped; the next move the player makes tries again. */
  readonly hasFailed: boolean;
}

export interface LineEngine {
  /** For another review: forgets everything and stops the search. */
  reset(): Known;
  /** Analyzes what is not known about the lines, the position on the board first. `isPlayed` is false for a step. */
  follow(review: GameReview, lines: Lines, place: Place, isPlayed: boolean): Known;
  stop(): void;
}

// A removed move's id can come back for another move.
const onlyOf = (lines: Lines, judged: Judged): Judged => new Map([...judged].filter(([id]) => lines.some(l => l.id === id)));

const NOTHING_KNOWN: Known = { positions: new Map(), live: null, judged: new Map(), hasFailed: false };

/** The best evaluation of a position so far; null when there is none. */
export const scoreOf = ({ positions, live }: Known, fen: string): Scored | null =>
  positions.get(fen) ?? (live?.fen === fen ? live.scored : null);

/** `onNews` gets everything known so far, whenever the engine has something new. */
export function createLineEngine(analyst: LineAnalyst, onNews: (known: Known) => void): LineEngine {
  let known = NOTHING_KNOWN;
  let followed: { review: GameReview; lines: Lines } | null = null;

  const judge = (positions: Positions): Judged =>
    (followed ? judgeLines(followed.review, followed.lines, positions, known.judged) : known.judged);
  const tell = (news: Partial<Known>) => {
    known = { ...known, ...news };
    onNews(known);
  };

  analyst.listen({
    onProgress: (fen, ev) => tell({ live: { fen, scored: scoreFrom(fen, ev) } }),
    onDone(fen, ev) {
      const positions = new Map([...known.positions, [fen, scoreFrom(fen, ev)]]);
      tell({ positions, live: null, judged: judge(positions) });
    },
    onError(e) {
      if (!(e instanceof EngineError)) console.error(e);
      tell({ live: null, hasFailed: true });
    },
  });

  return {
    // The list is emptied first: a search for the same position in the last review must not go on.
    reset() {
      analyst.want([]);
      followed = null;
      known = NOTHING_KNOWN;
      return known;
    },
    follow(review, lines, place, isPlayed) {
      followed = { review, lines };
      known = { ...known, judged: onlyOf(lines, known.judged) };
      known = { ...known, judged: judge(known.positions), hasFailed: known.hasFailed && !isPlayed };
      if (!known.hasFailed) analyst.want(neededFens(review, lines, place, known.positions));
      return known;
    },
    stop: () => analyst.want([]),
  };
}

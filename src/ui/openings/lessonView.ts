// One lesson on the board: the arrow shows the learner's move, the other side answers by itself, and a different
// move is commented and goes back.
import type { Key } from 'chessground/types';
import { isCheck, legalMoves } from '../../core/lines';
import { isFinished, isLearnersTurn, lessonFen, stepBack } from '../../core/lessonPlay';
import type { Course, Lesson } from '../../core/lessons';
import { playOther, type OtherMove } from '../../core/otherMove';
import type { ParsedMove } from '../../core/types';
import type { LineAnalyst } from '../../engine/lineAnalyst';
import { el } from '../loadScreen';
import { createPlainBoard, type PlainBoard } from '../review/plainBoard';
import { playSound, soundOf } from '../review/sounds';
import { createLessonPanel } from './lessonPanel';
import { createMoveCheck } from './moveCheck';

/** Before the other side answers. */
export const REPLY_MS = 700;
/** Before a different move goes back. */
export const RETURN_MS = 1200;

export interface LessonHandlers {
  onFinish(id: string): void;
  onNext(): void;
  onAnalyze(fen: string): void;
  onAll(): void;
}

export interface LessonView {
  readonly element: HTMLElement;
  show(course: Course, lesson: Lesson, hasNext: boolean): void;
  /** Ends what is still on its way: an answer, a piece going back, a check by the engine. */
  stop(): void;
}

interface State {
  readonly opening: string;
  readonly lesson: Lesson;
  readonly hasNext: boolean;
  /** How many moves of the lesson are on the board. */
  readonly played: number;
  readonly other: OtherMove | null;
  readonly verdict: string | null;
  /** The other move is still on the board. */
  readonly isAway: boolean;
}

const ON_THE_WAY = { other: null, verdict: null, isAway: false };

const keysOf = ({ uci }: ParsedMove): [Key, Key] => [uci.slice(0, 2) as Key, uci.slice(2, 4) as Key];

function showBoard(board: PlainBoard, { lesson, played, other, isAway }: State) {
  const last = isAway && other ? other.move : lesson.moves[played - 1] ?? lesson.before.at(-1);
  const fen = isAway && other ? other.move.fenAfter : lessonFen(lesson, played);
  const turn = fen.split(' ')[1] === 'w' ? 'white' : 'black';
  const isTurn = !isAway && isLearnersTurn(lesson, played);
  board.setOrientation(lesson.side === 'w' ? 'white' : 'black');
  board.show(fen, last && keysOf(last), isCheck(fen) && turn);
  board.setMovable(isTurn ? legalMoves(fen) : new Map(), turn);
  board.setArrow(isTurn ? lesson.moves[played].uci : null);
  board.element.setAttribute('aria-label', last ? `Board after ${last.san}` : 'Board at the starting position');
}

export function createLessonView(handlers: LessonHandlers, analyst: LineAnalyst): LessonView {
  let state: State | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const showPanel = ({ opening, lesson, hasNext, played, other, verdict, isAway }: State) =>
    panel.show({ opening, lesson, hasNext, played, isAway, other: other && { text: other.text, verdict } });

  /** Shows a new state and plans what follows it by itself. Whatever was planned before is dropped. */
  function go(next: State) {
    clearTimeout(timer);
    state = next;
    showBoard(board, next);
    showPanel(next);
    const { lesson, played, isAway } = next;
    if (isAway) timer = setTimeout(() => go({ ...next, isAway: false, verdict: state?.verdict ?? null }), RETURN_MS);
    else if (!isFinished(lesson, played) && !isLearnersTurn(lesson, played)) timer = setTimeout(() => advance(next), REPLY_MS);
  }

  /** Plays the next move of the lesson. */
  function advance(from: State) {
    const move = from.lesson.moves[from.played];
    check.stop();
    playSound(soundOf(move));
    go({ ...from, ...ON_THE_WAY, played: from.played + 1 });
    if (isFinished(from.lesson, from.played + 1)) handlers.onFinish(from.lesson.id);
  }

  function onMove(uci: string) {
    if (!state) return;
    if (uci === state.lesson.moves[state.played]?.uci) return advance(state);
    const other = playOther(state.lesson, state.played, uci);
    if (!other) return go(state);                    // the board has moved the piece already: put it back
    playSound(soundOf(other.move));
    go({ ...state, other, verdict: null, isAway: true });
    check.check(other);
  }

  function goBack() {
    if (!state) return;
    const played = state.isAway ? state.played : stepBack(state.lesson, state.played);
    if (played === null) return;
    check.stop();
    playSound('move');
    go({ ...state, ...ON_THE_WAY, played });
  }

  function restart() {
    if (!state) return;
    check.stop();
    go({ ...state, ...ON_THE_WAY, played: 0 });
  }

  function stop() {
    clearTimeout(timer);
    check.stop();
    state = null;
  }

  const check = createMoveCheck(analyst, verdict => {
    if (!state?.other) return;
    state = { ...state, verdict };
    showPanel(state);
  });
  const board = createPlainBoard({ onMove });
  board.element.setAttribute('role', 'group');
  const panel = createLessonPanel({
    onPlay: () => { if (state && !state.isAway && isLearnersTurn(state.lesson, state.played)) advance(state); },
    onBack: goBack,
    onRestart: restart,
    onNext: handlers.onNext,
    onAnalyze: () => { if (state) handlers.onAnalyze(lessonFen(state.lesson, state.played)); },
    onAll: handlers.onAll,
  });

  return {
    element: el('div', { className: 'lesson' }, board.element, panel.element),
    show(course, lesson, hasNext) {
      stop();
      go({ opening: course.name, lesson, hasNext, played: 0, ...ON_THE_WAY });
      panel.focusHeading();
    },
    stop,
  };
}

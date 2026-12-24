// The finished review: the coach, the board and the analysis column, all driven by the place on the board.
import type { Square } from 'chess.js';
import type { Key } from 'chessground/types';
import { badgeFor, type Badge } from '../../core/badges';
import { explainGame, type Explanation } from '../../core/explain';
import { fenAt, stepFrom, type Lines, type Place, type Step } from '../../core/lines';
import { expectedPoints } from '../../core/score';
import type { Color, GameReview, ReviewedMove, Score, TurnRating } from '../../core/types';
import { el } from '../loadScreen';
import { createBoard, type BoardView, type PlayerInfo } from './board';
import { createCoachColumn, type CoachHandlers } from './coachCard';
import { createControls } from './controls';
import { createEngineCard, type EvalView } from './engineCard';
import { evalText, evalWords, notation, scoreAt, whitePercent } from './format';
import { createGraph } from './graph';
import { createMoveList } from './moveList';
import { createMoveSummary } from './moveSummary';
import { playSound, soundFor } from './sounds';

/** What the screen shows. `you` is undefined until the side is known, and null for Neither. */
interface Shown {
  readonly review: GameReview;
  readonly you: Color | null | undefined;
  readonly ratings: readonly TurnRating[] | null;
  readonly playerRating: number | null;
  readonly place: Place;
  /** The player's own, beside the game. */
  readonly lines: Lines;
  /** One per move, found once per review: the slow part of the comments. */
  readonly explanations: readonly Explanation[];
}

export interface GameView {
  readonly element: HTMLElement;
  show(review: GameReview, playerRating: number | null): void;
  setRatings(ratings: readonly TurnRating[]): void;
  setPlayerRating(rating: number | null): void;
  /** A quiet line under the move list; null hides it. */
  setStatus(text: string | null): void;
  step(step: Step): void;
}

const RESULT_PERCENT: Record<string, number> = { '1-0': 100, '0-1': 0 };
const barPercent = (s: Score | null, result: string) =>
  (s ? whitePercent(expectedPoints(s)) : RESULT_PERCENT[result] ?? 50);

const movesText = (r: GameReview) =>
  [...r.moves.map(m => (m.color === 'w' ? `${Math.ceil(m.ply / 2)}. ${m.san}` : m.san)), r.game.result].join(' ');

const START: Place = { ply: 0, line: null };
const isSamePlace = (a: Place, b: Place) => a.ply === b.ply && a.line === b.line;

// Badges only on the player's own moves; badgeFor leaves out Book moves.
function badgesOf({ review, you, ratings, playerRating }: Shown): (Badge | null)[] {
  return review.moves.map((move, i) => {
    const turn = ratings?.[i];
    return turn && move.color === you ? badgeFor(move, turn, playerRating) : null;
  });
}

function playerInfo(r: GameReview, side: Color, you: Color | null | undefined): PlayerInfo {
  return { name: side === 'w' ? r.game.white : r.game.black, you: side === you, accuracy: r.accuracy[side],
    color: side === 'w' ? 'white' : 'black' };
}

// The side at the bottom until the player flips: their own, and White while it is not known.
const sideUp = (you: Color | null | undefined) => (you === 'b' ? 'black' : 'white');

// Names in the order the board is turned.
function showPlayers(board: BoardView, { review, you }: Shown) {
  const white = playerInfo(review, 'w', you);
  const black = playerInfo(review, 'b', you);
  if (board.orientation() === 'white') board.setPlayers(black, white);
  else board.setPlayers(white, black);
}

function showPosition(board: BoardView, move: ReviewedMove | undefined, fen: string) {
  const turn = fen.split(' ')[1] === 'w' ? 'white' : 'black';
  board.show(fen, move ? [move.uci.slice(0, 2) as Key, move.uci.slice(2, 4) as Key] : undefined,
    move && /[+#]$/.test(move.san) ? turn : false);
  board.setSticker(move ? move.uci.slice(2, 4) as Square : null, move?.label ?? null);
  board.element.setAttribute('aria-label', move ? `Board after ${notation(move)}` : 'Board at the starting position');
}

function createPositionText() {
  const fen = el('input', { id: 'review-fen', readOnly: true });
  const pgn = el('input', { id: 'review-pgn', readOnly: true });
  const element = el('div', { className: 'position-text' },
    el('label', { htmlFor: 'review-fen' }, 'FEN'), fen, el('label', { htmlFor: 'review-pgn' }, 'PGN'), pgn);
  return { element, fen, pgn };
}

function section(label: string, className: string, ...children: HTMLElement[]): HTMLElement {
  const s = el('section', { className }, ...children);
  s.setAttribute('aria-label', label);
  return s;
}

interface PartHandlers {
  onPick(ply: number): void;
  onStep(step: Step): void;
  onSide: CoachHandlers['onSide'];
  onEngineToggle(): void;
}

function createParts({ onPick, onStep, onSide, onEngineToggle }: PartHandlers) {
  const board = createBoard();
  board.element.setAttribute('role', 'group');
  const position = createPositionText();
  const summary = createMoveSummary();
  const coach = createCoachColumn({ onPick, onSide, onArrow: board.setArrow }, summary.element);
  const engine = createEngineCard(onEngineToggle);
  const moveList = createMoveList(onPick);
  const graph = createGraph(onPick);
  const status = el('p', { className: 'rating-status', hidden: true });
  const controls = createControls(onStep);
  const element = el('div', { className: 'review-columns' },
    section('Coach', 'review-left', coach.element),
    section('Board', 'review-board', board.element, position.element),
    section('Analysis', 'review-right', engine.element, el('div', { className: 'moves-card' },
      el('h2', {}, 'Moves'), moveList.element, status, graph.element, controls.element)));
  return { element, board, position, coach, summary, engine, moveList, graph, status, controls };
}
type Parts = ReturnType<typeof createParts>;

function evalView({ review, place: { ply }, you = null }: Shown): EvalView {
  const { game, moves } = review;
  const [fen, line] = ply === 0 ? [moves[0].fenBefore, moves[0].bestLine] : [moves[ply - 1].fenAfter, moves[ply - 1].lineAfter];
  return { fen, score: scoreAt(review, ply), line, result: game.result, you, isWaiting: false };
}

// The engine card and the evaluation bar; both hide the evaluation while the switch is off.
function showEval({ engine, board }: Parts, shown: Shown) {
  const view = evalView(shown);
  engine.show(view);
  if (!engine.isOn()) return board.setEval(50, 'Evaluation: off');
  const { score, result, you } = view;
  board.setEval(barPercent(score, result), `Evaluation: ${evalText(score, result)}, ${evalWords(score, result, you)}`);
}

// Everything that depends on the player: their side, their rating and the move ratings.
function showPlayer(parts: Parts, shown: Shown) {
  const { review, you, place, explanations, ratings, playerRating } = shown;
  const badges = badgesOf(shown);
  parts.moveList.setBadges(badges);
  parts.coach.setGame(review, you, badges, explanations);
  parts.summary.show({ review, you, badges, hasRatings: ratings !== null, hasPlayerRating: playerRating !== null });
  showPlayers(parts.board, shown);
  showEval(parts, shown);
  parts.graph.show(review, place.ply, you ?? null);
}

function showMove(parts: Parts, shown: Shown) {
  const { review, you, place, lines } = shown;
  const { ply } = place;
  const fen = fenAt(review.game, lines, place);
  showPosition(parts.board, review.moves[ply - 1], fen);
  parts.position.fen.value = fen;
  parts.coach.select(ply);
  showEval(parts, shown);
  parts.moveList.select(ply);
  parts.graph.show(review, ply, you ?? null);
  parts.controls.update(isSamePlace(place, START), isSamePlace(place, stepFrom(review.game, lines, place, 'next')));
}

function showReview(parts: Parts, shown: Shown) {
  const { review, you } = shown;
  parts.board.setOrientation(sideUp(you));
  parts.moveList.render(review.moves);
  parts.position.pgn.value = movesText(review);
  showPlayer(parts, shown);
  showMove(parts, shown);
}

/** `onSide` must answer with `setPlayerRating`: the rating to use depends on the side, and that shows both. */
export function createGameView(onSide: (you: Color | null) => void): GameView {
  let shown: Shown | null = null;
  const parts = createParts({
    onPick: ply => select({ ply, line: null }),
    onStep: step,
    onSide(you) {
      if (shown) shown = { ...shown, you };
      parts.board.setOrientation(sideUp(you));
      onSide(you);
    },
    onEngineToggle: () => { if (shown) showEval(parts, shown); },
  });

  function select(place: Place) {
    if (!shown) return;
    const sound = soundFor(shown.review.moves, shown.place.ply, place.ply);
    shown = { ...shown, place };
    showMove(parts, shown);
    if (sound) playSound(sound);
  }
  function step(to: Step) {
    if (shown) select(stepFrom(shown.review.game, shown.lines, shown.place, to));
  }
  function update(change: Partial<Shown>) {
    if (!shown) return;
    shown = { ...shown, ...change };
    showPlayer(parts, shown);
    parts.coach.refresh();
  }

  return {
    element: parts.element,
    show(review, playerRating) {
      shown = { review, you: review.you, ratings: review.ratings ?? null, playerRating, place: START, lines: [],
        explanations: explainGame(review) };
      showReview(parts, shown);
    },
    setRatings: ratings => update({ ratings }),
    setPlayerRating: playerRating => update({ playerRating }),
    setStatus(text) {
      parts.status.textContent = text ?? '';
      parts.status.hidden = text === null;
    },
    step,
  };
}

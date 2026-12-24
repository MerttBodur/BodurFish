// The finished review: the coach, the board and the analysis column, all driven by the place on the board.
import type { Square } from 'chess.js';
import type { Key } from 'chessground/types';
import { badgeFor, type Badge } from '../../core/badges';
import { explainGame, type Explanation } from '../../core/explain';
import { resultAt } from '../../core/lineReview';
import { fenAt, legalMoves, playAt, stepFrom, type Lines, type Place, type Step } from '../../core/lines';
import { expectedPoints } from '../../core/score';
import type { Color, GameReview, Label, ParsedMove, Score, TurnRating } from '../../core/types';
import { el } from '../loadScreen';
import { createBoard, type BoardHandlers, type BoardView, type PlayerInfo } from './board';
import { createCoachColumn, type CoachHandlers } from './coachCard';
import { createControls } from './controls';
import { createEngineCard, type EvalView } from './engineCard';
import { evalText, evalWords, notation, scoreAt, whitePercent } from './format';
import { createGraph } from './graph';
import { createMoveList, type MoveListHandlers } from './moveList';
import { createMoveSummary } from './moveSummary';
import { playSound, soundFor, soundOf, type Sound } from './sounds';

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

// Line moves have no label.
const moveAt = ({ review, lines }: Shown, { ply, line }: Place): (ParsedMove & { label?: Label }) | undefined =>
  (line === null ? review.moves[ply - 1] : lines.find(l => l.id === line)?.move);

// The sound for going to another place: the move arrived at, or a plain move when going back.
function soundTo(shown: Shown, to: Place): Sound | null {
  const { review, place } = shown;
  if (isSamePlace(place, to)) return null;
  if (to.line === null) return soundFor(review.moves, place.ply, to.ply) ?? 'move';    // null: back from a line to its start
  const move = moveAt(shown, to)!;
  return move.ply < (moveAt(shown, place)?.ply ?? 0) ? 'move' : soundOf(move);
}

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

function showPosition(board: BoardView, shown: Shown) {
  const move = moveAt(shown, shown.place);
  const fen = fenAt(shown.review.game, shown.lines, shown.place);
  const turn = fen.split(' ')[1] === 'w' ? 'white' : 'black';
  board.show(fen, move ? [move.uci.slice(0, 2) as Key, move.uci.slice(2, 4) as Key] : undefined,
    move && /[+#]$/.test(move.san) ? turn : false);
  board.setMovable(legalMoves(fen), turn);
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

interface PartHandlers extends BoardHandlers, Omit<CoachHandlers, 'onArrow'>, MoveListHandlers {
  onStep(step: Step): void;
  onBack(): void;
  onEngineToggle(): void;
}

function createParts(handlers: PartHandlers) {
  const { onPick, onStep, onBack, onEngineToggle } = handlers;
  const board = createBoard(handlers);
  board.element.setAttribute('role', 'group');
  const position = createPositionText();
  const summary = createMoveSummary();
  const coach = createCoachColumn({ ...handlers, onArrow: board.setArrow }, summary.element);
  const engine = createEngineCard(onEngineToggle);
  const moveList = createMoveList(handlers);
  const back = el('button', { type: 'button', className: 'secondary back', hidden: true }, 'Back to game');
  back.addEventListener('click', onBack);
  const graph = createGraph(onPick);
  const status = el('p', { className: 'rating-status', hidden: true });
  const controls = createControls(onStep);
  const element = el('div', { className: 'review-columns' },
    section('Coach', 'review-left', coach.element),
    section('Board', 'review-board', board.element, position.element),
    section('Analysis', 'review-right', engine.element, el('div', { className: 'moves-card' },
      el('div', { className: 'moves-head' }, el('h2', {}, 'Moves'), back), moveList.element, status, graph.element, controls.element)));
  return { element, board, position, coach, summary, engine, moveList, back, graph, status, controls };
}
type Parts = ReturnType<typeof createParts>;

function evalView({ review, lines, place, you = null }: Shown): EvalView {
  const { game, moves } = review;
  const fen = fenAt(game, lines, place);
  if (place.line !== null) {
    const result = resultAt(fen);
    return { fen, score: null, line: [], result, you, isWaiting: result === '*' };
  }
  const line = place.ply === 0 ? moves[0].bestLine : moves[place.ply - 1].lineAfter;
  return { fen, score: scoreAt(review, place.ply), line, result: game.result, you, isWaiting: false };
}

// The engine card and the evaluation bar; both hide the evaluation while the switch is off.
function showEval({ engine, board }: Parts, shown: Shown) {
  const view = evalView(shown);
  engine.show(view);
  if (!engine.isOn()) return board.setEval(50, 'Evaluation: off');
  if (view.isWaiting) return board.setEval(50, 'Evaluation: thinking…');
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
  showPosition(parts.board, shown);
  parts.position.fen.value = fenAt(review.game, lines, place);
  parts.coach.select(place.ply, place.line === null);
  showEval(parts, shown);
  parts.moveList.select(place);
  parts.back.hidden = place.line === null;
  parts.graph.show(review, place.ply, you ?? null);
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

/** Goes to a place, with its sound. */
function goTo(parts: Parts, shown: Shown, place: Place): Shown {
  const sound = soundTo(shown, place);
  const next = { ...shown, place };
  showMove(parts, next);
  if (sound) playSound(sound);
  return next;
}

/** Plays a move of the player's own on the board. */
function playOn(parts: Parts, shown: Shown, uci: string): Shown {
  const played = playAt(shown.review.game, shown.lines, shown.place, uci);
  if (!played) {
    showPosition(parts.board, shown);     // the board has moved the piece already: put it back
    return shown;
  }
  if (played.lines !== shown.lines) parts.moveList.setLines(played.lines, new Map());
  return goTo(parts, { ...shown, lines: played.lines }, played.place);
}

/** `onSide` must answer with `setPlayerRating`: the rating to use depends on the side, and that shows both. */
export function createGameView(onSide: (you: Color | null) => void): GameView {
  let shown: Shown | null = null;
  const change = (next: (now: Shown) => Shown) => { if (shown) shown = next(shown); };
  const select = (place: Place) => change(now => goTo(parts, now, place));
  const step = (to: Step) => change(now => goTo(parts, now, stepFrom(now.review.game, now.lines, now.place, to)));
  const parts = createParts({
    onPick: ply => select({ ply, line: null }),
    onPickLine: select,
    onBack: () => change(now => goTo(parts, now, { ...now.place, line: null })),
    onMove: uci => change(now => playOn(parts, now, uci)),
    onStep: step,
    onSide(you) {
      change(now => ({ ...now, you }));
      parts.board.setOrientation(sideUp(you));
      onSide(you);
    },
    onEngineToggle: () => { if (shown) showEval(parts, shown); },
  });

  const update = (news: Partial<Shown>) => change(now => {
    const next = { ...now, ...news };
    showPlayer(parts, next);
    parts.coach.refresh();
    return next;
  });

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

// The finished review: the coach, the board and the analysis column, all driven by the place on the board.
import type { Square } from 'chess.js';
import type { Key } from 'chessground/types';
import { isAnalysis } from '../../core/analysis';
import { badgeFor, type Badge } from '../../core/badges';
import type { Board } from '../../core/boardGame';
import { coachMoveAt, type Coach } from '../../core/coach';
import { explainAt, explainGame, type Explanation } from '../../core/explain';
import { lineReview, resultAt } from '../../core/lineReview';
import {
  fenAt, isCheck, legalMoves, lineStart, pathTo, playAt, removeFrom, startFenOf, stepFrom, type Lines, type Place, type Step,
} from '../../core/lines';
import { expectedPoints } from '../../core/score';
import type { Color, GameReview, Label, ParsedMove, ReviewedMove, Score, TurnRating } from '../../core/types';
import type { LineAnalyst } from '../../engine/lineAnalyst';
import { el } from '../loadScreen';
import { createBoard, type BoardView, type PlayerInfo } from './board';
import { createCoachColumn, type CoachHandlers } from './coachCard';
import { createControls } from './controls';
import { createEngineCard, type EvalView } from './engineCard';
import { evalText, evalWords, notation, pgnText, scoreAt, whitePercent } from './format';
import { createGraph } from './graph';
import { createLineEngine, scoreOf, type Known, type LineEngine } from './lineEngine';
import { createLineMenu, type LineMenuHandlers } from './lineMenu';
import { createMoveList, type MoveListHandlers } from './moveList';
import { createMoveSummary } from './moveSummary';
import type { BoardHandlers } from './plainBoard';
import { createPositionText } from './positionText';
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
  /** What the engine found out about the lines. */
  readonly known: Known;
  /** One per move, found once per review: the slow part of the comments. */
  readonly explanations: readonly Explanation[];
  /** The line under the move list; null hides it. */
  readonly status: string | null;
}

export interface GameView {
  readonly element: HTMLElement;
  show(review: GameReview, playerRating: number | null): void;
  /** An analysis, as it was left or just opened. */
  showBoard(board: Board): void;
  setRatings(ratings: readonly TurnRating[]): void;
  setPlayerRating(rating: number | null): void;
  /** A quiet line under the move list; null hides it. */
  setStatus(text: string | null): void;
  step(step: Step): void;
  /** Ends the analysis of the player's own lines. */
  stop(): void;
}

const RESULT_PERCENT: Record<string, number> = { '1-0': 100, '0-1': 0 };
const barPercent = (s: Score | null, result: string) =>
  (s ? whitePercent(expectedPoints(s)) : RESULT_PERCENT[result] ?? 50);

const ENGINE_STOPPED = 'The engine stopped, so your moves have no evaluation.';

const START: Place = { ply: 0, line: null };
const isSamePlace = (a: Place, b: Place) => a.ply === b.ply && a.line === b.line;

/** What the line engine found out counts here: in a line, and everywhere in an analysis. */
const isLineEngines = ({ review, place }: Shown) => place.line !== null || isAnalysis(review);

// A line move has no label until it is judged.
const moveAt = ({ review, lines, known }: Shown, { ply, line }: Place): (ParsedMove & { label?: Label }) | undefined =>
  (line === null ? review.moves[ply - 1] : known.judged.get(line) ?? lines.find(l => l.id === line)?.move);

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

function showSticker(board: BoardView, shown: Shown) {
  const move = moveAt(shown, shown.place);
  board.setSticker(move ? move.uci.slice(2, 4) as Square : null, move?.label ?? null);
}

function showPosition(board: BoardView, shown: Shown) {
  const move = moveAt(shown, shown.place);
  const fen = fenAt(shown.review.game, shown.lines, shown.place);
  const turn = fen.split(' ')[1] === 'w' ? 'white' : 'black';
  board.show(fen, move ? [move.uci.slice(0, 2) as Key, move.uci.slice(2, 4) as Key] : undefined,
    isCheck(fen) && turn);
  board.setMovable(legalMoves(fen), turn);
  showSticker(board, shown);
  const start = isAnalysis(shown.review) ? 'Board at the start of the analysis' : 'Board at the starting position';
  board.element.setAttribute('aria-label', move ? `Board after ${notation(move)}` : start);
}

function section(label: string, className: string, ...children: HTMLElement[]): HTMLElement {
  const s = el('section', { className }, ...children);
  s.setAttribute('aria-label', label);
  return s;
}

interface PartHandlers extends BoardHandlers, Omit<CoachHandlers, 'onArrow'>, Omit<MoveListHandlers, 'onLineMenu'>, LineMenuHandlers {
  onStep(step: Step): void;
  onBack(): void;
  onEngineToggle(): void;
  onLoadFen(fen: string): void;
  onReview(): void;
}

function createParts(handlers: PartHandlers) {
  const { onPick, onStep, onBack, onEngineToggle, onLoadFen, onReview } = handlers;
  const board = createBoard(handlers);
  board.element.setAttribute('role', 'group');
  const position = createPositionText(onLoadFen);
  const summary = createMoveSummary();
  const coach = createCoachColumn({ ...handlers, onArrow: board.setArrow }, summary.element);
  const engine = createEngineCard(onEngineToggle);
  const lineMenu = createLineMenu(handlers);
  const moveList = createMoveList({ ...handlers, onLineMenu: lineMenu.open });
  const back = el('button', { type: 'button', className: 'secondary back', hidden: true }, 'Back to game');
  back.addEventListener('click', onBack);
  const graph = createGraph(onPick);
  const status = el('p', { className: 'rating-status', hidden: true });
  const controls = createControls(onStep);
  const reviewButton = el('button', { type: 'button', className: 'primary review-line', hidden: true }, 'Review');
  reviewButton.addEventListener('click', onReview);
  const element = el('div', { className: 'review-columns' },
    section('Coach', 'review-left', coach.element),
    section('Board', 'review-board', board.element, position.element),
    section('Analysis', 'review-right', engine.element, el('div', { className: 'moves-card' },
      el('div', { className: 'moves-head' }, el('h2', {}, 'Moves'), back), moveList.element, status, graph.element, controls.element,
      reviewButton, lineMenu.element)));
  return { element, board, position, coach, summary, engine, moveList, lineMenu, back, graph, status, controls, reviewButton };
}
type Parts = ReturnType<typeof createParts>;

function lineEvalView(fen: string, known: Known, you: Color | null): EvalView {
  const result = resultAt(fen);
  const scored = result === '*' ? scoreOf(known, fen) : null;
  const view = { fen, score: scored?.whiteScore ?? null, line: scored?.lines[0].pv ?? [], result, you };
  if (scored || result !== '*') return view;
  return { ...view, missing: known.hasFailed ? 'failed' : 'waiting' };
}

function evalView(shown: Shown): EvalView {
  const { review, lines, place, known, you = null } = shown;
  const { game, moves } = review;
  const fen = fenAt(game, lines, place);
  if (isLineEngines(shown)) return lineEvalView(fen, known, you);
  const line = place.ply === 0 ? moves[0].bestLine : moves[place.ply - 1].lineAfter;
  return { fen, score: scoreAt(review, place.ply), line, result: game.result, you };
}

function showBar(board: BoardView, isOn: boolean, { score, result, you, missing }: EvalView) {
  if (!isOn) return board.setEval(50, 'Evaluation: off');
  // It stays where it was until the first number arrives: going to the middle on every move would flicker.
  if (missing === 'waiting') return board.setEval(null, 'Evaluation: thinking…');
  if (missing === 'failed') return board.setEval(50, 'Evaluation: none');
  board.setEval(barPercent(score, result), `Evaluation: ${evalText(score, result)}, ${evalWords(score, result, you)}`);
}

// The engine card, the evaluation bar and, in a line or an analysis, the arrow of the best next move. The switch hides
// all three; the arrow of a game move is the coach's, and stays.
function showEval({ engine, board }: Parts, shown: Shown) {
  const view = evalView(shown);
  engine.show(view);
  showBar(board, engine.isOn(), view);
  if (isLineEngines(shown)) board.setArrow(engine.isOn() ? view.line[0] ?? null : null);
}

function showStatus({ status }: Parts, shown: Shown): Shown {
  const text = shown.known.hasFailed ? ENGINE_STOPPED : shown.status;
  status.textContent = text ?? '';
  status.hidden = text === null;
  return shown;
}

/** The comment on the line move on the board, and the move itself once it is judged. */
function lineComment({ review, lines, known, you }: Shown, id: number): { comment: Coach; move: ReviewedMove | null } {
  // In an analysis the engine finds the first evaluation too: a mate missed on the first move is told from it.
  const startEval = isAnalysis(review) ? scoreOf(known, startFenOf(review.game))?.whiteScore ?? undefined : review.startEval;
  const own = lineReview({ ...review, startEval }, lines, known.judged, id);
  if (!own) {
    const title = known.hasFailed ? 'No evaluation for this move' : 'Looking at your move';
    return { comment: { tag: notation(lines.find(l => l.id === id)!.move), title, text: '' }, move: null };
  }
  const last = own.moves.length - 1;
  return { comment: coachMoveAt(own, last, explainAt(own, last), you ?? null), move: own.moves[last] };
}

function showLineComment({ coach }: Parts, shown: Shown) {
  if (shown.place.line === null) return;
  const { comment, move } = lineComment(shown, shown.place.line);
  coach.showLine(comment, move);
}

// Who was winning needs a game.
function showGraph({ graph }: Parts, { review, place, you }: Shown) {
  graph.element.hidden = isAnalysis(review);
  if (!isAnalysis(review)) graph.show(review, place.ply, you ?? null);
}

// Everything that depends on the player: their side, their rating and the move ratings.
function showPlayer(parts: Parts, shown: Shown) {
  const { review, you, explanations, ratings, playerRating } = shown;
  const badges = badgesOf(shown);
  parts.moveList.setBadges(badges);
  parts.coach.setGame(review, you, badges, explanations);
  parts.summary.show({ review, you, badges, hasRatings: ratings !== null, hasPlayerRating: playerRating !== null });
  showPlayers(parts.board, shown);
  showEval(parts, shown);
  showGraph(parts, shown);
}

/** What can be done from here: the step buttons, and `Review` on an analysis with moves. */
function showSteps({ controls, reviewButton }: Parts, { review, lines, place }: Shown) {
  controls.update(isSamePlace(place, START), isSamePlace(place, stepFrom(review.game, lines, place, 'next')));
  reviewButton.disabled = lines.length === 0;
}

/** A review shows its whole game; an analysis the moves up to the position on the board. */
function pgnOf({ review, lines, place }: Shown): string {
  if (!isAnalysis(review)) return `${pgnText(review.moves)} ${review.game.result}`;
  return place.line === null ? '' : pgnText(pathTo(lines, place.line).map(l => l.move));
}

function showMove(parts: Parts, shown: Shown) {
  const { review, place, lines } = shown;
  showPosition(parts.board, shown);
  parts.position.show(fenAt(review.game, lines, place), pgnOf(shown));
  parts.coach.select(place.ply, place.line === null);
  showLineComment(parts, shown);
  showEval(parts, shown);
  parts.moveList.select(place);
  parts.back.hidden = place.line === null || isAnalysis(review);
  showGraph(parts, shown);
  showSteps(parts, shown);
  showStatus(parts, shown);
}

// News from the engine, with the position left as it is: the player may be holding a piece.
function showKnown(parts: Parts, old: Shown, known: Known): Shown {
  const shown = { ...old, known };
  const hasNewMarks = known.judged !== old.known.judged;
  showEval(parts, shown);
  if (hasNewMarks) {
    parts.moveList.setLines(shown.lines, known.judged);
    showSticker(parts.board, shown);
  }
  if (hasNewMarks || known.hasFailed !== old.known.hasFailed) {
    showLineComment(parts, shown);
    showStatus(parts, shown);
  }
  return shown;
}

function showReview(parts: Parts, shown: Shown) {
  const { review, you } = shown;
  parts.lineMenu.close();
  parts.board.setOrientation(sideUp(you));
  parts.moveList.render(review.moves);
  if (shown.lines.length > 0) parts.moveList.setLines(shown.lines, shown.known.judged);
  parts.position.setEditable(isAnalysis(review));
  parts.reviewButton.hidden = !isAnalysis(review);
  if (isAnalysis(review)) parts.board.setEval(50, 'Evaluation: thinking…');     // not where the last review left it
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
function playOn(parts: Parts, lineEngine: LineEngine, shown: Shown, uci: string): Shown {
  const played = playAt(shown.review.game, shown.lines, shown.place, uci);
  if (!played) {
    showPosition(parts.board, shown);     // the board has moved the piece already: put it back
    return shown;
  }
  const { lines, place } = played;
  const known = lineEngine.follow(shown.review, lines, place, place.line !== null);
  if (lines !== shown.lines) parts.moveList.setLines(lines, known.judged);
  return goTo(parts, { ...shown, lines, known }, place);
}

/** Takes out a line move and all that follows it. The board changes only when it shows one of them. */
function removeOn(parts: Parts, lineEngine: LineEngine, shown: Shown, id: number): Shown {
  const { lines, place } = removeFrom(shown.lines, shown.place, id);
  const next = { ...shown, lines, place, known: lineEngine.follow(shown.review, lines, place, false) };
  parts.moveList.setLines(lines, next.known.judged);
  if (isSamePlace(place, shown.place)) showSteps(parts, next);
  else showMove(parts, next);
  return next;
}

export interface GameViewHandlers {
  /** Must answer with `setPlayerRating`: the rating to use depends on the side, and that shows both. */
  onSide(you: Color | null): void;
  /** Another position for the analysis on screen. */
  onLoadFen(fen: string): void;
  /** `Review` on an analysis with moves. */
  onReview(board: Board): void;
}

export function createGameView({ onSide, onLoadFen, onReview }: GameViewHandlers, analyst: LineAnalyst): GameView {
  let shown: Shown | null = null;
  const change = (next: (now: Shown) => Shown) => { if (shown) shown = next(shown); };
  const lineEngine = createLineEngine(analyst, known => change(now => showKnown(parts, now, known)));
  const go = (toPlace: (now: Shown) => Place) => change(now => {
    const place = toPlace(now);
    return goTo(parts, { ...now, known: lineEngine.follow(now.review, now.lines, place, false) }, place);
  });
  const select = (place: Place) => go(() => place);
  const step = (to: Step) => go(now => stepFrom(now.review.game, now.lines, now.place, to));
  const parts = createParts({
    onPick: ply => select({ ply, line: null }),
    onPickLine: select,
    onBack: () => go(now => ({ ...now.place, line: null })),
    onMove: uci => change(now => playOn(parts, lineEngine, now, uci)),
    onDeleteMove: id => change(now => removeOn(parts, lineEngine, now, id)),
    onDeletePath: id => change(now => removeOn(parts, lineEngine, now, lineStart(now.lines, id))),
    onStep: step,
    onSide(you) {
      change(now => ({ ...now, you }));
      parts.board.setOrientation(sideUp(you));
      onSide(you);
    },
    onEngineToggle: () => { if (shown) showEval(parts, shown); },
    onLoadFen,
    onReview() {
      if (shown) onReview({ review: shown.review, lines: shown.lines, place: shown.place });
    },
  });

  const update = (news: Partial<Shown>) => change(now => {
    const next = { ...now, ...news };
    showPlayer(parts, next);
    if (next.place.line === null) parts.coach.refresh();
    else showLineComment(parts, next);      // it names the sides
    return next;
  });

  function open({ review, lines, place }: Board, playerRating: number | null) {
    const nothing = lineEngine.reset();
    const known = isAnalysis(review) ? lineEngine.follow(review, lines, place, false) : nothing;
    shown = { review, you: review.you, ratings: review.ratings ?? null, playerRating, place, lines,
      known, explanations: explainGame(review), status: null };
    showReview(parts, shown);
  }

  return {
    element: parts.element,
    show: (review, playerRating) => open({ review, lines: [], place: START }, playerRating),
    showBoard: board => open(board, null),
    setRatings: ratings => update({ ratings }),
    setPlayerRating: playerRating => update({ playerRating }),
    setStatus: status => change(now => showStatus(parts, { ...now, status })),
    step,
    stop: lineEngine.stop,
  };
}

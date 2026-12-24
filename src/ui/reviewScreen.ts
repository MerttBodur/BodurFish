import type { Square } from 'chess.js';
import type { Key } from 'chessground/types';
import { badgeFor, badgeText, type Badge } from '../core/badges';
import { expectedPoints } from '../core/score';
import type { Color, GameReview, Label, ParsedGame, ReviewedMove, Score, TurnRating } from '../core/types';
import { el, svg } from './loadScreen';
import { createBoard, type BoardView, type PlayerInfo } from './review/board';
import { createEngineCard } from './review/engineCard';
import { betterMove, evalText, evalWords, scoreAt, whitePercent } from './review/format';
import { createGraph } from './review/graph';
import { createMoveList } from './review/moveList';

const SYMBOLS: Record<Label, string> = {
  Book: '📖', Brilliant: '!!', Great: '!', Best: '★', Excellent: '👍',
  Good: '✓', Miss: '✗', Inaccuracy: '?!', Mistake: '?', Blunder: '??',
};
const BADGE_SYMBOLS: Record<Badge['kind'], string> = { Heroic: '⚔', Growth: '🌱' };

export interface ReviewScreen {
  readonly element: HTMLElement;
  showProgress(game: ParsedGame): void;
  setProgress(done: number, total: number): void;
  showReview(review: GameReview, playerRating: number | null): void;
  setRatingProgress(done: number, total: number): void;
  showRatings(ratings: TurnRating[]): void;
  showRatingError(message: string): void;
  onSideChange(cb: (you: Color | null) => void): void;
  /** Replaces the rating used for Growth badges, e.g. once the side is known. */
  setPlayerRating(rating: number | null): void;
}

const notation = (m: ReviewedMove) => `${Math.ceil(m.ply / 2)}${m.color === 'w' ? '.' : '...'} ${m.san}`;
const labelTag = (label: Label) =>
  el('span', { className: `label label-${label.toLowerCase()}` }, `${SYMBOLS[label]} ${label}`);
const badgeTag = (b: Badge) =>
  el('span', { className: `badge badge-${b.kind.toLowerCase()}` }, `${BADGE_SYMBOLS[b.kind]} ${badgeText(b)}`);

const RESULT_PERCENT: Record<string, number> = { '1-0': 100, '0-1': 0 };
const barPercent = (s: Score | null, result: string) =>
  (s ? whitePercent(expectedPoints(s)) : RESULT_PERCENT[result] ?? 50);

const movesText = (r: GameReview) =>
  [...r.moves.map(m => (m.color === 'w' ? `${Math.ceil(m.ply / 2)}. ${m.san}` : m.san)), r.game.result].join(' ');

function section(label: string, className: string, ...children: HTMLElement[]): HTMLElement {
  const s = el('section', { className }, ...children);
  s.setAttribute('aria-label', label);
  return s;
}

function createProgress() {
  const title = el('h2', {});
  const bar = el('progress', { max: 1, value: 0 });
  const text = el('p', { className: 'progress-text' });
  return {
    element: el('div', { className: 'analysis card' }, title, bar, text),
    start(game: ParsedGame) {
      title.textContent = `${game.white} vs ${game.black}`;
      bar.value = 0;
      text.textContent = 'Starting the engine…';
    },
    set(done: number, total: number) {
      bar.max = total;
      bar.value = done;
      text.textContent = `Reviewing positions: ${done} of ${total}`;
    },
  };
}

function createPositionText() {
  const fen = el('input', { id: 'review-fen', readOnly: true });
  const pgn = el('input', { id: 'review-pgn', readOnly: true });
  const element = el('div', { className: 'position-text' },
    el('label', { htmlFor: 'review-fen' }, 'FEN'), fen, el('label', { htmlFor: 'review-pgn' }, 'PGN'), pgn);
  return { element, fen, pgn };
}

// Where each step goes from the current ply; select() keeps it inside the game.
const STEPS = {
  first: () => 0,
  previous: (ply: number) => ply - 1,
  next: (ply: number) => ply + 1,
  last: () => Infinity,
};
type Step = keyof typeof STEPS;
const KEYS: Record<string, Step> = { ArrowLeft: 'previous', ArrowRight: 'next', Home: 'first', End: 'last' };

function iconButton(name: string, path: string, onClick: () => void): HTMLButtonElement {
  const icon = svg('svg', { width: '24', height: '24', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, svg('path', { d: path }));
  const button = el('button', { type: 'button' }, icon);
  button.setAttribute('aria-label', name);
  button.addEventListener('click', onClick);
  return button;
}

function createControls(onStep: (step: Step) => void, onFlip: () => void) {
  const first = iconButton('First move', 'M18 5L11 12L18 19M6 5V19', () => onStep('first'));
  const previous = iconButton('Previous move', 'M15 5L8 12L15 19', () => onStep('previous'));
  const next = iconButton('Next move', 'M9 5L16 12L9 19', () => onStep('next'));
  const last = iconButton('Last move', 'M6 5L13 12L6 19M18 5V19', () => onStep('last'));
  const flip = iconButton('Flip board', 'M8 20V4M4 8L8 4L12 8M16 4V20M12 16L16 20L20 16', onFlip);
  next.className = 'next';
  const element = el('div', { className: 'controls' }, first, previous, next, last, flip);
  element.setAttribute('role', 'group');
  element.setAttribute('aria-label', 'Step through the game');
  return {
    element,
    update(ply: number, count: number) {
      first.disabled = previous.disabled = ply === 0;
      next.disabled = last.disabled = ply === count;
    },
  };
}

function playerInfo(r: GameReview, side: Color, you: Color | null): PlayerInfo {
  return { name: side === 'w' ? r.game.white : r.game.black, you: side === you, accuracy: r.accuracy[side],
    color: side === 'w' ? 'white' : 'black' };
}

// Names in the order the board is turned: White at the bottom unless flipped.
function showPlayers(board: BoardView, r: GameReview, you: Color | null) {
  const white = playerInfo(r, 'w', you);
  const black = playerInfo(r, 'b', you);
  if (board.orientation() === 'white') board.setPlayers(black, white);
  else board.setPlayers(white, black);
}

function showPosition(board: BoardView, move: ReviewedMove | undefined, fen: string) {
  const turn = fen.split(' ')[1] === 'w' ? 'white' : 'black';
  board.show(fen, move ? [move.uci.slice(0, 2) as Key, move.uci.slice(2, 4) as Key] : undefined,
    move && /[+#]$/.test(move.san) ? turn : false);
  board.setSticker(move ? move.uci.slice(2, 4) as Square : null, move?.label ?? null);
  board.setArrow(betterMove(move));
  board.element.setAttribute('aria-label', move ? `Board after ${notation(move)}` : 'Board at the starting position');
}

function selectedText(move: ReviewedMove | undefined, badge: Badge | null): HTMLElement[] {
  const text = move ? `Selected: ${notation(move)}` : 'Selected: Starting position';
  const line = el('p', {}, el('span', {}, text),
    ...(move ? [' ', labelTag(move.label)] : []), ...(badge ? [' ', badgeTag(badge)] : []));
  return move && betterMove(move) ? [line, el('p', { className: 'best' }, `Best was ${move.bestSan}.`)] : [line];
}

export function createReviewScreen(onNewGame: () => void): ReviewScreen {
  let review: GameReview | null = null;
  let ratings: readonly TurnRating[] | null = null;
  let ratingsFailed = false;
  let you: Color | null = null;
  let playerRating: number | null = null;
  let sideChanged: (you: Color | null) => void = () => {};
  let ply = 0;

  const opening = el('p', { className: 'opening' });
  const newGame = el('button', { type: 'button', className: 'secondary' }, 'New game');
  newGame.addEventListener('click', onNewGame);
  const analysis = createProgress();

  const board = createBoard();
  board.element.setAttribute('role', 'group');
  const position = createPositionText();
  const selected = el('div', { className: 'selected' });
  selected.setAttribute('aria-live', 'polite');
  const sideChoice = el('fieldset', { className: 'side-choice' });
  const sideHint = el('p', { className: 'quiet side-hint' }, 'Choose your side to see badges.');

  const engine = createEngineCard(showEval);
  const moveList = createMoveList(select);
  const graph = createGraph(select);
  const ratingStatus = el('p', { className: 'rating-status', hidden: true });
  const controls = createControls(step => select(STEPS[step](ply)), () => board.flip());
  const result = el('div', { className: 'review-columns' },
    section('Coach', 'review-left', el('div', { className: 'card' }, sideChoice, sideHint, selected)),
    section('Board', 'review-board', board.element, position.element),
    section('Analysis', 'review-right', engine.element, el('div', { className: 'moves-card' },
      el('h2', {}, 'Moves'), moveList.element, ratingStatus, graph.element, controls.element)));
  const element = el('section', { className: 'review-screen' },
    el('div', { className: 'review-head' }, opening, newGame), analysis.element, result);

  // Badges only on the player's own moves; badgeFor leaves out Book moves.
  function badgeAt(i: number): Badge | null {
    const move = review?.moves[i];
    const turn = ratings?.[i];
    if (!move || !turn || move.color !== you) return null;
    return badgeFor(move, turn, playerRating);
  }

  function showBadges() {
    if (!review) return;
    moveList.setBadges(review.moves.map((_, i) => badgeAt(i)));
    showSelected();
  }

  function showSelected() {
    selected.replaceChildren(...selectedText(review?.moves[ply - 1], badgeAt(ply - 1)));
  }

  function showSideHint() {
    sideHint.hidden = you !== null || ratingsFailed;
  }

  function changeSide(side: Color | null) {
    if (!review) return;
    you = side;
    showSideHint();
    showBadges();
    showPlayers(board, review, you);
    showEval();
    graph.show(review, ply, you);
    sideChanged(you);
  }

  function showSideChoice(game: ParsedGame) {
    const option = (value: Color | null, text: string) => {
      const input = el('input', { type: 'radio', name: 'you', checked: value === you });
      input.addEventListener('change', () => { if (input.checked) changeSide(value); });
      return el('label', {}, input, el('span', {}, text));
    };
    sideChoice.replaceChildren(el('legend', {}, 'Your side:'),
      option('w', game.white), option('b', game.black), option(null, 'Neither'));
    showSideHint();
  }

  // The engine card and the evaluation bar; both hide the evaluation while the switch is off.
  function showEval() {
    if (!review) return;
    engine.show(review, ply, you);
    if (!engine.isOn()) return board.setEval(50, 'Evaluation: off');
    const s = scoreAt(review, ply);
    const { result } = review.game;
    board.setEval(barPercent(s, result), `Evaluation: ${evalText(s, result)}, ${evalWords(s, result, you)}`);
  }

  function select(next: number) {
    if (!review) return;
    const { moves } = review;
    ply = Math.max(0, Math.min(moves.length, next));
    const move = moves[ply - 1];
    const fen = move ? move.fenAfter : moves[0].fenBefore;
    showPosition(board, move, fen);
    position.fen.value = fen;
    showEval();
    moveList.select(ply);
    graph.show(review, ply, you);
    controls.update(ply, moves.length);
    showSelected();
  }

  document.addEventListener('keydown', e => {
    const target = e.target as HTMLElement;
    if (element.hidden || result.hidden || !review || e.altKey || e.ctrlKey || e.metaKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || !(e.key in KEYS)) return;
    e.preventDefault();
    select(STEPS[KEYS[e.key]](ply));
  });

  return {
    element,
    showProgress(game) {
      review = null;
      opening.textContent = '';
      analysis.start(game);
      analysis.element.hidden = false;
      result.hidden = true;
    },
    setProgress: analysis.set,
    setPlayerRating(rating) {
      playerRating = rating;
      showBadges();
    },
    showReview(r, rating) {
      review = r;
      ratings = r.ratings ?? null;
      ratingsFailed = false;
      you = r.you ?? null;
      playerRating = rating;
      opening.textContent = r.opening ? `${r.opening.eco} ${r.opening.name}` : 'Unknown opening';
      analysis.element.hidden = true;
      result.hidden = false;
      ratingStatus.hidden = true;
      showSideChoice(r.game);
      moveList.render(r.moves);
      if (board.orientation() === 'black') board.flip();
      showPlayers(board, r, you);
      position.pgn.value = movesText(r);
      select(0);
      showBadges();
    },
    setRatingProgress(done, total) {
      ratingStatus.textContent = `Finding Growth moves… ${done} of ${total}`;
      ratingStatus.hidden = false;
    },
    showRatings(list) {
      ratings = list;
      ratingStatus.hidden = true;
      showBadges();
    },
    // Without ratings there are no badges, but the side still matters for the graph and the names.
    showRatingError(message) {
      ratingsFailed = true;
      ratingStatus.textContent = message;
      ratingStatus.hidden = false;
      showSideHint();
    },
    onSideChange(cb) { sideChanged = cb; },
  };
}

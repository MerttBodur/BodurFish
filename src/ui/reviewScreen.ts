import type { Square } from 'chess.js';
import type { Key } from 'chessground/types';
import { badgeFor, badgeText, type Badge } from '../core/badges';
import { formatRating } from '../core/moveRating';
import { expectedPoints } from '../core/score';
import type { Color, GameReview, Label, MoveRating, ParsedGame, ReviewedMove, Score, TurnRating } from '../core/types';
import { el } from './loadScreen';
import { createBoard, type PlayerInfo } from './review/board';
import { evalText, evalWords, whitePercent } from './review/format';

const SYMBOLS: Record<Label, string> = {
  Book: '📖', Brilliant: '!!', Great: '!', Best: '★', Excellent: '👍',
  Good: '✓', Miss: '✗', Inaccuracy: '?!', Mistake: '?', Blunder: '??',
};
const SHOWS_BEST: ReadonlySet<Label> = new Set<Label>(['Good', 'Miss', 'Inaccuracy', 'Mistake', 'Blunder']);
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
const ratingTag = (r: MoveRating) => el('span', { className: 'move-rating' }, formatRating(r));

function ratingSentence(r: MoveRating): string {
  const shown = formatRating(r);
  if (shown === '2900+') return 'Move rating 2900+: a super GM would probably miss it.';
  if (shown === '2600+') return 'Move rating 2600+: very hard, but a super GM would probably find it.';
  if (shown.startsWith('≤')) return `Move rating ${shown.slice(1)} or less: almost every player finds a good move here.`;
  return `Move rating ${shown}: about half of players rated ${shown} find a good move here.`;
}

function playerInfo(r: GameReview, side: Color, you: Color | null): PlayerInfo {
  return { name: side === 'w' ? r.game.white : r.game.black, you: side === you, accuracy: r.accuracy[side],
    color: side === 'w' ? 'white' : 'black' };
}

// The evaluation after `ply` plies, from White's view; null when the game is over there.
const scoreAt = (r: GameReview, ply: number): Score | null => (ply === 0 ? r.startEval ?? null : r.moves[ply - 1].evalAfter);
const RESULT_PERCENT: Record<string, number> = { '1-0': 100, '0-1': 0 };
const barPercent = (s: Score | null, result: string) =>
  (s ? whitePercent(expectedPoints(s)) : RESULT_PERCENT[result] ?? 50);

const movesText = (r: GameReview) =>
  [...r.moves.map(m => (m.color === 'w' ? `${Math.ceil(m.ply / 2)}. ${m.san}` : m.san)), r.game.result].join(' ');

// The engine's best move from the position after `ply`, when the game went another way.
function arrowAt(r: GameReview, ply: number): string | null {
  const next = r.moves[ply];
  const best = next?.bestLine[0];
  return best && best !== next.uci ? best : null;
}

function section(label: string, className: string, ...children: HTMLElement[]): HTMLElement {
  const s = el('section', { className }, ...children);
  s.setAttribute('aria-label', label);
  return s;
}

// Keeps the selected move visible inside the scrolling move list without scrolling the page.
function keepVisible(list: HTMLElement, item: HTMLElement) {
  if (item.offsetTop < list.scrollTop) list.scrollTop = item.offsetTop;
  else if (item.offsetTop + item.offsetHeight > list.scrollTop + list.clientHeight) {
    list.scrollTop = item.offsetTop + item.offsetHeight - list.clientHeight;
  }
}

export function createReviewScreen(onNewGame: () => void): ReviewScreen {
  const opening = el('p', { className: 'opening' });
  const progressTitle = el('h2', {});
  const progress = el('progress', { max: 1, value: 0 });
  const progressText = el('p', { className: 'progress-text' }, 'Starting the engine…');
  const analysis = el('div', { className: 'analysis card' }, progressTitle, progress, progressText);

  const board = createBoard();
  board.element.setAttribute('role', 'group');
  const fen = el('input', { id: 'review-fen', readOnly: true });
  const pgn = el('input', { id: 'review-pgn', readOnly: true });
  const positionText = el('div', { className: 'position-text' },
    el('label', { htmlFor: 'review-fen' }, 'FEN'), fen, el('label', { htmlFor: 'review-pgn' }, 'PGN'), pgn);
  const moveList = el('div', { className: 'move-list' });
  const selected = el('div', { className: 'selected' });
  selected.setAttribute('aria-live', 'polite');
  const buttons = {
    first: el('button', { type: 'button' }, 'First'),
    back: el('button', { type: 'button' }, 'Back'),
    next: el('button', { type: 'button' }, 'Next'),
    last: el('button', { type: 'button' }, 'Last'),
    flip: el('button', { type: 'button' }, 'Flip board'),
  };
  const newGame = el('button', { type: 'button', className: 'secondary' }, 'New game');
  const controls = el('div', { className: 'controls' }, ...Object.values(buttons));

  const sideChoice = el('fieldset', { className: 'side-choice' });
  const sideHint = el('p', { className: 'quiet side-hint' }, 'Choose your side to see badges.');
  const ratingProgress = el('p', { className: 'progress-text rating-progress', hidden: true });
  const ratingError = el('p', { className: 'notice rating-error', hidden: true });
  const scaleNote = el('p', { className: 'quiet scale-note', hidden: true },
    'Move ratings use the Lichess blitz scale. Slow games may look slightly harder than they were.');
  const result = el('div', { className: 'review-columns' },
    section('Coach', 'review-left', el('div', { className: 'card' }, sideChoice, sideHint, selected)),
    section('Board', 'review-board', board.element, positionText),
    section('Analysis', 'review-right',
      el('div', { className: 'card' }, ratingProgress, ratingError, moveList, scaleNote, controls)));
  const element = el('section', { className: 'review-screen' },
    el('div', { className: 'review-head' }, opening, newGame), analysis, result);

  let review: GameReview | null = null;
  let ratings: readonly TurnRating[] | null = null;
  let you: Color | null = null;
  let playerRating: number | null = null;
  let sideChanged: (you: Color | null) => void = () => {};
  let ply = 0;
  let moveButtons: HTMLButtonElement[] = [];
  let moveExtras: HTMLElement[] = [];

  // Badges only on the player's own moves; badgeFor leaves out Book moves.
  function badgeAt(i: number): Badge | null {
    const move = review?.moves[i];
    const turn = ratings?.[i];
    if (!move || !turn || move.color !== you) return null;
    return badgeFor(move, turn, playerRating);
  }

  function decorateMoves() {
    moveExtras.forEach((slot, i) => {
      const turn = ratings?.[i];
      const badge = badgeAt(i);
      slot.replaceChildren(...(turn ? [ratingTag(turn.rating)] : []), ...(badge ? [badgeTag(badge)] : []));
    });
  }

  function showSelected() {
    const move = review?.moves[ply - 1];
    const text = move ? `Selected: ${notation(move)}` : 'Selected: Starting position';
    const badge = badgeAt(ply - 1);
    selected.replaceChildren(el('p', {}, el('span', {}, text),
      ...(move ? [' ', labelTag(move.label)] : []), ...(badge ? [' ', badgeTag(badge)] : [])));
    const turn = ratings?.[ply - 1];
    if (turn) selected.append(el('p', { className: 'rating-sentence' }, ratingSentence(turn.rating)));
    if (move && SHOWS_BEST.has(move.label)) selected.append(el('p', { className: 'best' }, `Best was ${move.bestSan}.`));
  }

  function showSideChoice(game: ParsedGame) {
    const option = (value: Color | null, text: string) => {
      const input = el('input', { type: 'radio', name: 'you', checked: value === you });
      input.addEventListener('change', () => {
        if (!input.checked || !review) return;
        you = value;
        sideHint.hidden = you !== null;
        decorateMoves();
        showSelected();
        showPlayers();
        showEval();
        sideChanged(you);
      });
      return el('label', {}, input, el('span', {}, text));
    };
    sideChoice.replaceChildren(el('legend', {}, 'Your side:'),
      option('w', game.white), option('b', game.black), option(null, 'Neither'));
    sideChoice.hidden = false;
    sideHint.hidden = you !== null;
  }

  // Names in the order the board is turned: White at the bottom unless flipped.
  function showPlayers() {
    if (!review) return;
    const white = playerInfo(review, 'w', you);
    const black = playerInfo(review, 'b', you);
    if (board.orientation() === 'white') board.setPlayers(black, white);
    else board.setPlayers(white, black);
  }

  function showEval() {
    if (!review) return;
    const s = scoreAt(review, ply);
    const result = review.game.result;
    board.setEval(barPercent(s, result), `Evaluation: ${evalText(s, result)}, ${evalWords(s, result, you)}`);
  }

  function showBoard(r: GameReview) {
    const move = r.moves[ply - 1];
    const position = move ? move.fenAfter : r.moves[0].fenBefore;
    const turn = position.split(' ')[1] === 'w' ? 'white' : 'black';
    board.show(position, move ? [move.uci.slice(0, 2) as Key, move.uci.slice(2, 4) as Key] : undefined,
      move && /[+#]$/.test(move.san) ? turn : false);
    board.setSticker(move ? move.uci.slice(2, 4) as Square : null, move?.label ?? null);
    board.setArrow(arrowAt(r, ply));
    board.element.setAttribute('aria-label', move ? `Board after ${notation(move)}` : 'Board at the starting position');
    fen.value = position;
    showEval();
  }

  function select(next: number) {
    if (!review) return;
    ply = Math.max(0, Math.min(review.moves.length, next));
    const move = review.moves[ply - 1];
    showBoard(review);
    moveButtons.forEach((b, i) => b.setAttribute('aria-current', String(i === ply - 1)));
    if (move) keepVisible(moveList, moveButtons[ply - 1]);
    showSelected();

    buttons.first.disabled = buttons.back.disabled = ply === 0;
    buttons.next.disabled = buttons.last.disabled = ply === review.moves.length;
  }

  function renderMoves(moves: ReviewedMove[]) {
    moveExtras = moves.map(() => el('span', { className: 'move-extras' }));
    moveButtons = moves.map((m, i) => {
      const b = el('button', { type: 'button', className: 'move' },
        el('span', { className: 'san' }, m.san), labelTag(m.label), moveExtras[i]);
      b.dataset.ply = String(m.ply);
      b.addEventListener('click', () => select(m.ply));
      return b;
    });
    const rows: HTMLElement[] = [];
    for (let i = 0; i < moveButtons.length; i += 2) {
      rows.push(el('div', { className: 'move-row' },
        el('span', { className: 'move-number' }, `${i / 2 + 1}.`), moveButtons[i], moveButtons[i + 1] ?? el('span', {})));
    }
    moveList.replaceChildren(...rows);
  }

  buttons.first.addEventListener('click', () => select(0));
  buttons.back.addEventListener('click', () => select(ply - 1));
  buttons.next.addEventListener('click', () => select(ply + 1));
  buttons.last.addEventListener('click', () => select(Infinity));
  buttons.flip.addEventListener('click', () => board.flip());
  newGame.addEventListener('click', onNewGame);

  const KEYS: Record<string, () => number> = {
    ArrowLeft: () => ply - 1, ArrowRight: () => ply + 1, Home: () => 0, End: () => Infinity,
  };
  document.addEventListener('keydown', e => {
    const target = e.target as HTMLElement;
    if (element.hidden || result.hidden || !review || e.altKey || e.ctrlKey || e.metaKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || !(e.key in KEYS)) return;
    e.preventDefault();
    select(KEYS[e.key]());
  });

  return {
    element,
    showProgress(game) {
      review = null;
      progressTitle.textContent = `${game.white} vs ${game.black}`;
      opening.textContent = '';
      progress.value = 0;
      progressText.textContent = 'Starting the engine…';
      analysis.hidden = false;
      result.hidden = true;
    },
    setProgress(done, total) {
      progress.max = total;
      progress.value = done;
      progressText.textContent = `Reviewing positions: ${done} of ${total}`;
    },
    setPlayerRating(rating) {
      playerRating = rating;
      decorateMoves();
      showSelected();
    },
    showReview(r, rating) {
      review = r;
      ratings = r.ratings ?? null;
      you = r.you ?? null;
      playerRating = rating;
      opening.textContent = r.opening ? `${r.opening.eco} ${r.opening.name}` : 'Unknown opening';
      analysis.hidden = true;
      result.hidden = false;
      ratingProgress.hidden = ratingError.hidden = true;
      scaleNote.hidden = ratings === null;
      showSideChoice(r.game);
      renderMoves(r.moves);
      decorateMoves();
      if (board.orientation() === 'black') board.flip();
      showPlayers();
      pgn.value = movesText(r);
      select(0);
    },
    setRatingProgress(done, total) {
      ratingProgress.textContent = `Finding move ratings… ${done} of ${total}`;
      ratingProgress.hidden = false;
    },
    showRatings(list) {
      ratings = list;
      ratingProgress.hidden = true;
      scaleNote.hidden = false;
      decorateMoves();
      showSelected();
    },
    showRatingError(message) {
      ratingError.textContent = message;
      ratingError.hidden = false;
      ratingProgress.hidden = sideChoice.hidden = sideHint.hidden = true;
    },
    onSideChange(cb) { sideChanged = cb; },
  };
}

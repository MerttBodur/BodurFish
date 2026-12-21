import { Chessground } from 'chessground';
import type { Api } from 'chessground/api';
import type { Key } from 'chessground/types';
import 'chessground/assets/chessground.base.css';
import 'chessground/assets/chessground.brown.css';
import 'chessground/assets/chessground.cburnett.css';
import type { GameReview, Label, ParsedGame, ReviewedMove } from '../core/types';
import { el } from './loadScreen';

const SYMBOLS: Record<Label, string> = {
  Book: '📖', Brilliant: '!!', Great: '!', Best: '★', Excellent: '👍',
  Good: '✓', Miss: '✗', Inaccuracy: '?!', Mistake: '?', Blunder: '??',
};
const SHOWS_BEST: ReadonlySet<Label> = new Set<Label>(['Good', 'Miss', 'Inaccuracy', 'Mistake', 'Blunder']);

export interface ReviewScreen {
  readonly element: HTMLElement;
  showProgress(game: ParsedGame): void;
  setProgress(done: number, total: number): void;
  showReview(review: GameReview): void;
}

const notation = (m: ReviewedMove) => `${Math.ceil(m.ply / 2)}${m.color === 'w' ? '.' : '...'} ${m.san}`;
const percent = (a: number | null) => (a === null ? '–' : `${Math.round(a)}%`);
const labelTag = (label: Label) =>
  el('span', { className: `label label-${label.toLowerCase()}` }, `${SYMBOLS[label]} ${label}`);

function playerLine(game: ParsedGame, accuracy?: GameReview['accuracy']): HTMLElement[] {
  const side = (name: string, acc: number | null | undefined) => el('span', { className: 'side' },
    el('span', { className: 'name' }, name),
    ...(acc === undefined ? [] : [el('span', { className: 'accuracy' }, percent(acc))]));
  return [side(game.white, accuracy?.w), el('span', { className: 'vs' }, 'vs'), side(game.black, accuracy?.b)];
}

// Keeps the selected move visible inside the scrolling move list without scrolling the page.
function keepVisible(list: HTMLElement, item: HTMLElement) {
  if (item.offsetTop < list.scrollTop) list.scrollTop = item.offsetTop;
  else if (item.offsetTop + item.offsetHeight > list.scrollTop + list.clientHeight) {
    list.scrollTop = item.offsetTop + item.offsetHeight - list.clientHeight;
  }
}

export function createReviewScreen(onNewGame: () => void): ReviewScreen {
  const players = el('h2', { className: 'players' });
  const opening = el('p', { className: 'opening' });
  const progress = el('progress', { max: 1, value: 0 });
  const progressText = el('p', { className: 'progress-text' }, 'Starting the engine…');
  const analysis = el('div', { className: 'analysis' }, progress, progressText);

  const boardEl = el('div', { className: 'board' });
  boardEl.setAttribute('role', 'img');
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
  const result = el('div', { className: 'result' },
    el('div', { className: 'board-column' }, boardEl, controls),
    el('div', { className: 'moves-column' }, moveList, selected));
  const element = el('section', { className: 'review-screen' },
    el('div', { className: 'review-head' }, el('div', {}, players, opening), newGame), analysis, result);

  const board: Api = Chessground(boardEl, { viewOnly: true, coordinates: true, animation: { duration: 150 } });
  let review: GameReview | null = null;
  let ply = 0;
  let moveButtons: HTMLButtonElement[] = [];

  function select(next: number) {
    if (!review) return;
    ply = Math.max(0, Math.min(review.moves.length, next));
    const move = review.moves[ply - 1];
    const fen = move ? move.fenAfter : review.moves[0].fenBefore;
    const turn = fen.split(' ')[1] === 'w' ? 'white' : 'black';
    board.set({
      fen,
      turnColor: turn,
      lastMove: move ? [move.uci.slice(0, 2) as Key, move.uci.slice(2, 4) as Key] : undefined,
      check: move ? /[+#]$/.test(move.san) && turn : false,
    });
    moveButtons.forEach((b, i) => b.setAttribute('aria-current', String(i === ply - 1)));
    if (move) keepVisible(moveList, moveButtons[ply - 1]);

    const text = move ? `Selected: ${notation(move)}` : 'Selected: Starting position';
    boardEl.setAttribute('aria-label', move ? `Board after ${notation(move)}` : 'Board at the starting position');
    selected.replaceChildren(el('p', {}, el('span', {}, text), ...(move ? [' ', labelTag(move.label)] : [])));
    if (move && SHOWS_BEST.has(move.label)) selected.append(el('p', { className: 'best' }, `Best was ${move.bestSan}.`));

    buttons.first.disabled = buttons.back.disabled = ply === 0;
    buttons.next.disabled = buttons.last.disabled = ply === review.moves.length;
  }

  function renderMoves(moves: ReviewedMove[]) {
    moveButtons = moves.map(m => {
      const b = el('button', { type: 'button', className: 'move' }, el('span', { className: 'san' }, m.san), labelTag(m.label));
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
  buttons.flip.addEventListener('click', () => board.toggleOrientation());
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
      players.replaceChildren(...playerLine(game));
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
    showReview(r) {
      review = r;
      players.replaceChildren(...playerLine(r.game, r.accuracy));
      opening.textContent = r.opening ? `${r.opening.eco} ${r.opening.name}` : 'Unknown opening';
      analysis.hidden = true;
      result.hidden = false;
      renderMoves(r.moves);
      board.set({ orientation: 'white' });
      select(0);
      board.redrawAll();
    },
  };
}

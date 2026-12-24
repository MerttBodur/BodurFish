// The dialog that loads a game from pasted text or a file, and asks which one when there are several.
import type { GameSummary } from '../core/types';
import { el, knownDate, title } from './loadScreen';

const PAGE_SIZE = 50;

export interface PgnDialogHandlers {
  onText(text: string): void;
  onFile(file: File): Promise<void>;
  onPickGame(game: GameSummary): void;
}

export interface PgnDialog {
  readonly element: HTMLDialogElement;
  /** What was typed before is still there, unless `close` was called. */
  open(): void;
  /** For a game that is being reviewed: the next one starts from an empty dialog. */
  close(): void;
  showError(message: string | null): void;
  showGames(games: GameSummary[]): void;
}

function createGameChoice(onPick: (game: GameSummary) => void) {
  const list = el('ul', { className: 'games' });
  const more = el('button', { type: 'button', className: 'secondary' }, 'Show more games');
  const element = el('div', { hidden: true }, el('h3', {}, 'Which game?'), list, more);
  let games: GameSummary[] = [];

  const row = (game: GameSummary) => {
    const meta = [knownDate(game.date), game.result].filter(Boolean).join(' · ');
    const pick = el('button', { type: 'button', className: 'game' },
      el('span', { className: 'title' }, title(game)), el('span', { className: 'meta' }, meta));
    pick.addEventListener('click', () => onPick(game));
    return el('li', {}, pick);
  };
  function showMore() {
    const start = list.children.length;
    list.append(...games.slice(start, start + PAGE_SIZE).map(row));
    more.hidden = list.children.length >= games.length;
  }
  more.addEventListener('click', showMore);
  return {
    element,
    show(next: GameSummary[]) {
      games = next;
      list.replaceChildren();
      element.hidden = next.length === 0;
      showMore();
      if (next.length > 0) element.scrollIntoView({ block: 'nearest' });
    },
  };
}

export function createPgnDialog({ onText, onFile, onPickGame }: PgnDialogHandlers): PgnDialog {
  const heading = el('h2', { id: 'pgn-dialog-title' }, 'Load a PGN');
  const closeButton = el('button', { type: 'button', className: 'secondary' }, 'Close');
  const pgn = el('textarea', { id: 'pgn', rows: 8, spellcheck: false, autofocus: true,
    placeholder: '[White "…"]\n[Black "…"]\n\n1. e4 e5 2. Nf3 …' });
  const reviewButton = el('button', { type: 'button', className: 'primary' }, 'Review game');
  const file = el('input', { type: 'file', className: 'visually-hidden', accept: '.pgn,.txt,text/plain,application/x-chess-pgn' });
  const error = el('p', { className: 'error', hidden: true });
  error.setAttribute('role', 'alert');
  const choice = createGameChoice(onPickGame);
  const element = el('dialog', { className: 'pgn-dialog' },
    el('div', { className: 'dialog-head' }, heading, closeButton),
    el('label', { htmlFor: 'pgn' }, 'Paste a PGN'), pgn,
    el('div', { className: 'row' }, reviewButton, el('span', { className: 'or' }, 'or'),
      el('label', { className: 'file-button' }, 'Choose a PGN file', file)),
    error, choice.element);
  element.setAttribute('aria-labelledby', heading.id);

  function showError(message: string | null) {
    error.textContent = message ?? '';
    error.hidden = message === null;
    if (message !== null) error.scrollIntoView({ block: 'nearest' });
  }
  closeButton.addEventListener('click', () => element.close());
  reviewButton.addEventListener('click', () => onText(pgn.value));
  file.addEventListener('change', () => {
    const chosen = file.files?.[0];
    file.value = '';
    if (chosen) void onFile(chosen);
  });
  // The step keys belong to the board behind the dialog.
  element.addEventListener('keydown', e => e.stopPropagation());

  return {
    element,
    open() {
      showError(null);
      element.showModal();
    },
    close() {
      element.close();
      pgn.value = '';
      choice.show([]);
    },
    showError,
    showGames: choice.show,
  };
}

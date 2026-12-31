// The position and the moves as text below the board. In an analysis another position can be loaded there.
import { readFen } from '../../core/fen';
import { GameError } from '../../core/gameError';
import { el } from '../loadScreen';

export interface PositionText {
  readonly element: HTMLElement;
  show(fen: string, pgn: string): void;
  setEditable(isEditable: boolean): void;
}

/** `onLoadFen` gets a complete FEN that can be analyzed, and only when it is not the position shown. */
export function createPositionText(onLoadFen: (fen: string) => void): PositionText {
  const fen = el('input', { id: 'review-fen', readOnly: true, autocomplete: 'off', spellcheck: false });
  const pgn = el('input', { id: 'review-pgn', readOnly: true });
  const load = el('button', { type: 'submit', className: 'secondary', hidden: true }, 'Load');
  const form = el('form', { className: 'fen-form' }, fen, load);
  const error = el('p', { className: 'error', hidden: true });
  error.setAttribute('role', 'alert');
  let shown = '';

  const showError = (message: string | null) => {
    error.textContent = message ?? '';
    error.hidden = message === null;
  };
  form.addEventListener('submit', e => {
    e.preventDefault();
    if (fen.readOnly) return;
    try {
      const next = readFen(fen.value);
      showError(null);
      fen.value = next;
      if (next === shown) return;
      fen.blur();     // so the step keys go to the board, not to the field
      onLoadFen(next);
    } catch (reason) {
      if (!(reason instanceof GameError)) throw reason;
      showError(reason.message);
    }
  });

  return {
    element: el('div', { className: 'position-text' },
      el('label', { htmlFor: 'review-fen' }, 'FEN'), form, error, el('label', { htmlFor: 'review-pgn' }, 'PGN'), pgn),
    show(nextFen, nextPgn) {
      shown = nextFen;
      fen.value = nextFen;
      pgn.value = nextPgn;
      showError(null);
    },
    setEditable(isEditable) {
      fen.readOnly = !isEditable;
      load.hidden = !isEditable;
    },
  };
}

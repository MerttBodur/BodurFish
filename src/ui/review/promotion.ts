// The choice of a piece when a pawn reaches the last rank, over the square it goes to.
import type { Square } from 'chess.js';
import type { Color } from 'chessground/types';
import { el } from '../loadScreen';
import { stickerAt } from './format';

const CHOICES = [['Queen', 'q'], ['Rook', 'r'], ['Bishop', 'b'], ['Knight', 'n']] as const;

export interface Promotion {
  readonly element: HTMLElement;
  /** `onPick` gets the letter of the piece, as in a UCI move. */
  open(square: Square, orientation: Color, onPick: (piece: string) => void): void;
  /** Closes the choice and calls `onCancel`, when it is open. */
  cancel(): void;
  /** Closes the choice without a word, for when the position changes anyway. */
  close(): void;
}

/** Escape or a click outside cancels. */
export function createPromotion(onCancel: () => void): Promotion {
  const element = el('div', { hidden: true });
  element.setAttribute('role', 'group');
  element.setAttribute('aria-label', 'Promote to');

  function close() {
    element.hidden = true;
    document.removeEventListener('keydown', cancelOnEscape);
    document.removeEventListener('pointerdown', cancelOutside);
  }
  function cancel() {
    if (element.hidden) return;
    close();
    onCancel();
  }
  function cancelOnEscape(e: KeyboardEvent) {
    if (e.key === 'Escape') cancel();
  }
  function cancelOutside(e: PointerEvent) {
    if (!element.contains(e.target as Node)) cancel();
  }

  return {
    element,
    open(square, orientation, onPick) {
      const color = square[1] === '8' ? 'white' : 'black';
      const buttons = CHOICES.map(([name, piece]) => {
        const button = el('button', { type: 'button', className: `${name.toLowerCase()} ${color}`, title: name });
        button.setAttribute('aria-label', name);
        button.addEventListener('click', () => { close(); onPick(piece); });
        return button;
      });
      element.replaceChildren(...buttons);
      element.className = `promotion ${color === orientation ? 'from-top' : 'from-bottom'}`;
      element.style.right = `calc(100% - ${stickerAt(square, orientation).left})`;   // the square's right edge
      element.hidden = false;
      document.addEventListener('keydown', cancelOnEscape);
      document.addEventListener('pointerdown', cancelOutside);
      buttons[0].focus({ preventScroll: true });
    },
    cancel,
    close,
  };
}

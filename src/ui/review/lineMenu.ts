// The menu of a move in the player's own lines: take out the move or its whole line.
import { el } from '../loadScreen';

const GAP = 4;            // between the move and the menu, and to the edge of the window

export interface LineMenu {
  readonly element: HTMLElement;
  /** Opens beside the button of the line move `id`. */
  open(id: number, button: HTMLElement): void;
  close(): void;
}

export interface LineMenuHandlers {
  /** The move and everything after it. */
  onDeleteMove(id: number): void;
  /** The whole line the move stands in. */
  onDeletePath(id: number): void;
}

/** Escape, scrolling or a press outside closes it. */
export function createLineMenu({ onDeleteMove, onDeletePath }: LineMenuHandlers): LineMenu {
  const element = el('div', { className: 'line-menu', hidden: true });
  element.setAttribute('role', 'group');
  let listening = new AbortController();

  function close() {
    element.hidden = true;
    listening.abort();
  }
  const choice = (text: string, onChoose: () => void) => {
    const button = el('button', { type: 'button' }, text);
    button.addEventListener('click', () => { close(); onChoose(); });
    return button;
  };

  function placeBeside(button: HTMLElement) {
    const { left, top, bottom } = button.getBoundingClientRect();
    const { offsetWidth, offsetHeight } = element;
    const below = bottom + GAP;
    const isBelow = below + offsetHeight <= window.innerHeight;
    element.style.left = `${Math.max(GAP, Math.min(left, window.innerWidth - offsetWidth - GAP))}px`;
    element.style.top = `${isBelow ? below : top - offsetHeight - GAP}px`;
  }

  return {
    element,
    open(id, button) {
      close();
      listening = new AbortController();
      const { signal } = listening;
      const deleteMove = choice('Delete move', () => onDeleteMove(id));
      element.replaceChildren(deleteMove, choice('Delete path', () => onDeletePath(id)));
      element.setAttribute('aria-label', `Change the line at ${button.querySelector('.san')?.textContent ?? 'this move'}`);
      element.hidden = false;
      placeBeside(button);
      deleteMove.focus({ preventScroll: true });
      // The event of a scroll that ended before the menu opened can still come, so what counts is that the move
      // has gone from its place. Capture: the move list scrolls too.
      const { top } = button.getBoundingClientRect();
      document.addEventListener('scroll', () => {
        if (Math.abs(button.getBoundingClientRect().top - top) > GAP) close();
      }, { signal, capture: true });
      document.addEventListener('pointerdown', e => { if (!element.contains(e.target as Node)) close(); }, { signal });
      document.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        close();
        button.focus({ preventScroll: true });
      }, { signal });
    },
    close,
  };
}

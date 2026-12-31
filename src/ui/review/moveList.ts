// The move list: one row per full move, each move with its mark and the player's badge, and the
// player's own lines below the moves they branch off.
import { badgeText, type Badge } from '../../core/badges';
import { lineBlocks, type LineBlock, type LineMove, type Lines, type Place } from '../../core/lines';
import type { Label, ReviewedMove } from '../../core/types';
import { el } from '../loadScreen';
import { MARK_COLORS, MARKS, notation } from './format';
import { moveIcon } from './icons';

export interface MoveList {
  readonly element: HTMLElement;
  render(moves: readonly ReviewedMove[]): void;
  /** One entry per move; null for a move without a badge. */
  setBadges(badges: readonly (Badge | null)[]): void;
  /**
   * The player's own lines; `judged` has the marks known so far, by line move id. The same `lines` with new
   * marks leave the rows alone, so a button that is being pressed still gets its click.
   */
  setLines(lines: Lines, judged: ReadonlyMap<number, ReviewedMove>): void;
  select(place: Place): void;
}

export interface MoveListHandlers {
  onPick(ply: number): void;
  onPickLine(place: Place): void;
  /** A right click, a long press or the menu key on the button of a line move. */
  onLineMenu(id: number, button: HTMLElement): void;
}

// A symbol that screen readers read as its name.
function symbol(className: string, content: string | Node, name: string): HTMLElement {
  const node = el('span', { className, title: name }, content);
  node.setAttribute('role', 'img');
  node.setAttribute('aria-label', name);
  return node;
}

/** The label's mark, such as "?" on orange; empty for labels without one. */
export function markTags(label: Label): HTMLElement[] {
  const colors = MARK_COLORS[label];
  if (!colors) return [];
  const mark = symbol('mark', MARKS[label], label);
  Object.assign(mark.style, { background: colors.bg, color: colors.ink });
  return [mark];
}

/** Keeps an item visible inside its scrolling list without scrolling the page. */
export function keepVisible(list: HTMLElement, item: HTMLElement) {
  if (item.offsetTop < list.scrollTop) list.scrollTop = item.offsetTop;
  else if (item.offsetTop + item.offsetHeight > list.scrollTop + list.clientHeight) {
    list.scrollTop = item.offsetTop + item.offsetHeight - list.clientHeight;
  }
}

const moveRow = (number: number, ...cells: HTMLElement[]) =>
  el('div', { className: 'move-row' }, el('span', { className: 'move-number' }, String(number)), ...cells);

const GAP = () => el('span', { className: 'move-gap' }, '…');

/**
 * The game's rows, with `linesAfter(ply)` below each move; `first` is the number on paper of the first one, so Black can
 * start. A line below a White move splits the row.
 */
function moveRows(buttons: readonly HTMLButtonElement[], first: number,
  linesAfter: (ply: number) => HTMLElement[]): HTMLElement[] {
  const skipped = (first + 1) % 2;      // 1 when Black starts: the first row has no White move
  const number = Math.ceil(first / 2);
  return Array.from({ length: Math.ceil((buttons.length + skipped) / 2) }, (_, i) => {
    const at = i * 2 - skipped;         // how many moves are before the row's White move
    const [white, black] = [buttons[at], buttons[at + 1]] as (HTMLButtonElement | undefined)[];
    const below = black ? linesAfter(at + 2) : [];
    if (!white) return [moveRow(number, GAP(), black!), ...below];
    const lines = linesAfter(at + 1);
    if (!black) return [moveRow(number + i, white), ...lines];
    if (lines.length === 0) return [moveRow(number + i, white, black), ...below];
    return [moveRow(number + i, white), ...lines, moveRow(number + i, GAP(), black), ...below];
  }).flat();
}

/**
 * Changes what is in a list, but neither how far it is scrolled nor which of its buttons has the focus.
 * `makeRows` may take buttons out of the list for the new rows, and a button that is taken out loses the focus.
 */
function changeRows(list: HTMLElement, makeRows: () => HTMLElement[]) {
  const { scrollTop } = list;
  const focused = document.activeElement;
  list.replaceChildren(...makeRows());
  list.scrollTop = scrollTop;
  if (focused instanceof HTMLElement && list.contains(focused)) focused.focus({ preventScroll: true });
}

// The buttons of the player's own lines, by line move id. A button stays the same one while its line
// grows, breaks up or gets its marks.
function createLineButtons({ onPickLine, onLineMenu }: MoveListHandlers) {
  const buttons = new Map<number, HTMLButtonElement>();
  function buttonOf({ id, from }: LineMove): HTMLButtonElement {
    const known = buttons.get(id);
    if (known) return known;
    const button = el('button', { type: 'button', className: 'move line-move' }, el('span', { className: 'san' }));
    button.dataset.line = String(id);
    button.addEventListener('click', () => onPickLine({ ply: from, line: id }));
    button.addEventListener('contextmenu', e => {
      e.preventDefault();
      onLineMenu(id, button);
    });
    buttons.set(id, button);
    return button;
  }
  function named(line: LineMove, isFirst: boolean): HTMLButtonElement {
    const { move } = line;
    const button = buttonOf(line);
    button.firstElementChild!.textContent = isFirst || move.color === 'w' ? notation(move) : move.san;
    return button;
  }
  function mark(button: HTMLButtonElement, label: Label | undefined) {
    if (button.dataset.label === label) return;
    button.querySelector('.mark')?.remove();
    if (label) {
      button.append(...markTags(label));
      button.dataset.label = label;
    } else {
      delete button.dataset.label;
    }
  }
  return {
    get: (id: number) => buttons.get(id),
    clear: () => buttons.clear(),
    /** Forgets the buttons of removed moves: their ids can come back for other moves. */
    keepOnly(lines: Lines) {
      for (const id of [...buttons.keys()]) if (!lines.some(l => l.id === id)) buttons.delete(id);
    },
    setMarks: (judged: ReadonlyMap<number, ReviewedMove>) => buttons.forEach((button, id) => mark(button, judged.get(id)?.label)),
    block({ depth, ids }: LineBlock, lines: Lines): HTMLElement {
      const block = el('div', { className: 'line' }, ...ids.map((id, i) => named(lines.find(l => l.id === id)!, i === 0)));
      block.style.setProperty('--depth', String(depth));
      return block;
    },
  };
}

export function createMoveList(handlers: MoveListHandlers): MoveList {
  const element = el('div', { className: 'move-list' });
  const lineButtons = createLineButtons(handlers);
  let buttons: HTMLButtonElement[] = [];
  let badgeSlots: HTMLElement[] = [];
  let current: HTMLButtonElement | undefined;
  let shownLines: Lines = [];
  let first = 1;        // the number on paper of the first move

  return {
    element,
    render(moves) {
      badgeSlots = moves.map(() => el('span', { className: 'badge-slot' }));
      buttons = moves.map((m, i) => {
        const button = el('button', { type: 'button', className: 'move' },
          el('span', { className: 'san' }, m.san), ...markTags(m.label), badgeSlots[i]);
        button.dataset.ply = String(i + 1);
        button.dataset.label = m.label;
        button.addEventListener('click', () => handlers.onPick(i + 1));
        return button;
      });
      lineButtons.clear();
      shownLines = [];
      first = moves[0]?.ply ?? 1;
      element.replaceChildren(...moveRows(buttons, first, () => []));
    },
    setBadges(badges) {
      badgeSlots.forEach((slot, i) => {
        const badge = badges[i];
        slot.replaceChildren(...(badge ? [symbol('badge', moveIcon(badge.kind), badgeText(badge))] : []));
      });
    },
    setLines(lines, judged) {
      // A line stands below the game move it was played instead of, or at the end when there is none.
      const linesFrom = (from: number) => lineBlocks(lines, from).map(block => lineButtons.block(block, lines));
      if (lines !== shownLines) {
        lineButtons.keepOnly(lines);
        changeRows(element, () => [...moveRows(buttons, first, ply => linesFrom(ply - 1)), ...linesFrom(buttons.length)]);
      }
      shownLines = lines;
      lineButtons.setMarks(judged);
    },
    select({ ply, line }) {
      current?.removeAttribute('aria-current');
      current = line === null ? buttons[ply - 1] : lineButtons.get(line);
      current?.setAttribute('aria-current', 'step');
      if (current) keepVisible(element, current);
      else element.scrollTop = 0;
    },
  };
}

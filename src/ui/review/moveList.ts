// The move list: one row per full move, each move with its mark and the player's badge.
import { badgeText, type Badge } from '../../core/badges';
import type { ReviewedMove } from '../../core/types';
import { el } from '../loadScreen';
import { MARK_COLORS, MARKS } from './format';

const BADGE_SYMBOLS: Record<Badge['kind'], string> = { Heroic: '⚔', Growth: '🌱' };

export interface MoveList {
  readonly element: HTMLElement;
  render(moves: readonly ReviewedMove[]): void;
  /** One entry per move; null for a move without a badge. */
  setBadges(badges: readonly (Badge | null)[]): void;
  select(ply: number): void;
}

// A symbol that screen readers read as its name.
function symbol(className: string, text: string, name: string): HTMLElement {
  const node = el('span', { className, title: name }, text);
  node.setAttribute('role', 'img');
  node.setAttribute('aria-label', name);
  return node;
}

/** The move's mark, such as "?" on orange; empty for labels without one. */
export function markTags(move: ReviewedMove): HTMLElement[] {
  const colors = MARK_COLORS[move.label];
  if (!colors) return [];
  const mark = symbol('mark', MARKS[move.label], move.label);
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

function moveRows(buttons: readonly HTMLButtonElement[]): HTMLElement[] {
  return Array.from({ length: Math.ceil(buttons.length / 2) }, (_, i) => el('div', { className: 'move-row' },
    el('span', { className: 'move-number' }, String(i + 1)), ...buttons.slice(i * 2, i * 2 + 2)));
}

export function createMoveList(onPick: (ply: number) => void): MoveList {
  const element = el('div', { className: 'move-list' });
  let buttons: HTMLButtonElement[] = [];
  let badgeSlots: HTMLElement[] = [];

  return {
    element,
    render(moves) {
      badgeSlots = moves.map(() => el('span', { className: 'badge-slot' }));
      buttons = moves.map((m, i) => {
        const button = el('button', { type: 'button', className: 'move' },
          el('span', { className: 'san' }, m.san), ...markTags(m), badgeSlots[i]);
        button.dataset.ply = String(m.ply);
        button.dataset.label = m.label;
        button.addEventListener('click', () => onPick(m.ply));
        return button;
      });
      element.replaceChildren(...moveRows(buttons));
    },
    setBadges(badges) {
      badgeSlots.forEach((slot, i) => {
        const badge = badges[i];
        slot.replaceChildren(...(badge ? [symbol('badge', BADGE_SYMBOLS[badge.kind], badgeText(badge))] : []));
      });
    },
    select(ply) {
      buttons.forEach((button, i) => {
        if (i === ply - 1) button.setAttribute('aria-current', 'step');
        else button.removeAttribute('aria-current');
      });
      if (ply === 0) element.scrollTop = 0;
      else keepVisible(element, buttons[ply - 1]);
    },
  };
}

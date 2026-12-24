// The Moves page of the coach card: how often each side played each type of move.
import type { Badge } from '../../core/badges';
import { countBadge, countLabel, LABEL_ORDER } from '../../core/moveCounts';
import type { Color, GameReview, Label } from '../../core/types';
import { el } from '../loadScreen';
import { markTags } from './moveList';

export interface SummaryData {
  readonly review: GameReview;
  readonly you: Color | null | undefined;
  readonly badges: readonly (Badge | null)[];
  readonly hasRatings: boolean;
  readonly hasPlayerRating: boolean;
}

export interface MoveSummary {
  readonly element: HTMLElement;
  show(data: SummaryData): void;
}

const KINDS: readonly Badge['kind'][] = ['Heroic', 'Growth'];
const UNKNOWN = '–';

function createRow(name: Label | Badge['kind'], icon: readonly HTMLElement[]) {
  const white = el('td', { className: 'count' });
  const black = el('td', { className: 'count' });
  const row = el('tr', {}, el('th', { scope: 'row' }, name), white, el('td', { className: 'summary-icon' }, ...icon), black);
  return {
    row,
    set(w: string, b: string) {
      white.textContent = w;
      black.textContent = b;
    },
  };
}

function createHead() {
  const names = { w: el('span', { className: 'visually-hidden' }), b: el('span', { className: 'visually-hidden' }) };
  const side = (color: Color) => el('th', { scope: 'col' },
    el('span', { className: `player-dot ${color === 'w' ? 'white' : 'black'}` }), names[color]);
  return { element: el('thead', {}, el('tr', {}, el('td'), side('w'), el('td'), side('b'))), names };
}

/** Found out of all chances, such as 1/3; a dash while the badges cannot be known. */
function badgeCount({ badges, hasRatings, hasPlayerRating }: SummaryData, kind: Badge['kind']): string {
  if (!hasRatings || (kind === 'Growth' && !hasPlayerRating)) return UNKNOWN;
  const { found, total } = countBadge(badges, kind);
  return total === 0 ? '0' : `${found}/${total}`;
}

export function createMoveSummary(): MoveSummary {
  const head = createHead();
  const kinds = KINDS.map(kind => ({ kind, ...createRow(kind, []) }));
  const labels = LABEL_ORDER.map(label => ({ label, ...createRow(label, markTags(label)) }));
  const element = el('div', { className: 'move-summary coach-page', tabIndex: 0 },
    el('table', {}, head.element, el('tbody', {}, ...[...kinds, ...labels].map(r => r.row))));
  element.setAttribute('role', 'region');
  element.setAttribute('aria-label', 'Move summary');
  // Home and End scroll the table here instead of stepping through the game.
  element.addEventListener('keydown', e => {
    if (e.key === 'Home' || e.key === 'End') e.stopPropagation();
  });
  let shownId: string | null = null;

  return {
    element,
    show(data) {
      const { review, you } = data;
      head.names.w.textContent = review.game.white;
      head.names.b.textContent = review.game.black;
      for (const { label, set } of labels) {
        const { w, b } = countLabel(review.moves, label);
        set(String(w), String(b));
      }
      for (const { kind, set } of kinds) {
        const count = badgeCount(data, kind);
        set(you === 'w' ? count : UNKNOWN, you === 'b' ? count : UNKNOWN);
      }
      if (shownId !== review.game.id) element.scrollTop = 0;
      shownId = review.game.id;
    },
  };
}

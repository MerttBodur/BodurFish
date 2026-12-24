import { dayText, nextCount, type FoundGame, type GameGroup } from '../core/gameGroups';
import type { PlayerRatings } from '../core/gameSources';
import { TYPE_NAMES } from '../core/gameTypes';
import type { Color, GameSummary } from '../core/types';
import { el } from './loadScreen';

const COLOR_NAMES = { w: 'White', b: 'Black' };

export interface GameGroupList {
  readonly element: HTMLElement;
  show(groups: readonly GameGroup[]): void;
  setRatings(ratings: PlayerRatings): void;
}

type Pick = (game: GameSummary, color: Color | null) => void;

function gameRow(game: FoundGame, onPick: Pick): HTMLButtonElement {
  const color = game.color ? COLOR_NAMES[game.color] : '';
  const opponent = game.opponentElo === null ? game.opponent : `${game.opponent} (${game.opponentElo})`;
  const day = dayText(game.summary.date, new Date());
  const cell = (name: string, text: string) => el('span', { className: `found-${name}` }, text);
  const row = el('button', { type: 'button', className: 'found-game' },
    cell('time', game.time ?? ''), cell('opponent', opponent), cell('color', color),
    cell('outcome', game.outcome ?? ''), cell('day', day));
  // The columns mean nothing when read aloud, so the name says which is the opponent and which your color.
  row.setAttribute('aria-label', [game.time, game.color ? `against ${opponent}` : opponent,
    color && `as ${color}`, game.outcome, day].filter(Boolean).join(', '));
  row.addEventListener('click', () => onPick(game.summary, game.color));
  return row;
}

// One type's bar and the games it opens to. Closing forgets how far the list was loaded.
function createGroup({ type, games }: GameGroup, onPick: Pick) {
  const id = `found-${type ?? 'other'}`;
  const rating = el('span', { className: 'group-rating' });
  const arrow = el('span', { className: 'group-arrow' }, '\u25b8');
  arrow.setAttribute('aria-hidden', 'true');
  const bar = el('button', { type: 'button', className: 'group-bar' },
    el('span', { className: 'group-name' }, type ? TYPE_NAMES[type] : 'Other'), rating,
    el('span', { className: 'group-count' }, `${games.length} ${games.length === 1 ? 'game' : 'games'}`), arrow);
  const rows = el('ul', {});
  const more = el('button', { type: 'button', className: 'secondary' }, 'Load more');
  const panel = el('div', { id, className: 'group-games', hidden: true }, rows, more);
  bar.setAttribute('aria-controls', id);
  bar.setAttribute('aria-expanded', 'false');

  const loadMore = () => {
    const shown = rows.children.length;
    const added = games.slice(shown, nextCount(shown, games.length)).map(g => gameRow(g, onPick));
    rows.append(...added.map(row => el('li', {}, row)));
    more.hidden = rows.children.length >= games.length;
    return added;
  };
  bar.addEventListener('click', () => {
    const open = panel.hidden;
    panel.hidden = !open;
    bar.setAttribute('aria-expanded', String(open));
    rows.replaceChildren();
    if (open) loadMore();
  });
  more.addEventListener('click', () => loadMore()[0]?.focus());

  const setRating = (ratings: PlayerRatings) => {
    const value = type ? ratings[type] : undefined;
    rating.textContent = value === undefined ? '' : String(value);
  };
  return { element: el('li', {}, bar, panel), setRating };
}

export function createGameGroupList(onPick: Pick): GameGroupList {
  const list = el('ul', { className: 'groups' });
  const element = el('div', { className: 'panel found', hidden: true }, el('h2', {}, 'Which game?'), list);
  let shown: ReturnType<typeof createGroup>[] = [];
  return {
    element,
    show(groups) {
      shown = groups.map(g => createGroup(g, onPick));
      list.replaceChildren(...shown.map(g => g.element));
      element.hidden = groups.length === 0;
      if (groups.length > 0) element.scrollIntoView({ block: 'nearest' });
    },
    setRatings(ratings) {
      for (const group of shown) group.setRating(ratings);
    },
  };
}

import type { GameGroup } from '../core/gameGroups';
import type { PlayerRatings, Site } from '../core/gameSources';
import type { Color, GameReview, GameSummary } from '../core/types';
import type { Profile } from '../storage/profile';
import { createGameGroupList } from './gameGroupList';
import { createRatingForm } from './ratingForm';

const PAGE_SIZE = 50;

// Builds an element. Text is always added as text nodes, never parsed as HTML.
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

/** The same for SVG, which needs its own namespace and attributes instead of properties. */
export function svg<K extends keyof SVGElementTagNameMap>(
  tag: K, attributes: Record<string, string>, ...children: Node[]
): SVGElementTagNameMap[K] {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

const knownDate = (date: string) => (/^[?.]*$/.test(date) ? '' : date);
const title = (g: { white: string; black: string }) => `${g.white} vs ${g.black}`;

export interface LoadHandlers {
  onText(text: string): void;
  onFile(file: File): Promise<void>;
  onFindGames(site: Site, player: string): Promise<void>;
  onPickGame(game: GameSummary, color: Color | null): void;     // the player's color, when the row knows it
  onOpenReview(review: GameReview): void;
  onDeleteReview(review: GameReview): Promise<void>;
  onSaveProfile(profile: Profile): void;
}

export interface LoadScreen {
  readonly element: HTMLElement;
  showError(message: string | null): void;
  showGames(games: GameSummary[]): void;             // a PGN file with several games
  showFound(groups: readonly GameGroup[]): void;     // the games found for a player
  showFoundRatings(ratings: PlayerRatings): void;
  showReviews(reviews: GameReview[]): void;
  showRating(profile: Profile | null): void;
}

export function createLoadScreen(h: LoadHandlers): LoadScreen {
  const error = el('p', { className: 'error', hidden: true });
  error.setAttribute('role', 'alert');

  const pgn = el('textarea', { id: 'pgn', rows: 8, spellcheck: false, placeholder: '[White "…"]\n[Black "…"]\n\n1. e4 e5 2. Nf3 …' });
  const reviewButton = el('button', { type: 'button', className: 'primary' }, 'Review game');
  const file = el('input', { type: 'file', className: 'visually-hidden', accept: '.pgn,.txt,text/plain,application/x-chess-pgn' });
  const pastePanel = el('div', { className: 'panel' },
    el('h2', {}, 'Review a game'),
    el('label', { htmlFor: 'pgn' }, 'Paste a PGN'),
    pgn,
    el('div', { className: 'row' }, reviewButton, el('span', { className: 'or' }, 'or'),
      el('label', { className: 'file-button' }, 'Choose a PGN file', file)));

  const player = el('input', { id: 'player', type: 'text', autocomplete: 'off', spellcheck: false });
  const site = el('select', { id: 'site' },
    el('option', { value: 'lichess' }, 'Lichess'), el('option', { value: 'chesscom' }, 'Chess.com'));
  const findButton = el('button', { type: 'submit' }, 'Find games');
  const findForm = el('form', { className: 'panel' },
    el('h2', {}, 'Find games by player'),
    el('div', { className: 'row' },
      el('div', { className: 'field' }, el('label', { htmlFor: 'player' }, 'Player name'), player),
      el('div', { className: 'field' }, el('label', { htmlFor: 'site' }, 'Site'), site),
      findButton));

  const gameList = el('ul', { className: 'games' });
  const moreGames = el('button', { type: 'button', className: 'secondary' }, 'Show more games');
  const gamesPanel = el('div', { className: 'panel', hidden: true }, el('h2', {}, 'Which game?'), gameList, moreGames);

  const found = createGameGroupList((game, color) => h.onPickGame(game, color));

  const reviewList = el('ul', { className: 'reviews' });
  const noReviews = el('p', { className: 'quiet' }, 'No saved reviews yet.');
  const reviewsPanel = el('div', { className: 'panel' }, el('h2', {}, 'Your reviews'), reviewList, noReviews);

  const ratingSlot = el('div', {});
  const usual = el('div', {}, error, pastePanel, findForm, gamesPanel, found.element, reviewsPanel);
  const element = el('section', { className: 'load-screen' }, ratingSlot, usual);

  // A one-line summary with Set or Change; either opens the form in place, and saving returns to the line.
  function showRating(profile: Profile | null, editing = false) {
    if (editing) {
      const form = createRatingForm(profile, saved => { h.onSaveProfile(saved); showRating(saved); });
      ratingSlot.replaceChildren(form.element);
      return;
    }
    const open = el('button', { type: 'button', className: 'secondary' }, profile ? 'Change' : 'Set');
    open.addEventListener('click', () => showRating(profile, true));
    ratingSlot.replaceChildren(el('p', { className: 'rating-line' },
      `Rating for other games: ${profile ? profile.rating : 'not set'} \u00b7 `, open));
  }

  // One list of games at a time: a PGN file's, or the ones found for a player.
  let games: GameSummary[] = [];
  function showMoreGames() {
    const start = gameList.children.length;
    gameList.append(...games.slice(start, start + PAGE_SIZE).map(g => {
      const meta = [knownDate(g.date), g.result].filter(Boolean).join(' · ');
      const pick = el('button', { type: 'button', className: 'game' },
        el('span', { className: 'title' }, title(g)), el('span', { className: 'meta' }, meta));
      pick.addEventListener('click', () => h.onPickGame(g, null));
      return el('li', {}, pick);
    }));
    moreGames.hidden = gameList.children.length >= games.length;
  }

  // Disables a button while its action runs, so a slow site cannot be asked twice.
  const busy = async (button: HTMLButtonElement, action: () => Promise<void>) => {
    button.disabled = true;
    try { await action(); } finally { button.disabled = false; }
  };

  reviewButton.addEventListener('click', () => h.onText(pgn.value));
  file.addEventListener('change', () => {
    const chosen = file.files?.[0];
    file.value = '';
    if (chosen) void h.onFile(chosen);
  });
  findForm.addEventListener('submit', e => {
    e.preventDefault();
    void busy(findButton, () => h.onFindGames(site.value as Site, player.value));
  });
  moreGames.addEventListener('click', showMoreGames);

  return {
    element,
    showRating: profile => showRating(profile),
    showError(message) {
      error.textContent = message ?? '';
      error.hidden = message === null;
      // The game that was picked can be far down the page.
      if (message !== null) error.scrollIntoView({ block: 'nearest' });
    },
    showGames(list) {
      found.show([]);
      games = list;
      gameList.replaceChildren();
      gamesPanel.hidden = list.length === 0;
      showMoreGames();
      if (list.length > 0) gamesPanel.scrollIntoView({ block: 'nearest' });
    },
    showFound(groups) {
      gamesPanel.hidden = true;
      found.show(groups);
    },
    showFoundRatings: found.setRatings,
    showReviews(reviews) {
      noReviews.hidden = reviews.length > 0;
      reviewList.replaceChildren(...reviews.map(r => {
        const open = el('button', { type: 'button' }, 'Open');
        const remove = el('button', { type: 'button', className: 'secondary' }, 'Delete');
        open.addEventListener('click', () => h.onOpenReview(r));
        remove.addEventListener('click', () => void busy(remove, () => h.onDeleteReview(r)));
        const meta = [r.opening?.name, knownDate(r.game.date), r.game.result].filter(Boolean).join(' · ');
        return el('li', {},
          el('div', {}, el('span', { className: 'title' }, title(r.game)), el('span', { className: 'meta' }, meta)),
          el('div', { className: 'actions' }, open, remove));
      }));
    },
  };
}

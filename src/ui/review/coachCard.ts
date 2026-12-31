// The left column: the coach's comment on the current move, the side question, the better move, and
// two pages below them: the count of every move type and the player's mistakes.
import { isAnalysis } from '../../core/analysis';
import type { Badge } from '../../core/badges';
import { coachGame, startCoach, type Coach } from '../../core/coach';
import type { Explanation } from '../../core/explain';
import type { Color, GameReview, ReviewedMove } from '../../core/types';
import { el, svg } from '../loadScreen';
import { betterMove, nextMistake, playerMistakes } from './format';
import { keepVisible, markTags } from './moveList';

export interface CoachHandlers {
  onPick(ply: number): void;
  /** The better move (UCI) of the game to draw on the board, or null for no arrow. Not called in a line. */
  onArrow(uci: string | null): void;
  onSide(you: Color | null): void;
}

export interface CoachColumn {
  readonly element: HTMLElement;
  /** Writes every comment of the game and the mistakes list again; `refresh` or `select` then shows them. */
  setGame(review: GameReview, you: Color | null | undefined, badges: readonly (Badge | null)[],
    explanations: readonly Explanation[]): void;
  /**
   * Goes to a move of the game and shows its comment, with its arrow turned on. `isOnBoard` is false while the
   * board shows a line that starts at the move: call `showLine` then, for nothing is said about the game.
   */
  select(ply: number, isOnBoard: boolean): void;
  /** Shows the comment on a move of a line, and its better move as text once it is judged, until the next `select`. */
  showLine(comment: Coach, move: ReviewedMove | null): void;
  /** Shows the current comment again, leaving the arrow and an open side question as they are. */
  refresh(): void;
}

const SIDE_QUESTION: Coach = {
  tag: 'Game start', title: 'Which side were you?', text: 'Then I can show you your own mistakes.',
};

const button = (className: string, text: string, onClick: () => void) => {
  const node = el('button', { type: 'button', className }, text);
  node.addEventListener('click', onClick);
  return node;
};

// Screen readers repeat a live region whenever it is written, so unchanged text is left alone.
function setText(node: HTMLElement, text: string) {
  if (node.textContent !== text) node.textContent = text;
}

// The coach's picture, from the design handoff.
function avatar(): SVGElement {
  const dot = (cx: string, cy: string, r: string, fill: string) => svg('circle', { cx, cy, r, fill });
  const stroke = { fill: 'none', 'stroke-width': '4', 'stroke-linecap': 'round' };
  return svg('svg', { class: 'coach-avatar', width: '84', height: '96', viewBox: '0 0 84 96', 'aria-hidden': 'true' },
    svg('path', { d: 'M8 96V88Q8 78 18 78H20Q29 66 29 52H55Q55 66 64 78H66Q76 78 76 88V96Z', fill: '#1C7F63' }),
    dot('42', '32', '29', '#1C7F63'),
    dot('32', '30', '8', '#FFFFFF'), dot('54', '30', '8', '#FFFFFF'),
    dot('35', '31', '4', '#1D2321'), dot('57', '31', '4', '#1D2321'),
    svg('path', { d: 'M34 45Q44 53 53 44', stroke: '#FFFFFF', ...stroke }),
    svg('path', { d: 'M24 17Q29 11 36 14M49 13Q56 10 61 16', stroke: '#1D2321', ...stroke }));
}

function createSpeech() {
  const tag = el('div', { className: 'coach-tag' });
  const title = el('h2', { className: 'coach-title' });
  const text = el('p', { className: 'coach-text' });
  const element = el('div', { className: 'coach-speech' },
    el('div', { className: 'coach-head' }, avatar(), el('div', {}, el('div', { className: 'coach-name' }, 'Your coach'), tag)),
    el('div', { className: 'coach-bubble' }, title, text));
  element.setAttribute('aria-live', 'polite');
  return {
    element,
    say(coach: Coach) {
      setText(tag, coach.tag);
      setText(title, coach.title);
      setText(text, coach.text);
    },
  };
}

// The side question's answers, and the button that asks it again.
function createSideChoice(onAnswer: (you: Color | null) => void, onAsk: () => void) {
  const white = button('secondary', '', () => answer('w'));
  const black = button('secondary', '', () => answer('b'));
  const answers = el('div', { className: 'side-answers' }, white, black, button('secondary', 'Neither', () => answer(null)));
  const change = button('change-side', 'Change side', () => {
    onAsk();
    white.focus();      // the clicked button is gone now, so the keyboard needs a new place
  });
  function answer(you: Color | null) {
    onAnswer(you);
    change.focus();
  }
  return {
    elements: [answers, change],
    setNames(review: GameReview) {
      const { white: whiteName, black: blackName } = review.game;
      const isSameName = whiteName === blackName;     // "Anonymous" twice
      white.textContent = isSameName ? `${whiteName} (White)` : whiteName;
      black.textContent = isSameName ? `${blackName} (Black)` : blackName;
    },
    show(canChange: boolean, isAsking: boolean) {
      answers.hidden = !isAsking;
      change.hidden = !canChange || isAsking;
    },
  };
}

function createBetter(onArrow: (uci: string | null) => void) {
  const san = el('div', { className: 'better-san' });
  let better: string | null = null;
  let isShown = true;
  const toggle = button('better-toggle', '', () => draw(!isShown));
  const element = el('div', { className: 'better' },
    el('div', {}, el('div', { className: 'better-label' }, 'Better was'), san), toggle);
  function draw(show: boolean) {
    isShown = show;
    toggle.textContent = show ? 'Hide arrow' : 'Show on board';
    onArrow(show ? better : null);
  }
  return {
    element,
    /** In a line the better move is text only: the board shows the position after it. */
    show(move: ReviewedMove | undefined, isInLine: boolean) {
      better = betterMove(move);
      element.hidden = better === null;
      san.textContent = move?.bestSan ?? '';
      toggle.hidden = isInLine;
      if (!isInLine) draw(true);
    },
  };
}

function createMistakes(onPick: (ply: number) => void) {
  const list = el('div', { className: 'mistake-list coach-page' });
  const none = el('p', { className: 'quiet' }, 'No mistakes this game.');
  let plies: number[] = [];
  let rows: HTMLButtonElement[] = [];
  let shown: { review: GameReview; you: Color | null | undefined } | null = null;

  const row = ({ moves }: GameReview, ply: number) => {
    const move = moves[ply - 1];
    const node = button('mistake', '', () => onPick(ply));
    node.append(...markTags(move.label), el('span', {}, `Move ${Math.ceil(move.ply / 2)}, ${move.san}`));
    return node;
  };
  return {
    element: list,
    plies: () => plies,
    jumpFrom(ply: number) {
      const next = nextMistake(plies, ply);
      if (next !== null) onPick(next);
    },
    setGame(review: GameReview, you: Color | null | undefined) {
      if (shown?.review === review && shown.you === you) return;    // new badges must not take the focus from a row
      shown = { review, you };
      plies = playerMistakes(review.moves, you ?? null);
      rows = plies.map(ply => row(review, ply));
      list.replaceChildren(...(rows.length ? rows : [none]));
    },
    select(ply: number) {
      rows.forEach((node, i) => {
        if (plies[i] === ply) node.setAttribute('aria-current', 'true');
        else node.removeAttribute('aria-current');
      });
      const current = rows[plies.indexOf(ply)];
      if (current) keepVisible(list, current);
      else if (ply === 0) list.scrollTop = 0;
    },
  };
}

// The Moves and Mistakes buttons, and the page each one opens. Without a side there are no mistakes to
// list, so the buttons are hidden and the Moves page shows.
function createPages(summary: HTMLElement, mistakes: HTMLElement, onOpen: () => void) {
  const moves = button('secondary', 'Moves', () => open(false));
  const list = button('secondary', '', () => open(true));
  const buttons = el('div', { className: 'page-buttons' }, moves, list);
  buttons.setAttribute('role', 'group');
  buttons.setAttribute('aria-label', 'Coach pages');
  function open(isMistakes: boolean) {
    summary.hidden = isMistakes;
    mistakes.hidden = !isMistakes;
    moves.setAttribute('aria-pressed', String(!isMistakes));
    list.setAttribute('aria-pressed', String(isMistakes));
    onOpen();
  }
  return {
    elements: [buttons, summary, mistakes],
    setGame(isNew: boolean, you: Color | null | undefined, count: number) {
      buttons.hidden = !you;
      list.textContent = `Mistakes (${count})`;
      if (isNew || !you) open(false);
    },
  };
}

/** `summary` is the Moves page. */
export function createCoachColumn({ onPick, onArrow, onSide }: CoachHandlers, summary: HTMLElement): CoachColumn {
  let game: { review: GameReview; you: Color | null | undefined; comments: readonly Coach[] } | null = null;
  let ply = 0;
  let line: Coach | null = null;        // the comment on a line's move, in place of the game's
  let isAskingAgain = false;

  const speech = createSpeech();
  const better = createBetter(onArrow);
  const mistakes = createMistakes(onPick);
  const pages = createPages(summary, mistakes.element, () => mistakes.select(ply));
  const jump = button('jump', 'Jump to next mistake', () => mistakes.jumpFrom(ply));
  const side = createSideChoice(you => { isAskingAgain = false; onSide(you); }, () => { isAskingAgain = true; refresh(); });

  function refresh() {
    if (!game) return;
    const isAsking = ply === 0 && (isAskingAgain || (game.you === undefined && !line));
    speech.say(isAsking ? SIDE_QUESTION : line ?? game.comments[ply - 1] ?? startCoach(game.review, game.you ?? null));
    side.show(ply === 0 && !isAnalysis(game.review), isAsking);
    jump.hidden = mistakes.plies().length === 0;
    mistakes.select(ply);
  }

  return {
    element: el('div', { className: 'coach-column' },
      el('div', { className: 'card coach-card' }, speech.element, ...side.elements, better.element, ...pages.elements, jump)),
    setGame(review, you, badges, explanations) {
      const isNew = game?.review !== review;
      game = { review, you, comments: coachGame(review, you ?? null, badges, explanations) };
      side.setNames(review);
      mistakes.setGame(review, you);
      pages.setGame(isNew, you, mistakes.plies().length);
      if (isAnalysis(review)) summary.hidden = true;     // there is no game to count
    },
    select(next, isOnBoard) {
      ply = next;
      line = null;
      isAskingAgain = false;
      if (!isOnBoard) return;
      better.show(game?.review.moves[ply - 1], false);
      refresh();
    },
    showLine(comment, move) {
      line = comment;
      better.show(move ?? undefined, true);
      refresh();
    },
    refresh,
  };
}

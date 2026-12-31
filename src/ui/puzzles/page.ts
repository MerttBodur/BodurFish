import { type Move } from 'chess.js';
import type { Key } from 'chessground/types';
import { CATEGORIES, DIFFICULTIES, PHASES, TACTICS, puzzleMove, readPuzzle,
  type Category, type Difficulty, type Puzzle, type PuzzleData } from '../../core/puzzles';
import { isCheck, legalMoves } from '../../core/lines';
import type { Completion } from '../../storage/completion';
import { el } from '../loadScreen';
import { createPlainBoard } from '../review/plainBoard';
import { playSound, soundOf } from '../review/sounds';

const REPLY_MS = 400;
const names: Record<Category, string> = {
  opening: 'Opening', middlegame: 'Middlegame', endgame: 'Endgame',
  mate: 'Mate', fork: 'Fork', pin: 'Pin', skewer: 'Skewer', sacrifice: 'Sacrifice',
};

const source: Record<PuzzleData['origin'], string> = {
  lichess: 'Lichess', pgn: 'BodurFish · Game archive',
  stockfish: 'BodurFish · Stockfish', maia: 'BodurFish · Maia-3',
};

export function createPuzzlesPage(loadCatalog: () => Promise<readonly PuzzleData[]>, progress: Completion) {
  const element = el('section', { className: 'puzzles', hidden: true, ariaLabel: 'Puzzles' });
  let categories: Map<Category, PuzzleData[]> | null = null;
  let loading: object | null = null;
  let category: Category = 'opening';
  let difficulty: Difficulty | '' = '';
  let puzzle: Puzzle | null = null;
  let played = 0;
  let waiting = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let board: ReturnType<typeof createPlainBoard> | undefined;

  const button = (label: string, action: () => void, className = '') => {
    const node = el('button', { type: 'button', className }, label);
    node.addEventListener('click', action);
    return node;
  };
  const focus = (heading: HTMLElement) => heading.focus({ preventScroll: true });
  const heading = (name: string) => el('h2', { tabIndex: -1, className: 'puzzles-title' }, name);

  function stopPuzzle() {
    clearTimeout(timer);
    waiting = false;
    puzzle = null;
    if (board) {
      board.setMovable(new Map(), board.orientation());
      board.cancelMove();
    }
  }

  function stop() {
    loading = null;
    stopPuzzle();
  }

  function categoryGroup(title: string, group: readonly Category[]) {
    const done = progress.finished();
    const cards = group.map(key => {
      const pool = categories?.get(key) ?? [];
      const count = pool.filter(item => done.has(item.id)).length;
      const card = el('button', { type: 'button', className: 'puzzle-card', disabled: !pool.length },
        el('strong', {}, names[key]), el('span', {}, count + ' of ' + pool.length + ' solved'));
      card.addEventListener('click', () => open(key));
      return card;
    });
    return el('section', {}, el('h3', {}, title), el('div', { className: 'puzzle-cards' }, ...cards));
  }

  function show() {
    stop();
    const title = heading('Puzzles');
    window.scrollTo(0, 0);
    if (categories) {
      element.replaceChildren(title, categoryGroup('Game phase', PHASES), categoryGroup('Tactics', TACTICS));
      focus(title);
      return;
    }

    const pending = loading = {};
    const status = el('p', {}, 'Loading puzzles…');
    status.setAttribute('role', 'status');
    element.replaceChildren(title, status);
    focus(title);
    void loadCatalog().then(catalog => {
      if (loading !== pending) return;
      categories = new Map(CATEGORIES.map(category => [category, catalog.filter(puzzle => puzzle.categories.includes(category))]));
      show();
    }, () => {
      if (loading !== pending) return;
      loading = null;
      status.textContent = 'Puzzles could not load. Reload the page to try again.';
    });
  }

  const title = heading('');
  const message = el('p', { className: 'puzzle-message' });
  message.setAttribute('role', 'status');
  const details = el('p', { className: 'puzzle-details' });
  const solution = el('p', { className: 'puzzle-solution', hidden: true });
  const credit = el('p', { className: 'puzzle-credit' });
  const reveal = button('Show solution', showSolution, 'secondary');
  const next = button('Next puzzle', () => pick(puzzle?.data.id));
  const filter = el('select', { ariaLabel: 'Difficulty' }, el('option', { value: '' }, 'All difficulties'),
    ...DIFFICULTIES.map(value => el('option', { value }, value)));
  filter.addEventListener('change', () => {
    difficulty = filter.value as Difficulty | '';
    pick();
  });

  function open(key: Category) {
    category = key;
    difficulty = '';
    filter.value = '';
    title.textContent = names[key];
    board ??= createPlainBoard({ onMove });
    board.element.setAttribute('role', 'group');
    element.replaceChildren(
      button('All categories', show, 'secondary puzzle-back'),
      el('div', { className: 'puzzle-play' }, board.element,
        el('div', { className: 'card puzzle-panel' }, title,
          el('label', { className: 'puzzle-filter' }, el('span', {}, 'Difficulty'), filter),
          details, message, solution, el('div', { className: 'puzzle-actions' }, reveal, next), credit)));
    pick();
    window.scrollTo(0, 0);
    focus(title);
  }

  function pick(after?: string) {
    stopPuzzle();
    const pool = (categories?.get(category) ?? []).filter(item => !difficulty || item.difficulty === difficulty);
    const offset = after ? pool.findIndex(item => item.id === after) + 1 : 0;
    const order = [...pool.slice(offset), ...pool.slice(0, offset)];
    const done = progress.finished();
    const entry = order.find(item => !done.has(item.id) && item.id !== after)
      ?? order.find(item => item.id !== after) ?? order[0];
    solution.hidden = true;
    reveal.disabled = !entry;
    next.disabled = !entry || pool.length < 2;
    board!.element.hidden = !entry;
    if (!entry) {
      message.textContent = 'No puzzles at this difficulty.';
      details.textContent = '';
      credit.textContent = '';
      return;
    }
    puzzle = readPuzzle(entry);
    played = 0;
    const color = puzzle.setup.color === 'w' ? 'Black' : 'White';
    message.textContent = color + ' to move. Find the best move.';
    details.textContent = entry.difficulty + (entry.rating === undefined ? '' : ' · Lichess ' + entry.rating);
    credit.replaceChildren(entry.origin === 'lichess' && entry.provenance
      ? el('a', { href: entry.provenance, target: '_blank', rel: 'noopener' }, source.lichess)
      : document.createTextNode(source[entry.origin]));
    render(puzzle.setup);
  }

  function render(move: Move) {
    if (!puzzle || !board) return;
    const turn = move.after.split(' ')[1] === 'w' ? 'white' : 'black';
    board.setOrientation(puzzle.setup.color === 'w' ? 'black' : 'white');
    board.show(move.after, [move.from as Key, move.to as Key], isCheck(move.after) && turn);
    const active = !waiting && played < puzzle.moves.length;
    board.setMovable(active ? legalMoves(move.after) : new Map(), turn);
    board.element.setAttribute('aria-label', 'Puzzle board after ' + move.san);
  }

  function onMove(uci: string) {
    if (!puzzle || waiting || played >= puzzle.moves.length) return;
    const current = puzzle;
    const correct = puzzleMove(current.moves[played], uci);
    if (!correct) {
      render(current.moves[played - 1] ?? current.setup);
      message.textContent = 'Try another move.';
      return;
    }
    played++;
    playSound(soundOf({ san: correct.san, captured: correct.captured !== undefined }));
    if (played === current.moves.length || correct.san.endsWith('#')) {
      played = current.moves.length;
      render(correct);
      message.textContent = 'Solved.';
      progress.finish(current.data.id);
      return;
    }
    waiting = true;
    render(correct);
    message.textContent = 'Correct. Waiting for the reply…';
    timer = setTimeout(() => {
      if (puzzle !== current) return;
      const reply = current.moves[played++];
      waiting = false;
      playSound(soundOf({ san: reply.san, captured: reply.captured !== undefined }));
      render(reply);
      message.textContent = 'Find the next move.';
    }, REPLY_MS);
  }

  function showSolution() {
    if (!puzzle) return;
    clearTimeout(timer);
    waiting = false;
    played = puzzle.moves.length;
    render(puzzle.moves.at(-1)!);
    message.textContent = 'Solution shown.';
    solution.textContent = puzzle.moves.map((move, i) => {
      const number = move.before.split(' ')[5];
      if (move.color === 'w') return number + '. ' + move.san;
      return i === 0 ? number + '… ' + move.san : move.san;
    }).join(' ');
    solution.hidden = false;
    reveal.disabled = true;
  }

  return { element, show, stop };
}

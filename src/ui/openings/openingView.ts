// One opening: its idea and its lessons, with the position of the chosen one on the board.
import type { Course, Lesson } from '../../core/lessons';
import { el } from '../loadScreen';
import { movesText } from '../review/format';
import { createMiniBoard } from './miniBoard';

export interface OpeningHandlers {
  onStart(lesson: Lesson): void;
  onAll(): void;
}

function check(): HTMLElement {
  const node = el('span', { className: 'lesson-done' }, '✓');
  node.setAttribute('role', 'img');
  node.setAttribute('aria-label', 'finished');
  return node;
}

function lessonButton(lesson: Lesson, isDone: boolean, onChoose: () => void): HTMLButtonElement {
  const node = el('button', { type: 'button', className: 'lesson-choice' },
    el('span', { className: 'lesson-name' }, lesson.name), ' ', ...(isDone ? [check(), ' '] : []),
    el('span', { className: 'lesson-moves' }, movesText(lesson.shows)));
  node.addEventListener('click', onChoose);
  return node;
}

export function openingView(course: Course, finished: ReadonlySet<string>, { onStart, onAll }: OpeningHandlers): HTMLElement {
  const { lessons, side } = course;
  const board = el('div', {});
  let chosen = lessons.find(({ id }) => !finished.has(id)) ?? lessons[0];
  const buttons = lessons.map(lesson => lessonButton(lesson, finished.has(lesson.id), () => choose(lesson)));
  function choose(lesson: Lesson) {
    chosen = lesson;
    board.replaceChildren(createMiniBoard(lesson.shows, side));
    buttons.forEach((node, i) => node.setAttribute('aria-pressed', String(lessons[i] === lesson)));
  }
  choose(chosen);

  const all = el('button', { type: 'button', className: 'secondary all-openings' }, 'All openings');
  all.addEventListener('click', onAll);
  const start = el('button', { type: 'button' }, 'Start lesson');
  start.addEventListener('click', () => onStart(chosen));
  return el('div', {}, all, el('div', { className: 'lesson' }, board,
    el('section', { className: 'lesson-panel card' }, el('h2', { tabIndex: -1 }, course.name), el('p', {}, course.idea),
      el('div', { className: 'lesson-choices' }, ...buttons), start)));
}

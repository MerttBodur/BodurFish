// The Openings page: one card per opening, in groups.
import type { Course, CourseGroup } from '../../core/lessons';
import { el } from '../loadScreen';
import { createMiniBoard } from './miniBoard';

const GROUPS: readonly [CourseGroup, string][] = [
  ['white', 'You play White'],
  ['black-e4', 'You play Black against 1. e4'],
  ['black-d4', 'You play Black against 1. d4'],
];

export function lessonCount({ lessons }: Course, finished: ReadonlySet<string>): string {
  const done = lessons.filter(({ id }) => finished.has(id)).length;
  if (done > 0) return `${done} of ${lessons.length} done`;
  return lessons.length === 1 ? '1 lesson' : `${lessons.length} lessons`;
}

function card(course: Course, finished: ReadonlySet<string>, onOpen: (course: Course) => void): HTMLElement {
  const node = el('button', { type: 'button', className: 'opening-card' },
    createMiniBoard(course.lessons[0].shows, course.side),
    el('span', { className: 'opening-name' }, course.name), ' ',
    el('span', {}, course.idea), ' ',
    el('span', { className: 'opening-count' }, lessonCount(course, finished)));
  node.addEventListener('click', () => onOpen(course));
  return node;
}

export function openingCards(courses: readonly Course[], finished: ReadonlySet<string>,
  onOpen: (course: Course) => void): HTMLElement {
  const groups = GROUPS.map(([group, title]) => [title, courses.filter(course => course.group === group)] as const);
  return el('div', {}, el('h2', { className: 'openings-title', tabIndex: -1 }, 'Openings'),
    ...groups.filter(([, own]) => own.length > 0).flatMap(([title, own]) => [
      el('h3', {}, title),
      el('div', { className: 'opening-cards' }, ...own.map(course => card(course, finished, onOpen))),
    ]));
}

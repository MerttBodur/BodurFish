// The Openings page and its three views: the cards, one opening, and one lesson.
import type { Course, Lesson } from '../../core/lessons';
import type { LineAnalyst } from '../../engine/lineAnalyst';
import type { LessonProgress } from '../../storage/lessonProgress';
import { el } from '../loadScreen';
import { createLessonView, type LessonView } from './lessonView';
import { openingCards } from './openingCards';
import { openingView } from './openingView';

export interface OpeningsPage {
  readonly element: HTMLElement;
  /** Shows the cards. The page must be on screen already. */
  show(): void;
  stop(): void;
}

export interface OpeningsDeps {
  courses: readonly Course[];
  progress: LessonProgress;
  analyst: LineAnalyst;
  onAnalyze(fen: string): void;
}

export function createOpeningsPage({ courses, progress, analyst, onAnalyze }: OpeningsDeps): OpeningsPage {
  const element = el('section', { className: 'openings', hidden: true });
  element.setAttribute('aria-label', 'Openings');
  let running: { course: Course; lesson: Lesson } | null = null;
  let lessonView: LessonView | null = null;       // made for the first lesson, for its board

  const stop = () => {
    lessonView?.stop();
    running = null;
  };
  function show(view: HTMLElement) {
    stop();
    element.replaceChildren(view);
    window.scrollTo(0, 0);
    view.querySelector('h2')?.focus({ preventScroll: true });
  }
  const showCards = () => show(openingCards(courses, progress.finished(), showOpening));
  const showOpening = (course: Course) =>
    show(openingView(course, progress.finished(), { onStart: lesson => start(course, lesson), onAll: showCards }));

  function start(course: Course, lesson: Lesson) {
    lessonView ??= createLessonView({ onFinish: progress.finish, onNext: startNext, onAnalyze, onAll: showCards }, analyst);
    show(lessonView.element);
    running = { course, lesson };
    lessonView.show(course, lesson, lesson !== course.lessons.at(-1));
  }
  function startNext() {
    if (!running) return;
    const { course, lesson } = running;
    const next = course.lessons[course.lessons.indexOf(lesson) + 1];
    if (next) start(course, next);
  }

  return { element, show: showCards, stop };
}

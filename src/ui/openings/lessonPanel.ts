// What stands beside the board in a lesson: the reasons, the next move, the plan at the end, and the buttons.
import { isFinished, isLearnersTurn, moveCount, stepBack } from '../../core/lessonPlay';
import type { Lesson, LessonMove } from '../../core/lessons';
import { el } from '../loadScreen';

const WIKIBOOKS = 'https://en.wikibooks.org/wiki/';
const LICENSE = 'https://creativecommons.org/licenses/by-sa/4.0/';
const COLOR_NAME = { w: 'White', b: 'Black' };

export interface PanelState {
  /** The name of the opening. */
  opening: string;
  lesson: Lesson;
  played: number;
  /** What the coach says about a move that was not the lesson's. */
  other: { text: string; verdict: string | null } | null;
  /** The other move is still on the board. */
  isAway: boolean;
  hasNext: boolean;
}

export interface PanelHandlers {
  onPlay(): void;
  onBack(): void;
  onRestart(): void;
  onNext(): void;
  onAnalyze(): void;
  onAll(): void;
}

export interface LessonPanel {
  readonly element: HTMLElement;
  show(state: PanelState): void;
  focusHeading(): void;
}

const button = (text: string, className: string, onClick: () => void) => {
  const node = el('button', { type: 'button', className }, text);
  node.addEventListener('click', onClick);
  return node;
};

/** Writes a text, or hides its place when there is none. Unchanged text is left alone: screen readers would repeat it. */
function setText(node: HTMLElement, text: string | null) {
  node.hidden = text === null;
  if (text !== null && node.textContent !== text) node.textContent = text;
}

// Still reachable with the keyboard, so that the focus stays where it is.
const setOff = (node: HTMLButtonElement, isOff: boolean) => node.setAttribute('aria-disabled', String(isOff));

const saidText = (move: LessonMove, lesson: Lesson) =>
  `${move.color === lesson.side ? 'You' : COLOR_NAME[move.color]}: ${move.san}. ${move.why}`;

function nowText({ lesson, played }: PanelState): string | null {
  if (isFinished(lesson, played)) return null;
  const { san, color } = lesson.moves[played];
  if (isLearnersTurn(lesson, played)) return `Now play ${san}.`;
  return `${COLOR_NAME[color]} ${played === 0 ? 'plays' : 'answers'}…`;
}

const link = (href: string, text: string) => el('a', { href, target: '_blank', rel: 'noopener' }, text);
const pageUrl = (title: string) => WIKIBOOKS + encodeURI(title.replaceAll(' ', '_'));

function credit({ sources, isPartly }: Lesson): (Node | string)[] {
  const pages = sources.flatMap((title, i) => [i > 0 ? ', ' : '', link(pageUrl(title), title.split('/').at(-1)!)]);
  return [`${isPartly ? 'Partly based' : 'Based'} on Wikibooks: `, ...pages, ' (changed), ', link(LICENSE, 'CC BY-SA 4.0')];
}

// The texts, in one live region.
function createTalk() {
  const line = (className: string) => el('p', { className, hidden: true });
  const intro = line('lesson-intro');
  const said = [line('lesson-said'), line('lesson-said')];
  const now = line('lesson-now');
  const why = line('lesson-why');
  const comment = line('');
  const verdict = line('lesson-verdict');
  const reminder = line('');
  const other = el('div', { className: 'lesson-other', hidden: true }, comment, verdict, reminder);
  const planHead = el('h3', { tabIndex: -1 }, 'The plan');
  const next = el('ul', {});
  const watch = line('lesson-watch');
  const plan = el('div', { className: 'lesson-plan', hidden: true }, planHead, next, watch);
  const element = el('div', { className: 'lesson-talk' }, intro, ...said, now, why, other, plan);
  element.setAttribute('aria-live', 'polite');

  return {
    element,
    planHead,
    show(state: PanelState) {
      const { lesson, played } = state;
      const { moves } = lesson;
      const hasLearnerMoved = moves.slice(0, played).some(({ color }) => color === lesson.side);
      setText(intro, hasLearnerMoved ? null : lesson.intro);
      const last = moves.slice(Math.max(0, played - 2), played);
      said.forEach((node, i) => setText(node, last[i] ? saidText(last[i], lesson) : null));
      const isTurn = isLearnersTurn(lesson, played);
      setText(now, nowText(state));
      setText(why, isTurn ? moves[played].why : null);
      other.hidden = !state.other;
      setText(comment, state.other?.text ?? null);
      setText(reminder, state.other && isTurn ? `In this lesson the move is ${moves[played].san}.` : null);
      setText(verdict, state.other?.verdict ?? null);
      const isEnd = isFinished(lesson, played);
      if (isEnd && plan.hidden) next.replaceChildren(...lesson.plan.next.map(text => el('li', {}, text)));
      setText(watch, `Watch out: ${lesson.plan.watch}`);
      plan.hidden = !isEnd;
    },
  };
}

export function createLessonPanel(handlers: PanelHandlers): LessonPanel {
  const heading = el('h2', { tabIndex: -1 });
  const count = el('p', { className: 'lesson-count' });
  const bar = el('progress', {});
  bar.setAttribute('aria-hidden', 'true');           // the count says the same
  const talk = createTalk();
  const play = button('Play it for me', '', handlers.onPlay);
  const next = button('Next lesson', '', handlers.onNext);
  const analyze = button('Open on the Analyze board', 'secondary', handlers.onAnalyze);
  const all = button('All openings', 'secondary', handlers.onAll);
  const back = button('Back', 'secondary', handlers.onBack);
  const restart = button('Start again', 'secondary', handlers.onRestart);
  const source = el('p', { className: 'lesson-credit' });
  let shown: Lesson | null = null;

  return {
    element: el('section', { className: 'lesson-panel card' }, heading, count, bar, talk.element,
      el('div', { className: 'lesson-buttons' }, play, next, analyze, all, back, restart), source),
    show(state) {
      const { opening, lesson, played, isAway, hasNext } = state;
      if (lesson !== shown) {
        shown = lesson;
        heading.textContent = `${opening} · ${lesson.name}`;
        source.replaceChildren(...credit(lesson));
      }
      const { move, total } = moveCount(lesson, played);
      count.textContent = `Move ${move} of ${total}`;
      bar.max = lesson.moves.length;
      bar.value = played;
      talk.show(state);

      const isEnd = isFinished(lesson, played);
      const hadFocus = document.activeElement === play;
      play.hidden = isEnd;
      setOff(play, isAway || !isLearnersTurn(lesson, played));
      setOff(back, !isAway && stepBack(lesson, played) === null);
      next.hidden = !isEnd || !hasNext;
      analyze.hidden = !isEnd;
      all.hidden = !isEnd;
      if (isEnd && hadFocus) talk.planHead.focus();   // the button is gone; one more Enter must not start something
    },
    focusHeading: () => heading.focus({ preventScroll: true }),
  };
}

// The opening lessons: what a data file in src/data/lessons/ holds, and the lessons read from it.
import { Chess, DEFAULT_POSITION } from 'chess.js';
import type { Color, ParsedMove } from './types';

export type CourseGroup = 'white' | 'black-e4' | 'black-d4';

export interface MoveData {
  san: string;
  why: string;
  /** In neither the Lichess opening list nor Wikibooks: not theory. */
  own?: true;
}
export interface LessonPlan { next: string[]; watch: string }
export interface LessonData {
  id: string;
  name: string;
  /** How many moves of the main idea come first; 0 for the main idea itself. */
  after: number;
  /** How the position came about; a variant must have it. */
  intro?: string;
  /** The position in the lesson list, as moves from the start: "e4 e5 Nf3". */
  shows: string;
  moves: MoveData[];
  plan: LessonPlan;
  /** Titles of Wikibooks pages. */
  sources: string[];
  /** BodurFish wrote some of the reasons itself. */
  partly?: true;
}
/** `share` is how many of 100 games start this way. */
export interface CourseData { id: string; name: string; group: CourseGroup; share: number; idea: string; lessons: LessonData[] }

export interface LessonMove extends ParsedMove { why: string; isOwn: boolean }
export interface Lesson {
  id: string;                          // "italian-game/main"
  name: string;
  side: Color;                         // the learner's
  intro: string | null;
  before: readonly ParsedMove[];       // played before the lesson starts
  startFen: string;
  moves: readonly LessonMove[];
  shows: readonly ParsedMove[];
  plan: LessonPlan;
  sources: readonly string[];
  isPartly: boolean;
}
export interface Course {
  id: string;
  name: string;
  group: CourseGroup;
  share: number;
  idea: string;
  side: Color;
  lessons: readonly Lesson[];
}

export const MAX_TEXT = 160;

function playSans(sans: readonly string[], id: string): ParsedMove[] {
  const chess = new Chess();
  return sans.map((san, i) => {
    try {
      const m = chess.move(san, { strict: true });
      return {
        ply: i + 1, color: m.color, san: m.san, uci: m.lan,
        fenBefore: m.before, fenAfter: m.after, captured: m.captured !== undefined,
      };
    } catch {
      throw new Error(`${id}: the move ${san} cannot be played`);
    }
  });
}

function checkText(text: string, what: string) {
  if (!text.trim()) throw new Error(`${what} has no text`);
  if (text.length > MAX_TEXT) throw new Error(`${what} is longer than ${MAX_TEXT} characters`);
}

function checkTexts(data: LessonData, id: string) {
  if (data.after > 0 && !data.intro) throw new Error(`${id} has no intro`);
  if (data.sources.length === 0) throw new Error(`${id} has no source`);
  if (data.intro !== undefined) checkText(data.intro, `${id}: the intro`);
  data.moves.forEach(({ san, why }) => checkText(why, `${id}: ${san}`));
  data.plan.next.forEach((text) => checkText(text, `${id}: the plan`));
  checkText(data.plan.watch, `${id}: the warning`);
}

function readLesson(data: LessonData, mainSans: readonly string[], courseId: string, side: Color): Lesson {
  const id = `${courseId}/${data.id}`;
  checkTexts(data, id);
  if (data.after > 0 && data.moves[0]?.san === mainSans[data.after]) {
    throw new Error(`${id} repeats ${mainSans[data.after]} of the main idea`);
  }
  const all = playSans([...mainSans.slice(0, data.after), ...data.moves.map(({ san }) => san)], id);
  const shown = data.shows.split(' ');
  if (shown.some((san, i) => all[i]?.san !== san)) throw new Error(`${id}: "shows" is not on the way`);
  const before = all.slice(0, data.after);
  return {
    id, side, before,
    name: data.name,
    intro: data.intro ?? null,
    startFen: before.at(-1)?.fenAfter ?? DEFAULT_POSITION,
    moves: data.moves.map(({ why, own }, i) => ({ ...all[data.after + i], why, isOwn: own === true })),
    shows: all.slice(0, shown.length),
    plan: data.plan,
    sources: data.sources,
    isPartly: data.partly === true,
  };
}

/** Throws an `Error` naming the lesson and the move when the file is broken. The first lesson is the main idea. */
export function readCourse({ lessons, ...course }: CourseData): Course {
  const side: Color = course.group === 'white' ? 'w' : 'b';
  const mainSans = lessons[0].moves.map(({ san }) => san);
  return { ...course, side, lessons: lessons.map((lesson) => readLesson(lesson, mainSans, course.id, side)) };
}

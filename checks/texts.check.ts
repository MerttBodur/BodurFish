// Prints every text of the lessons beside the facts of the squares it names, and writes all texts to
// lesson-texts.html. A person compares them: nothing here can tell whether a sentence is true.
import { writeFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { Lesson } from '../src/core/lessons';
import { chosenCourses, squareFacts, textsPage } from './lessonTexts';

const PAGE = new URL('../lesson-texts.html', import.meta.url);

function withFacts(label: string, text: string, fen: string): string[] {
  return [`  ${label}: ${text}`, ...squareFacts(fen, text).map(fact => `      ${fact}`)];
}

function report(lesson: Lesson): string {
  const end = lesson.moves[lesson.moves.length - 1].fenAfter;
  return [
    `\n${lesson.id} (${lesson.name})`,
    ...(lesson.intro ? withFacts('intro', lesson.intro, lesson.startFen) : []),
    ...lesson.moves.flatMap(m => withFacts(m.san, m.why, m.fenAfter)),
    ...lesson.plan.next.flatMap(text => withFacts('plan', text, end)),
    ...withFacts('watch out', lesson.plan.watch, end),
  ].join('\n');
}

test('the texts beside the board', () => {
  const courses = chosenCourses();
  const lessons = courses.flatMap(c => c.lessons);
  // Not console.log: Vitest hides it for a passing test in some terminals, and these lines are the point.
  process.stdout.write(`${lessons.map(report).join('\n')}\n`);
  writeFileSync(PAGE, textsPage(courses));
  expect(lessons.length).toBeGreaterThan(0);
});

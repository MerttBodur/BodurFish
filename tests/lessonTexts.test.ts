// The tools for reading and checking the texts of the lessons.
import { afterEach, expect, test, vi } from 'vitest';
import { chosenCourses, squareFacts, textsPage } from '../checks/lessonTexts';
import { COURSES } from '../src/core/courses';
import { readCourse } from '../src/core/lessons';
import { courseData } from './support/course';

const FEN = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';

afterEach(() => { vi.unstubAllEnvs(); });

test('every named square says what stands there and who attacks it', () =>
  expect(squareFacts(FEN, 'The knight protects the pawn on e5 and looks at d4 too.')).toEqual([
    'e5: black pawn; White: f3; Black: c6', 'd4: empty; White: f3; Black: c6 e5']));

test('a square is named once, and a text without squares has no facts', () => {
  expect(squareFacts(FEN, 'From e5 to e5.')).toHaveLength(1);
  expect(squareFacts(FEN, 'White castles.')).toEqual([]);
});

test('the reading page has every text and shows signs as they are', () => {
  const page = textsPage([readCourse({ ...courseData, idea: 'A <b> & c' })]);
  expect(page).toContain('A &lt;b&gt; &amp; c');
  for (const text of ['Two Knights Defense', 'White has played the bishop to c4.', 'The reason for Be7.', 'The pawn on e4 needs care.'])
    expect(page).toContain(text);
});

test('LESSONS gives each opening once, in the order of the site', () => {
  const backwards = [...COURSES].reverse();
  vi.stubEnv('LESSONS', [...backwards, ...backwards].map(c => c.id).join(','));
  expect(chosenCourses()).toEqual(COURSES);
});

test('LESSONS chooses the openings by their ids', () => {
  vi.stubEnv('LESSONS', '');
  expect(chosenCourses()).toEqual(COURSES);
  vi.stubEnv('LESSONS', 'italian-game');
  expect(chosenCourses().map(c => c.id)).toEqual(['italian-game']);
  vi.stubEnv('LESSONS', 'italian-game,no-such-opening');
  expect(() => chosenCourses()).toThrow('No opening is called no-such-opening');
});

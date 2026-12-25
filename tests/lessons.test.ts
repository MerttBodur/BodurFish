import { DEFAULT_POSITION } from 'chess.js';
import { expect, test } from 'vitest';
import { inOrder } from '../src/core/courses';
import { readCourse, type CourseData, type LessonData } from '../src/core/lessons';
import { blackData, courseData } from './support/course';

const change = (i: number, news: Partial<LessonData>): CourseData =>
  ({ ...courseData, lessons: courseData.lessons.map((l, at) => (at === i ? { ...l, ...news } : l)) });

test('a variant starts after the moves it shares with the main idea', () => {
  const [main, knights] = readCourse(courseData).lessons;
  expect(main).toMatchObject({ id: 'italian-game/main', side: 'w', intro: null, before: [], startFen: DEFAULT_POSITION, isPartly: false });
  expect(main.moves[0]).toMatchObject({ san: 'e4', uci: 'e2e4', ply: 1, color: 'w', why: 'The reason for e4.' });
  expect(knights.before.map(m => m.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']);
  expect(knights.moves[0]).toMatchObject({ san: 'Nf6', uci: 'g8f6', ply: 6, color: 'b', isOwn: false });
  expect(knights.startFen).toBe(knights.before[4].fenAfter);
  expect(knights.shows.at(-1)!.san).toBe('Nf6');
});

test('the learner has the side of the group', () => expect(readCourse(blackData).side).toBe('b'));

test.each<[string, CourseData, RegExp]>([
  ['an illegal move', change(0, { moves: [{ san: 'e5', why: 'No.' }] }), /italian-game\/main.*e5/],
  ['a move without a reason', change(0, { moves: [{ san: 'e4', why: ' ' }] }), /italian-game\/main.*e4/],
  ['a reason that is too long', change(0, { moves: [{ san: 'e4', why: 'x'.repeat(161) }] }), /160/],
  ['a plan that is too long', change(0, { plan: { next: ['x'.repeat(161)], watch: 'Nothing.' } }), /160/],
  ['a variant without an intro', change(1, { intro: undefined }), /intro/],
  ['a variant that repeats the main idea',
    change(1, { moves: [{ san: 'Bc5', why: 'It looks at f2.' }], shows: 'e4 e5' }), /two-knights.*repeats/],
  ['a shown position that is not on the way', change(1, { shows: 'd4 d5' }), /shows/],
  ['no source', change(0, { sources: [] }), /source/],
])('refuses %s', (_, data, message) => expect(() => readCourse(data)).toThrow(message));

test('the most played opening of a group comes first', () => {
  const less = readCourse({ ...courseData, id: 'less', share: 1 });
  expect(inOrder([readCourse(blackData), less, readCourse(courseData)]).map(c => c.id))
    .toEqual(['italian-game', 'less', 'caro-kann-defense']);
});

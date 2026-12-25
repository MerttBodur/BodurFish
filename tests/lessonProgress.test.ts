import { expect, test } from 'vitest';
import { createLessonProgress } from '../src/storage/lessonProgress';

const KEY = 'bodurfish.lessons';

function memory(value?: string): Storage {
  let kept = new Map(value === undefined ? [] : [[KEY, value]]);
  return {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, next: string) => { kept = new Map([...kept, [key, next]]); },
  } as Storage;
}

test('finished lessons are kept for the next visit', () => {
  const storage = memory();
  const progress = createLessonProgress(storage);
  progress.finish('a/main');
  progress.finish('a/main');
  expect([...progress.finished()]).toEqual(['a/main']);
  expect([...createLessonProgress(storage).finished()]).toEqual(['a/main']);
});

test('a lesson finished in another tab is kept too', () => {
  const storage = memory();
  const [one, two] = [createLessonProgress(storage), createLessonProgress(storage)];
  one.finish('a/main');
  two.finish('b/main');
  expect([...createLessonProgress(storage).finished()].sort()).toEqual(['a/main', 'b/main']);
});

test.each(['{', '5', 'null', '"x"', '{"a":1}'])('a damaged value %s counts as nothing', value => {
  const progress = createLessonProgress(memory(value));
  expect(progress.finished().size).toBe(0);
  progress.finish('a/main');
  expect(progress.finished().has('a/main')).toBe(true);
});

test('only lesson names are read', () =>
  expect([...createLessonProgress(memory('[1,null,"a/main"]')).finished()]).toEqual(['a/main']));

const broken = {
  getItem() { throw new Error('blocked'); },
  setItem() { throw new Error('blocked'); },
} as unknown as Storage;

test.each([['no storage', null], ['a blocked storage', broken]])('with %s a check lasts until the page is closed', (_, storage) => {
  const progress = createLessonProgress(storage);
  progress.finish('a/main');
  expect(progress.finished().has('a/main')).toBe(true);
});

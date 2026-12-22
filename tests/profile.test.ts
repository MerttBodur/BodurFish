import { expect, test } from 'vitest';
import { loadProfile, saveProfile, type Profile } from '../src/storage/profile';

const memory = (initial?: string) => {
  const data = new Map<string, string>();
  if (initial !== undefined) data.set('bodurfish.profile', initial);
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};
const profile: Profile = { rating: 1500, source: 'lichess', names: ['DrNykterstein'] };
const throwing = () => { throw new Error('denied'); };

test('a saved profile loads again', () => {
  const store = memory();
  expect(saveProfile(profile, store)).toBe(true);
  expect(loadProfile(store)).toEqual(profile);
});

test('null for a missing key', () => {
  expect(loadProfile(memory())).toBeNull();
});

test.each([
  ['text that is not JSON', 'not json'],
  ['JSON null', 'null'],
  ['a rating of 3301', JSON.stringify({ ...profile, rating: 3301 })],
  ['a rating of 1500.5', JSON.stringify({ ...profile, rating: 1500.5 })],
  ['an unknown source', JSON.stringify({ ...profile, source: 'fics' })],
  ['names that is not a list', JSON.stringify({ ...profile, names: 'x' })],
  ['names with a non-string', JSON.stringify({ ...profile, names: ['a', 2] })],
])('null for %s', (_, text) => {
  expect(loadProfile(memory(text))).toBeNull();
});

test('storage that throws or is null', () => {
  expect(loadProfile({ getItem: throwing })).toBeNull();
  expect(saveProfile(profile, { setItem: throwing })).toBe(false);
  expect(loadProfile(null)).toBeNull();
  expect(saveProfile(profile, null)).toBe(false);
});

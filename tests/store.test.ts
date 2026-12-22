import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { openStore } from '../src/storage/store';
import type { GameReview, PositionEval } from '../src/core/types';

const review = (id: string, createdAt: number): GameReview => ({
  game: { id, white: 'White', black: 'Black', date: '2026.12.21', result: '*', moves: [] },
  opening: null, moves: [], accuracy: { w: null, b: null }, engineId: 'test', createdAt,
});
const anEval: PositionEval = { depth: 20, bestDepth: 18, lines: [{ move: 'e2e4', score: { type: 'cp', value: 30 }, pv: ['e2e4', 'e7e5'] }] };

beforeEach(() => { vi.stubGlobal('indexedDB', new IDBFactory()); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

test('a review and an evaluation survive closing and reopening', async () => {
  const first = await openStore();
  expect(first.persistent).toBe(true);
  await first.saveReview(review('g1', 1));
  await first.evals.put('k1', anEval);

  const second = await openStore();
  expect(await second.getReview('g1')).toEqual(review('g1', 1));
  expect(await second.evals.get('k1')).toEqual(anEval);
  expect(await second.evals.get('missing')).toBeUndefined();
});

test('saving the same game twice keeps one review, the newer', async () => {
  const store = await openStore();
  await store.saveReview(review('g1', 1));
  await store.saveReview(review('g1', 2));
  const reopened = await openStore();
  expect(await reopened.listReviews()).toEqual([review('g1', 2)]);
});

test('listReviews is newest first', async () => {
  const store = await openStore();
  await store.saveReview(review('old', 1));
  await store.saveReview(review('new', 3));
  await store.saveReview(review('mid', 2));
  expect((await (await openStore()).listReviews()).map(r => r.game.id)).toEqual(['new', 'mid', 'old']);
});

test('deleteReview removes only that review', async () => {
  const store = await openStore();
  await store.saveReview(review('a', 1));
  await store.saveReview(review('b', 2));
  await store.deleteReview('a');
  const reopened = await openStore();
  expect(await reopened.getReview('a')).toBeUndefined();
  expect((await reopened.listReviews()).map(r => r.game.id)).toEqual(['b']);
});

test('when IndexedDB cannot open, the store works in memory and persistent is false', async () => {
  vi.stubGlobal('indexedDB', undefined);
  const store = await openStore();
  expect(store.persistent).toBe(false);
  await store.saveReview(review('a', 1));
  await store.saveReview(review('b', 2));
  await store.evals.put('k1', anEval);
  expect(await store.getReview('a')).toEqual(review('a', 1));
  expect(await store.evals.get('k1')).toEqual(anEval);
  await store.deleteReview('a');
  expect((await store.listReviews()).map(r => r.game.id)).toEqual(['b']);
});

test('when a write fails because storage is full, saveReview does not reject and the review can still be read', async () => {
  const store = await openStore();
  vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
    throw new DOMException('Storage is full', 'QuotaExceededError');
  });
  await expect(store.saveReview(review('g1', 1))).resolves.toBeUndefined();
  await expect(store.evals.put('k1', anEval)).resolves.toBeUndefined();
  expect(await store.getReview('g1')).toEqual(review('g1', 1));
  expect((await store.listReviews()).map(r => r.game.id)).toEqual(['g1']);
  expect(await store.evals.get('k1')).toEqual(anEval);
});

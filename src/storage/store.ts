import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { EvalCache, GameReview, PositionEval } from '../core/types';

export interface Store {
  evals: EvalCache;
  saveReview(r: GameReview): Promise<void>;          // key: game.id, replaces an older one
  getReview(gameId: string): Promise<GameReview | undefined>;
  listReviews(): Promise<GameReview[]>;              // newest first
  deleteReview(gameId: string): Promise<void>;
  persistent: boolean;                               // false when only kept in memory
}

interface Schema extends DBSchema {
  evals: { key: string; value: PositionEval };
  reviews: { key: string; value: GameReview };
}

// Storage failures (private browsing, full disk) must never break a review.
const attempt = async <T>(op: () => Promise<T> | undefined): Promise<T | undefined> => {
  try { return await op(); } catch { return undefined; }
};

export async function openStore(): Promise<Store> {
  let db: IDBPDatabase<Schema> | undefined;
  try {
    db = await openDB<Schema>('bodurfish', 1, {
      upgrade(d) { d.createObjectStore('evals'); d.createObjectStore('reviews'); },
    });
  } catch {
    db = undefined;
  }
  // Everything written this session is also kept here, so it stays readable when a write fails.
  const evals = new Map<string, PositionEval>();
  const reviews = new Map<string, GameReview>();

  return {
    persistent: db !== undefined,
    evals: {
      async get(key) { return evals.get(key) ?? (await attempt(() => db?.get('evals', key))); },
      async put(key, value) { evals.set(key, value); await attempt(() => db?.put('evals', value, key)); },
    },
    async saveReview(r) { reviews.set(r.game.id, r); await attempt(() => db?.put('reviews', r, r.game.id)); },
    async getReview(id) { return reviews.get(id) ?? (await attempt(() => db?.get('reviews', id))); },
    async listReviews() {
      const all = new Map<string, GameReview>();
      for (const r of (await attempt(() => db?.getAll('reviews'))) ?? []) all.set(r.game.id, r);
      for (const r of reviews.values()) all.set(r.game.id, r);
      return [...all.values()].sort((a, b) => b.createdAt - a.createdAt);
    },
    async deleteReview(id) { reviews.delete(id); await attempt(() => db?.delete('reviews', id)); },
  };
}

import { defaultStorage } from './browserStorage';

export interface Completion {
  finished(): ReadonlySet<string>;
  finish(id: string): void;
}

export function createCompletion(key: string, storage: Storage | null = defaultStorage()): Completion {
  let own: ReadonlySet<string> = new Set();

  function saved(): string[] {
    try {
      const value: unknown = JSON.parse(storage?.getItem(key) ?? '[]');
      return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
    } catch { return []; }
  }

  // Another tab can have completed something since the last read.
  const all = (): ReadonlySet<string> => new Set([...saved(), ...own]);
  return {
    finished: all,
    finish(id) {
      own = new Set([...own, id]);
      try { storage?.setItem(key, JSON.stringify([...all()])); } catch {
        // Memory still holds progress until this tab closes.
      }
    },
  };
}

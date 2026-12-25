// The finished opening lessons, kept in this browser only.
import { defaultStorage } from './browserStorage';

const LESSONS_KEY = 'bodurfish.lessons';

export interface LessonProgress {
  finished(): ReadonlySet<string>;
  finish(id: string): void;
}

function load(storage: Storage | null): string[] {
  try {
    const saved: unknown = JSON.parse(storage?.getItem(LESSONS_KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];        // blocked or damaged: the lessons work without it
  }
}

export function createLessonProgress(storage: Storage | null = defaultStorage()): LessonProgress {
  let own: ReadonlySet<string> = new Set();
  // Read again every time: another tab can have finished a lesson.
  const all = (): ReadonlySet<string> => new Set([...load(storage), ...own]);
  return {
    finished: all,
    finish(id) {
      own = new Set([...own, id]);
      try {
        storage?.setItem(LESSONS_KEY, JSON.stringify([...all()]));
      } catch {
        // Not saved, but it still counts until the page is closed.
      }
    },
  };
}

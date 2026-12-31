import { createCompletion, type Completion } from './completion';

export type LessonProgress = Completion;

export function createLessonProgress(storage?: Storage | null): LessonProgress {
  return createCompletion('bodurfish.lessons', storage);
}

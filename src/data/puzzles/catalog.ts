import type { PuzzleData } from '../../core/puzzles';
import lichess from './lichess.json';
import bodurfish from './bodurfish.json';

const imported = lichess as PuzzleData[];
const own = bodurfish as PuzzleData[];

// Mix the two collections so original puzzles show up throughout a session.
export const PUZZLES: readonly PuzzleData[] = [
  ...imported.flatMap((puzzle, index) => index % 8 === 0 && own[index / 8] ? [own[index / 8], puzzle] : [puzzle]),
  ...own.slice(Math.ceil(imported.length / 8)),
];

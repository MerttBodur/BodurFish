// Shared by the engine check and the rating check.
import { readFileSync, readdirSync } from 'node:fs';
import { listGames, parseGame } from '../src/core/pgn';
import type { EvalCache, ParsedGame, PositionEval } from '../src/core/types';

const AMATEUR_DIR = 'tests/fixtures/amateur';

/** Moves outside the book that a check needs; games are taken in order until there are this many. */
export const MIN_MOVES = 200;

export const memoryCache = (): EvalCache => {
  const m = new Map<string, PositionEval>();
  return { get: async k => m.get(k), put: async (k, v) => { m.set(k, v); } };
};

// Amateur games come first so they always count; Deep Blue games 1-6 follow in order until there are enough moves.
export function checkGames(): ParsedGame[] {
  const amateur = readdirSync(AMATEUR_DIR).filter(f => f.endsWith('.pgn'))
    .flatMap(f => listGames(readFileSync(`${AMATEUR_DIR}/${f}`, 'utf8')));
  const deepBlue = listGames(readFileSync('checks/kasparov-deep-blue-1997.pgn', 'utf8')).slice(0, 6);
  return [...amateur, ...deepBlue].map(g => parseGame(g.pgn));
}

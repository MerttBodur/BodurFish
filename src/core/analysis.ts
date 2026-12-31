// A board without a game: a review with no moves, so every move played on it is one of the player's own lines.
import { ENGINE_ID } from '../engine/engineClient';
import { REVIEW_VERSION } from './review';
import type { GameReview, ParsedGame } from './types';

/** A board that starts on `startFen`, with the players of `loaded` when it is opened with a game. It is never saved. */
export function createAnalysis(startFen: string, loaded?: ParsedGame): GameReview {
  const { white, black } = loaded ?? { white: 'White', black: 'Black' };
  return {
    game: { id: `analysis|${loaded?.id ?? startFen}`, white, black, date: '', result: '*', moves: [], startFen },
    ...(loaded && { loaded }),
    opening: null,
    moves: [],
    accuracy: { w: null, b: null },
    engineId: ENGINE_ID,
    createdAt: 0,
    version: REVIEW_VERSION,
    you: null,
  };
}

export const isAnalysis = (review: GameReview): boolean => review.game.startFen !== undefined;

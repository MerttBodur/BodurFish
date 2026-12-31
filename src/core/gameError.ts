// What can be wrong with a game or a position the player loads, in words for the player.
export type GameErrorCode = 'empty' | 'unreadable' | 'variant' | 'no-moves' | 'too-long' | 'file-too-big' | 'bad-fen';

const MESSAGES: Record<GameErrorCode, string> = {
  'empty': 'Paste a game or choose a PGN file first.',
  'unreadable': 'This game could not be read. Check that it is a complete PGN.',
  'variant': 'BodurFish reviews standard chess only, not variants.',
  'no-moves': 'This game has no moves.',
  'too-long': 'This game is longer than 300 moves.',
  'file-too-big': 'This file is larger than 5 MB. Export fewer games and try again.',
  'bad-fen': 'This position cannot be analyzed. Check that it is a complete FEN.',
};

export class GameError extends Error {
  constructor(readonly code: GameErrorCode) {
    super(MESSAGES[code]);
  }
}

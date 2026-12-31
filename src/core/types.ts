export type Color = 'w' | 'b';
export interface Opening { eco: string; name: string }

export interface ParsedMove {
  ply: number;            // its number on paper: 1 for White's first move, and counted on from the FEN of a set position
  color: Color;
  san: string;
  uci: string;            // e2e4, e1g1, c7b8q
  fenBefore: string;
  fenAfter: string;
  captured: boolean;
}
export interface ParsedGame {
  id: string;             // white|black|date|all uci moves joined by spaces, and |FEN for a set position
  white: string;
  black: string;
  date: string;
  result: string;
  moves: ParsedMove[];
  site?: string;          // the Site tag
  whiteElo?: number;      // only when the tag is a whole number
  blackElo?: number;
  timeControl?: string;   // the TimeControl tag, unless unknown
  startFen?: string;      // where an analysis starts; a game leaves it out
}
export interface GameSummary {
  white: string;
  black: string;
  date: string;
  result: string;
  pgn: string;
  site?: string;          // the tag fields, as in ParsedGame
  whiteElo?: number;
  blackElo?: number;
  timeControl?: string;
}

export type Score = { type: 'cp' | 'mate'; value: number };  // from the side to move
export interface EngineLine { move: string; score: Score; pv: string[] }
export interface PositionEval {
  lines: EngineLine[];    // best first, 1 or 2 lines (or one per searched move)
  depth: number;          // depth of the last complete info line of multipv 1
  bestDepth: number;      // first depth from which multipv 1 always started with the final best move
}

export type Label = 'Book' | 'Brilliant' | 'Great' | 'Tricky' | 'Best' | 'Excellent' | 'Good' | 'Miss' | 'Inaccuracy' | 'Mistake' | 'Blunder';

export interface ReviewedMove extends ParsedMove {
  label: Label;
  loss: number;
  before: number;
  after: number;
  bestSan: string;        // the engine's best move
  evalAfter: Score | null; // White's view after the move; null when the game is over
  lineAfter: string[];    // UCI pv from fenAfter; [] when the game is over
  bestLine: string[];     // UCI pv from fenBefore, starting with the best move
}
export interface GameReview {
  game: ParsedGame;
  opening: Opening | null;
  moves: ReviewedMove[];
  accuracy: { w: number | null; b: number | null };
  engineId: string;
  createdAt: number;
  version?: number;         // review format; older saved reviews lack it
  startEval?: Score;        // White's view, the starting position
  ratings?: TurnRating[];   // one per move
  you?: Color | null;
  loaded?: ParsedGame;      // the game an analysis was opened with; a review leaves it out
}
export interface HumanModel {
  // For every legal move, its chance at each level, in the order of `levels`. Each level sums to 1.
  chances(fen: string, levels: readonly number[], signal?: AbortSignal): Promise<Map<string, number[]>>;
}
export interface EvalCache {
  get(key: string): Promise<PositionEval | undefined>;
  put(key: string, value: PositionEval): Promise<void>;
}

export type MoveRating = { level: number } | { band: '2600+' | '2900+' };

export interface TurnRating {
  rating: MoveRating;
  found: boolean;          // the played move is in the good group
  missCost: number;        // expected points lost by missing the good group; 0 when unknown
  heroic: boolean;
}

import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';

export type PieceName = 'king' | 'queen' | 'rook' | 'bishop' | 'knight' | 'pawn';
/** What was lost or won. */
export type Thing = Exclude<PieceName, 'king'> | 'material';

export const VALUES: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

const NAMES: Record<PieceSymbol, PieceName> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

const QUIET_PLIES = 6;
const MAX_PLIES = 10;

export interface Played {
  fen: string;
  /** Number of moves played. */
  plies: number;
  captured: { color: Color; piece: PieceSymbol; square: Square }[];
}

export function pieceName(p: PieceSymbol): PieceName {
  return NAMES[p];
}

function parseUci(uci: string): { from: Square; to: Square; promotion?: string } {
  return {
    from: uci.slice(0, 2) as Square,
    to: uci.slice(2, 4) as Square,
    promotion: uci.length > 4 ? uci[4] : undefined,
  };
}

/** Plays `uci` on `chess`; null when it is illegal. */
export function tryMove(chess: Chess, uci: string) {
  try {
    return chess.move(parseUci(uci));
  } catch {
    return null;
  }
}

export function uciToSan(fen: string, uci: string): string | null {
  return tryMove(new Chess(fen), uci)?.san ?? null;
}

/**
 * The position with `color` to move, as if the other side passed; null when that side is in check,
 * because it cannot pass.
 */
export function passTurn(fen: string, color: Color): Chess | null {
  const chess = new Chess(fen);
  if (chess.turn() === color) return chess;
  if (chess.inCheck()) return null;
  const [pieces, , castling, , ...clocks] = fen.split(' ');
  return new Chess([pieces, color, castling, '-', ...clocks].join(' '));
}

export function lineToSan(fen: string, line: readonly string[], max: number): string[] {
  const chess = new Chess(fen);
  const sans: string[] = [];
  for (const uci of line.slice(0, max)) {
    const move = tryMove(chess, uci);
    if (!move) break;
    sans.push(move.san);
  }
  return sans;
}

export function materialBalance(fen: string, color: Color): number {
  let balance = 0;
  for (const row of new Chess(fen).board()) {
    for (const piece of row) {
      if (piece) balance += piece.color === color ? VALUES[piece.type] : -VALUES[piece.type];
    }
  }
  return balance;
}

/** Whether there are any opposing pawns ahead on this file or either adjacent file. */
export function isPassedPawn(chess: Chess, square: Square, color: Color): boolean {
  const direction = color === 'w' ? 1 : -1;
  const file = square.charCodeAt(0);
  const rank = Number(square[1]);
  return !chess.board().flat().some(piece => piece?.type === 'p' && piece.color !== color &&
    Math.abs(piece.square.charCodeAt(0) - file) <= 1 && (Number(piece.square[1]) - rank) * direction > 0);
}

/** The square of the captured piece (the pawn sits beside the destination for en passant). */
export function capturedSquare(to: Square, flags: string, mover: Color): Square {
  if (!flags.includes('e')) return to;
  const rank = Number(to[1]) + (mover === 'w' ? -1 : 1);
  return `${to[0]}${rank}` as Square;
}

/** Takes on `to` with the least valuable piece that legally can (the king last); null when none can. */
function cheapestCapture(chess: Chess, to: Square) {
  const cost = (from: Square) => VALUES[chess.get(from)!.type] || Infinity;
  const attackers = chess.attackers(to, chess.turn()).sort((a, b) => cost(a) - cost(b));
  for (const from of attackers) {
    const move = tryMove(chess, from + to) ?? tryMove(chess, `${from}${to}q`);
    if (move) return move;    // a pinned piece attacks but cannot take
  }
  return null;
}

/** What the side to move wins by taking on `to`, counting the recaptures there; 0 when it is better not to. */
export function captureGain(chess: Chess, to: Square): number {
  const move = cheapestCapture(chess, to);
  if (!move?.captured) return 0;
  const promoted = move.promotion ? VALUES[move.promotion] - VALUES.p : 0;
  const gain = VALUES[move.captured] + promoted - captureGain(chess, to);
  chess.undo();
  return Math.max(0, gain);
}

/** What the side to move can still win by a capture: above 0, a trade is half done. En passant is not looked at. */
export function pendingGain(fen: string): number {
  const chess = new Chess(fen);
  const targets = chess.board().flat().filter((piece) => piece !== null && piece.color !== chess.turn());
  return Math.max(0, ...targets.map((piece) => captureGain(chess, piece!.square)));
}

/** Plays `line` until `isDone`, or to its end; null when a move in it is illegal. */
function play(fen: string, line: readonly string[],
  isDone: (chess: Chess, plies: number, lastWasCapture: boolean) => boolean): Played | null {
  const chess = new Chess(fen);
  const captured: Played['captured'] = [];
  let plies = 0;
  let lastWasCapture = false;
  for (const uci of line) {
    if (isDone(chess, plies, lastWasCapture)) break;
    const move = tryMove(chess, uci);
    if (!move) return null;
    plies += 1;
    lastWasCapture = move.captured !== undefined;
    if (move.captured) {
      captured.push({
        color: move.color === 'w' ? 'b' : 'w',
        piece: move.captured,
        square: capturedSquare(move.to, move.flags, move.color),
      });
    }
  }
  return { fen: chess.fen(), plies, captured };
}

/** Plays `line` for 6 plies, then on (up to 10) while a trade is still going. */
export function playQuiet(fen: string, line: readonly string[]): Played | null {
  return play(fen, line, (chess, plies, lastWasCapture) =>
    plies >= MAX_PLIES || (plies >= QUIET_PLIES && !lastWasCapture && pendingGain(chess.fen()) === 0));
}

/** Plays the whole `line`. */
export function playAll(fen: string, line: readonly string[]): Played | null {
  return play(fen, line, () => false);
}

export function nameThing(captured: readonly PieceSymbol[], net: number): Thing {
  const fits = captured.filter((p) => VALUES[p] <= net && VALUES[p] > 0);
  const biggest = fits.reduce<PieceSymbol | null>((a, p) => (a === null || VALUES[p] > VALUES[a] ? p : a), null);
  if (biggest && !(biggest === 'p' && net >= 2)) return pieceName(biggest) as Thing;
  return net === 1 ? 'pawn' : 'material';
}

/** The least material that winning or losing `thing` amounts to. */
export function thingValue(thing: Thing): number {
  const piece = (Object.keys(NAMES) as PieceSymbol[]).find((p) => NAMES[p] === thing);
  return piece ? VALUES[piece] : 1;
}

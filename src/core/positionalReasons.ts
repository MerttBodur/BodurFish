// The quieter things a move does: castling, developing, files, pawns, squares. Used by reasons.ts.
import { Chess, type Color, type Square } from 'chess.js';
import { VALUES, pieceName, tryMove } from './board';
import type { Reason, Scene } from './reasons';

const DEVELOPING_PLIES = 30;
/** Kings, queens, rooks, bishops and knights on the board; with fewer it is an endgame, whatever the move number says. */
const DEVELOPING_PIECES = 8;
const CENTER_PLIES = 20;
const CENTER: readonly Square[] = ['d4', 'e4', 'd5', 'e5'];
const MIN_EXTRA_MOVES = 2;
/** The files a knight and a bishop start on. */
const HOME_FILES = { n: 'bg', b: 'cf' } as const;
const RANKS = [1, 2, 3, 4, 5, 6, 7, 8] as const;

const isMinor = (type: string): type is 'n' | 'b' => type === 'n' || type === 'b';
const minorName = (type: 'n' | 'b') => (type === 'n' ? 'knight' : 'bishop');
const forward = (color: Color) => (color === 'w' ? 1 : -1);

/** The square `files` and `ranks` away, or null when it is off the board. */
function step(from: Square, files: number, ranks: number): Square | null {
  const file = String.fromCharCode(from.charCodeAt(0) + files);
  const rank = Number(from[1]) + ranks;
  return file >= 'a' && file <= 'h' && rank >= 1 && rank <= 8 ? (`${file}${rank}` as Square) : null;
}

function castles({ move }: Scene): Reason | null {
  return move.isKingsideCastle() || move.isQueensideCastle() ? { kind: 'castles' } : null;
}

const pieceCount = (chess: Chess) => chess.board().flat().filter((piece) => piece && piece.type !== 'p').length;

function develops({ before, move, mover, context }: Scene): Reason | null {
  if (!isMinor(move.piece) || move.captured || context.ply > DEVELOPING_PLIES || pieceCount(before) < DEVELOPING_PIECES) return null;
  const isHome = HOME_FILES[move.piece].includes(move.from[0]) && move.from[1] === (mover === 'w' ? '1' : '8');
  // A piece that went back home was developed before.
  return isHome && !context.visited.has(move.from) ? { kind: 'develops', piece: minorName(move.piece) } : null;
}

/** An even trade the opponent can accept: a piece of the same value that can take the moved one, and be taken. */
function offersTrade({ after, move, mover, givesCheck, dangersAfter }: Scene, attacked: readonly Square[]): Reason | null {
  if (move.piece === 'p' || move.piece === 'k' || move.captured || givesCheck || dangersAfter.has(move.to)) return null;
  const taker = after.moves({ verbose: true }).find((reply) =>
    reply.to === move.to && VALUES[reply.piece] === VALUES[move.piece] &&
    !attacked.includes(reply.from) && after.attackers(reply.from, mover).includes(move.to));
  return taker ? { kind: 'offersTrade', piece: pieceName(move.piece), for: pieceName(taker.piece) } : null;
}

function center({ move, context }: Scene): Reason | null {
  const isCenter = move.piece === 'p' && !move.captured && context.ply <= CENTER_PLIES && CENTER.includes(move.to);
  return isCenter ? { kind: 'center' } : null;
}

function openFile({ after, move, mover }: Scene): Reason | null {
  const file = move.to[0];
  if (move.piece !== 'r' || move.from[0] === file) return null;
  const pawns = RANKS.map((rank) => after.get(`${file}${rank}` as Square)).filter((piece) => piece?.type === 'p');
  if (pawns.some((pawn) => pawn!.color === mover)) return null;
  return { kind: 'openFile', file, isHalf: pawns.length > 0 };
}

function isPassed(chess: Chess, square: Square, color: Color): boolean {
  for (const files of [-1, 0, 1]) {
    for (let ranks = forward(color); ; ranks += forward(color)) {
      const ahead = Number(square[1]) + ranks;
      if (ahead < 1 || ahead > 8) break;
      const at = step(square, files, ranks);
      const piece = at && chess.get(at);
      if (piece && piece.type === 'p' && piece.color !== color) return false;
    }
  }
  return true;
}

function passedPawn({ before, after, move, mover }: Scene): Reason | null {
  if (move.piece !== 'p' || move.promotion || !isPassed(after, move.to, mover)) return null;
  if (after.moves({ verbose: true }).some((reply) => reply.isEnPassant())) return null;
  const isNew = !isPassed(before, move.from, mover);
  // A passed pawn that takes something is not "pushed", and the capture says enough.
  return isNew || !move.captured ? { kind: 'passedPawn', isNew } : null;
}

/** How far a square is from the middle of the board, by its larger distance. */
function centerDistance(square: Square): number {
  return Math.max(Math.abs(square.charCodeAt(0) - 100.5), Math.abs(Number(square[1]) - 4.5));
}

function activeKing({ after, move, them, wasInCheck }: Scene): Reason | null {
  if (move.piece !== 'k' || wasInCheck || centerDistance(move.to) >= centerDistance(move.from)) return null;
  const hasQueen = after.board().flat().some((piece) => piece?.type === 'q' && piece.color === them);
  return hasQueen ? null : { kind: 'activeKing' };
}

/** The reasons from `castles` to `activeKing`. `attacked` are the squares an `attacks` reason names. */
export function positionalReasons(scene: Scene, attacked: readonly Square[]): Reason[] {
  return [
    castles(scene), develops(scene), offersTrade(scene, attacked), center(scene),
    openFile(scene), passedPawn(scene), activeKing(scene),
  ].filter((reason) => reason !== null);
}

/** A pawn move that takes an empty square away from an enemy knight or bishop. */
function keepsOut({ before, after, move, mover, theirTurn }: Scene): Reason | null {
  if (move.piece !== 'p' || move.captured || !theirTurn) return null;
  const replies = theirTurn.moves({ verbose: true });
  for (const files of [-1, 1]) {
    const square = step(move.to, files, forward(mover));
    if (!square || after.get(square)) continue;
    if (before.attackers(square, mover).some((from) => before.get(from)!.type === 'p')) continue;
    const piece = replies.find((reply) => reply.to === square && isMinor(reply.piece))?.piece;
    if (piece && isMinor(piece)) return { kind: 'keepsOut', piece: minorName(piece), square };
  }
  return null;
}

/** The mover's next move in the engine line, when only this move made it possible. */
function prepares({ fenBefore, after, move, moveAgain, context }: Scene): Reason | null {
  const [reply, next] = context.lineAfter;
  if (!reply || !next || !moveAgain || tryMove(new Chess(fenBefore), next)) return null;
  // Not possible without the reply: then the reply made it possible.
  if (!tryMove(new Chess(moveAgain.fen()), next)) return null;
  const line = new Chess(after.fen());
  const follow = tryMove(line, reply) && tryMove(line, next);
  return follow && follow.from !== move.to && !follow.captured ? { kind: 'prepares', san: follow.san } : null;
}

function moreRoom({ before, move, moveAgain }: Scene): Reason | null {
  if (move.piece === 'p' || move.piece === 'k' || !moveAgain) return null;
  const extra = moveAgain.moves({ square: move.to }).length - before.moves({ square: move.from }).length;
  return extra >= MIN_EXTRA_MOVES ? { kind: 'moreRoom', piece: pieceName(move.piece) } : null;
}

/** The one thing to say about a move that does nothing else: `keepsOut`, `prepares` or `moreRoom`. */
export function quietReasons(scene: Scene): Reason[] {
  const reason = keepsOut(scene) ?? prepares(scene) ?? moreRoom(scene);
  return reason ? [reason] : [];
}

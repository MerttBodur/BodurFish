// What a move does, as a list of true statements. Each one is checked on the board; none is a judgement.
import { Chess, type Color, type Move, type Square } from 'chess.js';
import {
  VALUES, captureGain, capturedSquare, passTurn, pieceName, tryMove, type PieceName,
} from './board';
import { forkBy } from './fork';
import { positionalReasons, quietReasons } from './positionalReasons';

export interface Target { piece: PieceName; square: Square }

export type Reason =
  | { kind: 'stalemates' }
  | { kind: 'onlyMove' }
  | { kind: 'promotes'; piece: PieceName }
  | { kind: 'forks'; targets: [PieceName, PieceName] }
  | { kind: 'recaptures'; square: Square }
  | { kind: 'captures'; target: Target }
  | { kind: 'stopsMate'; san: string }
  | { kind: 'threatensMate'; san: string }
  | { kind: 'pins'; target: Target; to: 'king' | 'queen' }
  | { kind: 'attacks'; targets: Target[] }          // 1 or 2, the most valuable win first
  | { kind: 'escapes'; piece: PieceName }
  | { kind: 'defends'; target: Target }            // with a piece that can take back
  | { kind: 'protects'; target: Target }           // in another way, such as blocking the line
  | { kind: 'opensAttack'; target: Target }
  | { kind: 'answersCheck'; how: 'king' | 'capture' | 'block' }
  | { kind: 'checks' }
  | { kind: 'castles' }
  | { kind: 'develops'; piece: 'knight' | 'bishop' }
  | { kind: 'offersTrade'; piece: PieceName; for: PieceName }
  | { kind: 'center' }
  | { kind: 'openFile'; file: string; isHalf: boolean }
  | { kind: 'passedPawn'; isNew: boolean }
  | { kind: 'activeKing' }
  | { kind: 'keepsOut'; piece: 'knight' | 'bishop'; square: Square }
  | { kind: 'prepares'; san: string }
  | { kind: 'moreRoom'; piece: PieceName };

export interface MoveContext {
  ply: number;
  /** Where the previous move captured, or null when it did not. */
  recaptureOn: Square | null;
  /** The engine's line after the move, in UCI. */
  lineAfter: readonly string[];
  /** The squares that earlier moves of the game went to. */
  visited: ReadonlySet<Square>;
}

/** The order the coach mentions reasons in. */
export const REASON_ORDER: readonly Reason['kind'][] = [
  'stalemates', 'onlyMove', 'promotes', 'forks', 'recaptures', 'captures', 'stopsMate', 'threatensMate', 'pins', 'attacks',
  'escapes', 'defends', 'protects', 'opensAttack', 'answersCheck', 'checks', 'castles', 'develops', 'offersTrade', 'center',
  'openFile', 'passedPawn', 'activeKing', 'keepsOut', 'prepares', 'moreRoom',
];

/** True, but too thin to set against what is wrong with a bad move. */
export const WEAK_REASONS: ReadonlySet<Reason['kind']> = new Set<Reason['kind']>(['keepsOut', 'prepares', 'moreRoom']);

/** What the other side could win by taking each piece, by square. */
type Dangers = ReadonlyMap<Square, number>;

/** The move and the positions around it, worked out once for all the rules. */
export interface Scene {
  fenBefore: string;
  before: Chess;
  after: Chess;
  move: Move;
  mover: Color;
  them: Color;
  wasInCheck: boolean;
  givesCheck: boolean;
  /** `before` with the other side to move; null when the mover was in check. */
  theirTurn: Chess | null;
  /** `after` with the mover to move again; null when the move gives check. */
  moveAgain: Chess | null;
  /** The mover's pieces that are in danger after the move. */
  dangersAfter: Dangers;
  context: MoveContext;
}

export function other(color: Color): Color {
  return color === 'w' ? 'b' : 'w';
}

/** What the side to move in `chess` wins by taking on each square, where that is above 0. */
function winnable(chess: Chess): Dangers {
  const dangers = new Map<Square, number>();
  for (const piece of chess.board().flat()) {
    if (!piece || piece.color === chess.turn() || piece.type === 'k') continue;
    const gain = captureGain(chess, piece.square);
    if (gain > 0) dangers.set(piece.square, gain);
  }
  return dangers;
}

function sceneOf(fenBefore: string, uci: string, context: MoveContext): Scene | null {
  const before = new Chess(fenBefore);
  const after = new Chess(fenBefore);
  const move = tryMove(after, uci);
  if (!move) return null;
  const mover = move.color;
  const them = other(mover);
  return {
    fenBefore, before, after, move, mover, them, context,
    wasInCheck: before.inCheck(),
    givesCheck: after.inCheck(),
    theirTurn: passTurn(fenBefore, them),
    moveAgain: passTurn(after.fen(), mover),
    dangersAfter: winnable(after),
  };
}

const targetAt = (chess: Chess, square: Square): Target => ({ piece: pieceName(chess.get(square)!.type), square });

/** A checkmate the side to move has now: one without promotion first, then a queen. */
function mateInOne(chess: Chess): string | null {
  const rank = (san: string) => (!san.includes('=') ? 0 : san.includes('=Q') ? 1 : 2);
  const mates = chess.moves().filter((san) => san.endsWith('#'));
  return [...mates].sort((a, b) => rank(a) - rank(b))[0] ?? null;
}

function mateReasons({ before, after, wasInCheck, givesCheck, theirTurn, moveAgain }: Scene): Reason[] {
  const reasons: Reason[] = [];
  const stopped = theirTurn && !wasInCheck && !givesCheck ? mateInOne(theirTurn) : null;
  if (stopped && !mateInOne(after)) reasons.push({ kind: 'stopsMate', san: stopped });
  const threat = moveAgain && mateInOne(moveAgain);
  if (threat && !mateInOne(before)) reasons.push({ kind: 'threatensMate', san: threat });
  return reasons;
}

const DIAGONALS = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
const STRAIGHTS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const LINES: Partial<Record<string, readonly (readonly [number, number])[]>> = {
  b: DIAGONALS, r: STRAIGHTS, q: [...DIAGONALS, ...STRAIGHTS],
};

/** The first two pieces from `from` in one direction. */
function firstTwo(chess: Chess, from: Square, [df, dr]: readonly [number, number]): Square[] {
  const found: Square[] = [];
  let file = from.charCodeAt(0) + df;
  let rank = Number(from[1]) + dr;
  while (file >= 97 && file <= 104 && rank >= 1 && rank <= 8 && found.length < 2) {
    const square = `${String.fromCharCode(file)}${rank}` as Square;
    if (chess.get(square)) found.push(square);
    file += df;
    rank += dr;
  }
  return found;
}

/** The enemy piece that the bishop, rook or queen on `from` pins to its king or queen. */
function pinFrom(chess: Chess, from: Square): Extract<Reason, { kind: 'pins' }> | null {
  const pinner = chess.get(from)!;
  for (const direction of LINES[pinner.type] ?? []) {
    const [front, back] = firstTwo(chess, from, direction).map((square) => ({ ...chess.get(square)!, square }));
    if (!front || !back || front.color === pinner.color || back.color === pinner.color) continue;
    if (front.type === 'p' || front.type === 'k') continue;
    const isToQueen = back.type === 'q' && front.type !== 'q' && pinner.type !== 'q';
    if (back.type !== 'k' && !isToQueen) continue;
    return { kind: 'pins', target: targetAt(chess, front.square), to: back.type === 'k' ? 'king' : 'queen' };
  }
  return null;
}

function newPin({ before, after, move, dangersAfter }: Scene): Extract<Reason, { kind: 'pins' }> | null {
  const pin = pinFrom(after, move.to);
  if (!pin || dangersAfter.has(move.to)) return null;
  return pinFrom(before, move.from)?.target.square === pin.target.square ? null : pin;
}

/** `color` attacks `square` with a piece that did not do so before the move. */
function hasNewAttacker({ before, after }: Scene, square: Square, color: Color): boolean {
  const was = before.attackers(square, color);
  return after.attackers(square, color).some((from) => !was.includes(from));
}

/** What the mover could now win and could not before: with the moved piece, or on a line the move opened. */
function attackReasons(scene: Scene, pinned: Square | undefined): Reason[] {
  const { before, after, move, mover, wasInCheck, moveAgain } = scene;
  if (!moveAgain || wasInCheck) return [];
  const was = winnable(before);
  const gained = [...winnable(moveAgain)]
    .filter(([square, gain]) => gain > (was.get(square) ?? 0))
    .sort(([, a], [, b]) => b - a)
    .map(([square]) => square);
  const direct = gained.filter((square) => after.attackers(square, mover).includes(move.to));
  if (direct.length > 0) {
    const targets = direct.filter((square) => square !== pinned).slice(0, 2).map((square) => targetAt(after, square));
    return targets.length > 0 ? [{ kind: 'attacks', targets }] : [];
  }
  const opened = gained.find((square) => hasNewAttacker(scene, square, mover));
  return opened ? [{ kind: 'opensAttack', target: targetAt(after, opened) }] : [];
}

/** The moved piece, or another one, that was in danger and is not any more. */
function safetyReasons(scene: Scene): Reason[] {
  const { after, move, mover, givesCheck, theirTurn, dangersAfter } = scene;
  if (!theirTurn || move.captured || givesCheck) return [];
  const reasons: Reason[] = [];
  const dangersBefore = winnable(theirTurn);
  if (move.piece !== 'p' && dangersBefore.has(move.from) && !dangersAfter.has(move.to)) {
    reasons.push({ kind: 'escapes', piece: pieceName(move.piece) });
  }
  const worth = (square: Square) => VALUES[after.get(square)!.type];
  // `after.get`: the rook that castled is not on its old square.
  const [saved] = [...dangersBefore.keys()]
    .filter((square) => square !== move.from && after.get(square) && !dangersAfter.has(square))
    .sort((a, b) => worth(b) - worth(a));
  if (saved) reasons.push({ kind: hasNewAttacker(scene, saved, mover) ? 'defends' : 'protects', target: targetAt(after, saved) });
  return reasons;
}

function captureReason({ move, mover, context }: Scene): Reason[] {
  if (!move.captured) return [];
  if (move.to === context.recaptureOn) return [{ kind: 'recaptures', square: move.to }];
  const square = capturedSquare(move.to, move.flags, mover);
  return [{ kind: 'captures', target: { piece: pieceName(move.captured), square } }];
}

function checkReasons({ move, wasInCheck, givesCheck }: Scene): Reason[] {
  const reasons: Reason[] = [];
  if (wasInCheck) reasons.push({ kind: 'answersCheck', how: move.piece === 'k' ? 'king' : move.captured ? 'capture' : 'block' });
  if (givesCheck) reasons.push({ kind: 'checks' });
  return reasons;
}

function tacticalReasons(scene: Scene, uci: string): Reason[] {
  const { move } = scene;
  const fork = forkBy(scene.fenBefore, uci);
  const pin = newPin(scene);
  return [
    ...(move.promotion ? [{ kind: 'promotes', piece: pieceName(move.promotion) } as const] : []),
    ...(fork ? [{ kind: 'forks', targets: fork.targets } as const] : []),
    ...captureReason(scene),
    ...mateReasons(scene),
    ...(pin ? [pin] : []),
    ...(fork ? [] : attackReasons(scene, pin?.target.square)),
    ...safetyReasons(scene),
    ...checkReasons(scene),
  ];
}

/** Every true thing `uci` does, in REASON_ORDER. [] for checkmate and for an illegal move. */
export function moveReasons(fenBefore: string, uci: string, context: MoveContext): Reason[] {
  const scene = sceneOf(fenBefore, uci, context);
  if (!scene || scene.after.isCheckmate()) return [];
  if (scene.after.isStalemate()) return [{ kind: 'stalemates' }];
  if (scene.before.moves().length === 1) return [{ kind: 'onlyMove' }];
  const tactical = tacticalReasons(scene, uci);
  const attacked = tactical.flatMap((reason) => (reason.kind === 'attacks' ? reason.targets.map((t) => t.square) : []));
  const strong = [...tactical, ...positionalReasons(scene, attacked)];
  const reasons = strong.length > 0 ? strong : quietReasons(scene);
  return [...reasons].sort((a, b) => REASON_ORDER.indexOf(a.kind) - REASON_ORDER.indexOf(b.kind));
}

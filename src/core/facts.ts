// The one confirmed fact a coach comment states about a move. Every fact is checked by
// playing the moves with chess.js; a fact that cannot be confirmed is dropped.
import { Chess, type Square } from 'chess.js';
import {
  lineToSan, materialBalance, nameThing, pendingGain, pieceName, playAll, playQuiet, thingValue, uciToSan,
  type PieceName, type Played, type Thing,
} from './board';
import { forkBy } from './fork';
import type { Color, GameReview, Label, ParsedMove, ReviewedMove, Score } from './types';

export type Fact =
  | { kind: 'mateAllowed'; n: number; reply: string | null }   // reply: SAN, only when n === 1
  | { kind: 'mateMissed'; n: number; best: string }
  | { kind: 'forkAllowed'; reply: string; targets: [PieceName, PieceName] }
  | { kind: 'fork'; targets: [PieceName, PieceName] }
  // reply: SAN, the opponent's move that starts it
  | { kind: 'materialLost'; thing: Thing; reply: string; undefended: { piece: PieceName; square: Square } | null }
  | { kind: 'materialMissed'; thing: Thing; best: string }
  | { kind: 'materialWon'; thing: Thing };

export const BAD_LABELS: ReadonlySet<Label> = new Set<Label>(['Inaccuracy', 'Mistake', 'Miss', 'Blunder']);

type Captured = Played['captured'][number];
type Check = (move: ReviewedMove, before: Score | null, prev: ParsedMove | undefined) => Fact | null;

const opponent = (color: Color): Color => (color === 'w' ? 'b' : 'w');

/** n when a White's-view score says `color` mates in n, else null. */
function mateIn(score: Score | null, color: Color): number | null {
  if (score?.type !== 'mate') return null;
  const n = color === 'w' ? score.value : -score.value;
  return n > 0 ? n : null;
}

/** The side to move in `fen` checkmates within its first `n` moves of `line`. */
function deliversMate(fen: string, line: readonly string[], n: number): boolean {
  const mateAt = lineToSan(fen, line, 2 * n - 1).findIndex((san) => san.endsWith('#'));
  return mateAt >= 0 && mateAt % 2 === 0;
}

function playLine(fen: string, line: readonly string[]): Played | null {
  return line.length === 0 ? null : playQuiet(fen, line);
}

/** `color`'s material change since `startFen`: as the line ends, and after the capture still to come there. */
interface Change { net: number; next: number }

function changeSince(startFen: string, end: Played, color: Color): Change {
  const net = materialBalance(end.fen, color) - materialBalance(startFen, color);
  const isToMove = end.fen.split(' ')[1] === color;
  const pending = pendingGain(end.fen);
  return { net, next: isToMove ? net + pending : net - pending };
}

const least = ({ net, next }: Change) => Math.min(net, next);
const most = ({ net, next }: Change) => Math.max(net, next);
const reversed = ({ net, next }: Change): Change => ({ net: -net, next: -next });

/** What a gain amounts to; null when there is none, or when the capture still to come would change the answer. */
function settledThing(pieces: readonly Captured['piece'][], { net, next }: Change): Thing | null {
  if (net < 1 || next < 1) return null;
  const thing = nameThing(pieces, net);
  return thing === nameThing(pieces, next) ? thing : null;
}

/**
 * What is left of a gain of `thing` when the whole engine line is played: the thing itself, `material` when
 * only part of it is left, or null when it is gone.
 */
function heldThing(thing: Thing, end: Change): Thing | null {
  if (least(end) >= thingValue(thing)) return thing;
  return least(end) >= 1 ? 'material' : null;
}

/**
 * Where material is counted from: before the move, or (when `prev` is given) before the opponent's
 * previous move when that move was a capture, so an ordinary recapture is an even trade, not a win.
 * Also returns what was captured on the way to the position after the move.
 */
function startOf(move: ReviewedMove, prev: ParsedMove | undefined): { fen: string; captured: Captured[] } | null {
  const back = prev?.captured ? prev : undefined;
  const fen = back ? back.fenBefore : move.fenBefore;
  const played = playQuiet(fen, back ? [back.uci, move.uci] : [move.uci]);
  return played && { fen, captured: played.captured };
}

/**
 * The mover's material change from the start to the end of lineAfter, the captures on the way
 * to the position after the move, and the captures in lineAfter.
 */
function swing(move: ReviewedMove, prev: ParsedMove | undefined): { startFen: string; change: Change; lead: Captured[]; line: Captured[] } | null {
  const start = startOf(move, prev);
  const end = playLine(move.fenAfter, move.lineAfter);
  if (!start || !end) return null;
  return { startFen: start.fen, change: changeSince(start.fen, end, move.color), lead: start.captured, line: end.captured };
}

/** The pieces `color` lost, without those traded for the same piece. */
function piecesOf(captured: readonly Captured[], color: Color): Captured['piece'][] {
  const traded = captured.filter((c) => c.color !== color).map((c) => c.piece);
  return captured.filter((c) => c.color === color).map((c) => c.piece).filter((piece) => {
    const i = traded.indexOf(piece);
    if (i >= 0) traded.splice(i, 1);
    return i < 0;
  });
}

const mateAllowed: Check = (move, before) => {
  const them = opponent(move.color);
  const n = mateIn(move.evalAfter, them);
  if (n === null || mateIn(before, them) !== null) return null;
  if (!deliversMate(move.fenAfter, move.lineAfter, n)) return null;
  if (n !== 1) return { kind: 'mateAllowed', n, reply: null };
  const reply = uciToSan(move.fenAfter, move.lineAfter[0]);
  return reply ? { kind: 'mateAllowed', n, reply } : null;
};

const mateMissed: Check = (move, before) => {
  const n = mateIn(before, move.color);
  if (n === null || move.san.endsWith('#') || mateIn(move.evalAfter, move.color) !== null) return null;
  if (!deliversMate(move.fenBefore, move.bestLine, n)) return null;
  const best = uciToSan(move.fenBefore, move.bestLine[0]);
  return best ? { kind: 'mateMissed', n, best } : null;
};

const forkAllowed: Check = (move) => {
  const reply = move.lineAfter[0];
  if (!reply) return null;
  const fork = forkBy(move.fenAfter, reply);
  const san = uciToSan(move.fenAfter, reply);
  return fork && san ? { kind: 'forkAllowed', reply: san, targets: fork.targets } : null;
};

const forkMade: Check = (move) => {
  const fork = forkBy(move.fenBefore, move.uci);
  return fork && { kind: 'fork', targets: fork.targets };
};

/** The first capture in lineAfter, when it takes a mover piece that was attacked and undefended after the move. */
function undefendedPiece(move: ReviewedMove, captured: readonly Captured[]): { piece: PieceName; square: Square } | null {
  const first = captured[0];
  if (!first || first.color !== move.color) return null;
  const chess = new Chess(move.fenAfter);
  const piece = chess.get(first.square);
  if (!piece || piece.color !== move.color || piece.type !== first.piece) return null;
  const isAttacked = chess.attackers(first.square, opponent(move.color)).length > 0;
  const isDefended = chess.attackers(first.square, move.color).length > 0;
  return isAttacked && !isDefended ? { piece: pieceName(first.piece), square: first.square } : null;
}

const materialLost: Check = (move) => {
  // Losses always count from before the move: moving back past the opponent's capture could land
  // mid-exchange and blame this move for a piece already traded or lost earlier.
  const played = swing(move, undefined);
  if (!played) return null;
  const { startFen, change, lead, line } = played;
  const thing = settledThing(piecesOf([...lead, ...line], move.color), reversed(change));
  const end = thing && playAll(move.fenAfter, move.lineAfter);
  const bestEnd = thing && playAll(move.fenBefore, move.bestLine);
  if (!end || !bestEnd) return null;
  const lost = changeSince(startFen, end, move.color);
  if (least(changeSince(startFen, bestEnd, move.color)) <= most(lost)) return null;    // the best line loses as much
  const held = heldThing(thing, reversed(lost));
  const reply = uciToSan(move.fenAfter, move.lineAfter[0]);
  return held && reply ? { kind: 'materialLost', thing: held, reply, undefended: undefendedPiece(move, line) } : null;
};

const materialMissed: Check = (move, _before, prev) => {
  const start = startOf(move, prev);
  const best = playLine(move.fenBefore, move.bestLine);
  const played = playQuiet(move.fenBefore, [move.uci, ...move.lineAfter]);
  const bestSan = move.bestLine.length > 0 ? uciToSan(move.fenBefore, move.bestLine[0]) : null;
  if (!start || !best || !played || !bestSan) return null;
  const could = changeSince(start.fen, best, move.color);
  const did = changeSince(start.fen, played, move.color);
  if (least(could) <= most(did)) return null;
  const lead = prev?.captured ? start.captured.slice(0, 1) : [];    // the opponent's capture, without the played move's
  const thing = settledThing(piecesOf([...lead, ...best.captured], opponent(move.color)), could);
  const bestEnd = thing && playAll(move.fenBefore, move.bestLine);
  const playedEnd = thing && playAll(move.fenBefore, [move.uci, ...move.lineAfter]);
  if (!bestEnd || !playedEnd) return null;
  const couldHold = changeSince(start.fen, bestEnd, move.color);
  const didHold = changeSince(start.fen, playedEnd, move.color);
  const held = heldThing(thing, couldHold);
  if (!held || least(couldHold) <= most(didHold)) return null;
  // What the played line wins as well was not missed.
  const won = piecesOf([...lead, ...playedEnd.captured], opponent(move.color));
  const winsToo = held === 'material' ? most(didHold) >= 1 : won.some((piece) => pieceName(piece) === held);
  return winsToo ? null : { kind: 'materialMissed', thing: held, best: bestSan };
};

const materialWon: Check = (move, _before, prev) => {
  const played = swing(move, prev);
  if (!played) return null;
  const thing = settledThing(piecesOf([...played.lead, ...played.line], opponent(move.color)), played.change);
  const end = thing && playAll(move.fenAfter, move.lineAfter);
  const held = end && heldThing(thing, changeSince(played.startFen, end, move.color));
  return held && { kind: 'materialWon', thing: held };
};

const BAD_CHECKS: readonly Check[] = [mateAllowed, mateMissed, forkAllowed, materialLost, materialMissed];
const GOOD_CHECKS: readonly Check[] = [forkMade, materialWon];

/**
 * The one confirmed fact about `move`, or null. `before` is the White's-view score before the
 * move; `prev` is the previous move. Bad labels get only bad facts, other labels only good ones.
 */
export function findFact(move: ReviewedMove, before: Score | null, prev: ParsedMove | undefined): Fact | null {
  const isBad = BAD_LABELS.has(move.label);
  if (!isBad && mateIn(move.evalAfter, opponent(move.color)) !== null) return null;   // nothing to praise
  const checks = isBad ? BAD_CHECKS : GOOD_CHECKS;
  for (const check of checks) {
    const fact = check(move, before, prev);
    if (fact) return fact;
  }
  return null;
}

/** The fact about one move of the review. It depends on neither the player's side nor the ratings. */
export function factAt({ moves, startEval }: GameReview, index: number): Fact | null {
  return findFact(moves[index], (index === 0 ? startEval : moves[index - 1].evalAfter) ?? null, moves[index - 1]);
}

/** The fact about each move of the review. */
export function gameFacts(review: GameReview): (Fact | null)[] {
  return review.moves.map((_, i) => factAt(review, i));
}

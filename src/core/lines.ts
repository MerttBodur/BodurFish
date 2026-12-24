import { Chess, DEFAULT_POSITION, type Square } from 'chess.js';
import { tryMove } from './board';
import type { ParsedGame, ParsedMove } from './types';

/** A move of the player's own, branching off the game. */
export interface LineMove {
  id: number;                 // counts up in the order played; a removed move's id can come back
  from: number;               // game moves played before the line starts
  parent: number | null;      // the line move before it; null when it follows the game
  move: ParsedMove;           // ply counts on from the game
}
export type Lines = readonly LineMove[];
/** What is on the board: the game after `ply` moves, or the line move `line`, whose `from` is `ply`. */
export interface Place { readonly ply: number; readonly line: number | null }
export type Step = 'first' | 'previous' | 'next' | 'last';
export interface LineBlock { depth: number; ids: number[] }

const moveOf = (lines: Lines, id: number) => lines.find((l) => l.id === id)!;

/** The line moves played from `place`, the first played first. */
const movesFrom = (lines: Lines, { ply, line }: Place) => lines.filter((l) => l.from === ply && l.parent === line);

/** The position before the first move of the game, or the one an analysis starts on. */
export const startFenOf = (game: ParsedGame): string => game.moves[0]?.fenBefore ?? game.startFen ?? DEFAULT_POSITION;

export function fenAt(game: ParsedGame, lines: Lines, place: Place): string {
  if (place.line !== null) return moveOf(lines, place.line).move.fenAfter;
  return place.ply === 0 ? startFenOf(game) : game.moves[place.ply - 1].fenAfter;
}

/** The moves played before a position, as its move number counts them. */
function pliesBefore(fen: string): number {
  const [, turn, , , , fullmove] = fen.split(' ');
  return (Number(fullmove) - 1) * 2 + (turn === 'b' ? 1 : 0);
}

// The same shape parseGame gives a move of the game.
function readMove(fen: string, uci: string, ply: number): ParsedMove | null {
  const m = tryMove(new Chess(fen), uci);
  return m && {
    ply, color: m.color, san: m.san, uci: m.lan,
    fenBefore: m.before, fenAfter: m.after, captured: m.captured !== undefined,
  };
}

/** Plays `uci` at `place`, stepping to the move when it is already there; null when it is illegal. */
export function playAt(game: ParsedGame, lines: Lines, place: Place,
  uci: string): { lines: Lines; place: Place } | null {
  const played = place.line === null ? pliesBefore(startFenOf(game)) + place.ply : moveOf(lines, place.line).move.ply;
  const move = readMove(fenAt(game, lines, place), uci, played + 1);
  if (!move) return null;
  if (place.line === null && game.moves[place.ply]?.uci === move.uci) {
    return { lines, place: { ply: place.ply + 1, line: null } };
  }
  const known = movesFrom(lines, place).find((l) => l.move.uci === move.uci);
  if (known) return { lines, place: { ply: place.ply, line: known.id } };
  const added: LineMove = { id: Math.max(0, ...lines.map((l) => l.id)) + 1, from: place.ply, parent: place.line, move };
  return { lines: [...lines, added], place: { ply: place.ply, line: added.id } };
}

/** The last move of the line through `place`, taking the first choice at every branch. */
function endOfLine(lines: Lines, place: Place): Place {
  const [next] = movesFrom(lines, place);
  return next ? endOfLine(lines, { ply: place.ply, line: next.id }) : place;
}

export function stepFrom(game: ParsedGame, lines: Lines, place: Place, step: Step): Place {
  const { ply, line } = place;
  const end = game.moves.length;
  if (step === 'first') return { ply: 0, line: null };
  if (line === null && end > 0) {      // an analysis has only lines to follow
    const to = { previous: Math.max(0, ply - 1), next: Math.min(end, ply + 1), last: end }[step];
    return { ply: to, line: null };
  }
  if (step === 'previous') return line === null ? place : { ply, line: moveOf(lines, line).parent };
  if (step === 'last') return endOfLine(lines, place);
  const [next] = movesFrom(lines, place);
  return next ? { ply, line: next.id } : place;
}

/** The moves from the start of the line to `id`. */
export function pathTo(lines: Lines, id: number): LineMove[] {
  const last = moveOf(lines, id);
  return last.parent === null ? [last] : [...pathTo(lines, last.parent), last];
}

/** The first move of the line that `id` stands in, as the move list shows it: a branch is a line of its own. */
export function lineStart(lines: Lines, id: number): number {
  const { from, parent } = moveOf(lines, id);
  if (parent === null || movesFrom(lines, { ply: from, line: parent })[0].id !== id) return id;
  return lineStart(lines, parent);
}

/** Without the line move `id` and all that follows it. When `place` is among them, it goes to the move before `id`. */
export function removeFrom(lines: Lines, place: Place, id: number): { lines: Lines; place: Place } {
  const isRemoved = (line: number) => pathTo(lines, line).some((l) => l.id === id);
  return {
    lines: lines.filter((l) => !isRemoved(l.id)),
    place: place.line !== null && isRemoved(place.line) ? { ply: place.ply, line: moveOf(lines, id).parent } : place,
  };
}

/**
 * The line starting with `first`, broken right after a move that has other choices: those follow one
 * level deeper, and then the line goes on.
 */
function blocksOf(lines: Lines, first: LineMove, depth: number, others: LineMove[] = []): LineBlock[] {
  const ids = [first.id];
  let choices = others;
  let [next, ...rest] = movesFrom(lines, { ply: first.from, line: first.id });
  while (next && choices.length === 0) {
    ids.push(next.id);
    choices = rest;
    [next, ...rest] = movesFrom(lines, { ply: next.from, line: next.id });
  }
  return [
    { depth, ids },
    ...choices.flatMap((other) => blocksOf(lines, other, depth + 1)),
    ...(next ? blocksOf(lines, next, depth, rest) : []),
  ];
}

/** The lines that start after `from` game moves, as the move list shows them. */
export function lineBlocks(lines: Lines, from: number): LineBlock[] {
  return movesFrom(lines, { ply: from, line: null }).flatMap((first) => blocksOf(lines, first, 0));
}

/**
 * The squares each piece can go to; empty when the game is over there: no legal move, or not enough
 * material. The fifty-move mark does not end it, as a real game goes on until the draw is claimed.
 */
export function legalMoves(fen: string): Map<Square, Square[]> {
  const chess = new Chess(fen);
  const moves = chess.isInsufficientMaterial() ? [] : chess.moves({ verbose: true });
  return new Map(moves.map(({ from }) =>
    [from, [...new Set(moves.filter((m) => m.from === from).map((m) => m.to))]]));
}

/** The side to move is in check. */
export const isCheck = (fen: string): boolean => new Chess(fen).inCheck();

export function isPromotion(fen: string, from: Square, to: Square): boolean {
  return new Chess(fen).moves({ verbose: true, square: from }).some((m) => m.to === to && m.promotion !== undefined);
}

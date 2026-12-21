import data from '../data/openings.json';
import type { Opening } from './types';

const named: Record<string, string[]> = data.named;
const path = new Set(data.path);

export function positionKey(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ');
}

export function openingAt(fen: string): Opening | null {
  const hit = named[positionKey(fen)];
  return hit ? { eco: hit[0], name: hit[1] } : null;
}

export function isBookPosition(fen: string): boolean {
  const key = positionKey(fen);
  return key in named || path.has(key);
}

export function nameGame(fensAfterMoves: string[]): Opening | null {
  let last: Opening | null = null;
  for (const fen of fensAfterMoves) last = openingAt(fen) ?? last;
  return last;
}

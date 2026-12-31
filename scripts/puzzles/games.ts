import { Chess } from 'chess.js';
import { tryMove } from '../../src/core/board';
import { nameGame, positionKey } from '../../src/core/openings';
import { parseGame } from '../../src/core/pgn';
import { pgnGames } from './input';
import { PuzzleEngine } from './engine';

export interface OpeningSeed {
  moves: string[];
  family: string;
  band: number;
}

export interface PlayedGame {
  pgn: string;
  origin: 'stockfish' | 'maia';
  white: number;
  black: number;
  opening: string;
  openingPlies: number;
  engine: string;
}

export const STOCKFISH_LEVELS = [1400, 1600, 1800, 2000, 2200, 2400, 2600];
export const MAIA_LEVELS = [800, 1200, 1600, 2000, 2400];

export function ratingBand(elo: number): number { return elo < 1600 ? 0 : elo < 2000 ? 1 : 2; }

/** A seeded random stream for catalog sampling and Maia choices. */
export function randomStream(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function seedFromGame(text: string): { key: string; seed: OpeningSeed } | null {
  if (!/^\[Event "Rated Blitz game"\]/im.test(text)) return null;
  try {
    const game = parseGame(text);
    if (!game.whiteElo || !game.blackElo || game.moves.length < 12) return null;
    const first = game.moves.slice(0, 6);
    const opening = nameGame(first.map(move => move.fenAfter));
    if (!opening) return null;
    return {
      key: positionKey(first[5].fenAfter),
      seed: {
        moves: first.map(move => move.uci),
        family: opening.name.split(':')[0],
        band: ratingBand((game.whiteElo + game.blackElo) / 2),
      },
    };
  } catch { return null; }
}

export async function openingSeeds(path: string, prefix: boolean, random: () => number): Promise<OpeningSeed[]> {
  const seen = new Map<string, { seed: OpeningSeed; count: number }>();
  let scanned = 0;
  for await (const pgn of pgnGames(path, prefix)) {
    const entry = seedFromGame(pgn);
    if (entry) {
      const key = entry.seed.band + '/' + entry.key;
      const existing = seen.get(key);
      if (existing) existing.count++;
      else seen.set(key, { seed: entry.seed, count: 1 });
    }
    if (++scanned === 25_000) break;
  }
  // Weighted sampling without replacement, with caps per family and a quota per rating band.
  const candidates = [...seen.entries()].map(([key, entry]) => ({
    ...entry, key: key.slice(2), order: -Math.log(1 - random()) / Math.sqrt(entry.count),
  })).sort((a, b) => a.order - b.order);
  const selected: OpeningSeed[] = [];
  const names = new Map<string, number>();
  const positions = new Set<string>();
  const bands = [0, 0, 0];
  const pick = (candidate: typeof candidates[number]) => {
    const { seed, key } = candidate;
    selected.push(seed);
    positions.add(key);
    names.set(seed.family, (names.get(seed.family) ?? 0) + 1);
    bands[seed.band]++;
  };
  // First guarantee the principal first moves, even if one is uncommon in this sample.
  for (const move of ['e2e4', 'd2d4', 'c2c4', 'g1f3']) {
    const candidate = candidates.find(item => item.seed.moves[0] === move && !positions.has(item.key));
    if (!candidate) throw new Error('No human opening seed for ' + move + ' in the game sample');
    pick(candidate);
  }
  for (const candidate of candidates) {
    const { seed, key } = candidate;
    if (positions.has(key) || bands[seed.band] >= 8 || (names.get(seed.family) ?? 0) >= 2) continue;
    pick(candidate);
    if (selected.length === 24) break;
  }
  if (selected.length !== 24 || names.size < 12) {
    throw new Error('Need 24 distinct opening positions from 12 families across three rating bands; supply more rated blitz PGNs');
  }
  return selected;
}

export function matchups(levels: readonly number[], neighborsOnly = false): [number, number][] {
  return levels.flatMap((first, i) =>
    levels.slice(i, neighborsOnly ? i + 2 : undefined).map(second => [first, second] as [number, number]));
}

export function schedule(seeds: OpeningSeed[], levels: readonly number[], neighborsOnly = false) {
  const remaining = [0, 1, 2].map(band => seeds.filter(seed => seed.band === band));
  const picked = [0, 0, 0];
  return matchups(levels, neighborsOnly).map(([white, black]) => {
    const ideal = ratingBand((white + black) / 2);
    const unused = remaining[ideal].length > 0 ? ideal : remaining.findIndex(group => group.length > 0);
    const seed = unused >= 0 ? remaining[unused].shift()! : seeds[picked[ideal]++ % seeds.length];
    return { white, black, seed };
  });
}

export interface GameOptions { plies: number; jobs: number; ms: number; executable?: string }

async function simulate(
  seed: OpeningSeed, origin: PlayedGame['origin'], white: number, black: number, plies: number,
  engine: string, next: (chess: Chess, history: string[], elo: number, opposite: number) => string | Promise<string>,
): Promise<PlayedGame> {
  const chess = new Chess();
  const history = [...seed.moves];
  for (const move of history) if (!tryMove(chess, move)) throw new Error('Illegal opening seed ' + seed.family);
  chess.setHeader('Event', 'BodurFish offline simulation');
  chess.setHeader('White', origin + ' ' + white);
  chess.setHeader('Black', origin + ' ' + black);
  chess.setHeader('WhiteElo', String(white));
  chess.setHeader('BlackElo', String(black));
  while (!chess.isGameOver() && history.length < plies) {
    const [own, opposite] = chess.turn() === 'w' ? [white, black] : [black, white];
    const uci = await next(chess, history, own, opposite);
    if (!tryMove(chess, uci)) throw new Error('Simulation returned illegal move ' + uci + ' at ' + chess.fen());
    history.push(uci);
  }
  chess.setHeader('Result', chess.isCheckmate() ? (chess.turn() === 'w' ? '0-1' : '1-0') : chess.isDraw() ? '1/2-1/2' : '*');
  return { pgn: chess.pgn(), origin, white, black, opening: seed.family, openingPlies: seed.moves.length, engine };
}

export async function playStockfish(seeds: OpeningSeed[], options: GameOptions, onPair: (games: PlayedGame[]) => Promise<void>) {
  const pairs = schedule(seeds, STOCKFISH_LEVELS);
  let next = 0;
  const results: PlayedGame[][] = [];
  let failed = false;
  async function worker() {
    try {
      while (!failed && next < pairs.length) {
        const index = next++;
        const { seed, white, black } = pairs[index];
        const players = [new PuzzleEngine(options.executable), new PuzzleEngine(options.executable)];
        try {
          await Promise.all([players[0].start(white), players[1].start(black)]);
          const games: PlayedGame[] = [];
          for (const [color, first, second] of [[0, white, black], [1, black, white]]) {
            await Promise.all(players.map(player => player.reset()));
            games.push(await simulate(seed, 'stockfish', first, second, options.plies, players[0].name, async (chess, history) =>
              (await players[chess.turn() === 'w' ? color : 1 - color].search(history, 'movetime ' + options.ms)).best ?? ''));
          }
          results[index] = games;
          await onPair(games);
        } finally { players.forEach(player => player.close()); }
      }
    } catch (error) {
      failed = true;
      throw error;
    }
  }
  const done = await Promise.allSettled(Array.from({ length: options.jobs }, worker));
  const failure = done.find(outcome => outcome.status === 'rejected');
  if (failure?.status === 'rejected') throw failure.reason;
  return results.flat();
}

export async function playMaia(seeds: OpeningSeed[], plies: number, random: () => number) {
  const { openMaia } = await import('./maia');
  const maia = await openMaia();
  const games: PlayedGame[] = [];
  try {
    for (const { seed, white, black } of schedule(seeds, MAIA_LEVELS, true)) {
      for (const [first, second] of [[white, black], [black, white]]) {
        games.push(await simulate(seed, 'maia', first, second, plies, maia.name,
          (chess, _, own, opposite) => maia.move(chess, own, opposite, random)));
      }
    }
    return games;
  } finally { await maia.close(); }
}

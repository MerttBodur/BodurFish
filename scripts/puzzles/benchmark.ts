import { readFile } from 'node:fs/promises';
import { nameGame } from '../../src/core/openings';
import { parseGame } from '../../src/core/pgn';
import { DIFFICULTIES, puzzleMove, readPuzzle, type PuzzleData } from '../../src/core/puzzles';
import type { ParsedGame } from '../../src/core/types';
import { PuzzleEngine } from './engine';
import { ratingBand, type PlayedGame } from './games';
import { pointsFor } from './generate';
import { pgnGames } from './input';

interface BenchOptions {
  human: string;
  prefix: boolean;
  humanOffset: number;
  stockfish: string;
  maia: string;
  executable?: string;
}

const beginning = (game: ParsedGame) => game.moves.slice(0, 6).map(move => move.uci).join(' ');
const band = (game: ParsedGame) => ratingBand(((game.whiteElo ?? 1600) + (game.blackElo ?? 1600)) / 2);

async function sampleHuman(options: BenchOptions, seeds: ReadonlySet<string>): Promise<ParsedGame[]> {
  const groups: ParsedGame[][] = [[], [], []];
  let index = 0;
  for await (const pgn of pgnGames(options.human, options.prefix)) {
    if (index++ < options.humanOffset || !/^\[Event "Rated Blitz game"\]/im.test(pgn)) continue;
    let game: ParsedGame;
    try { game = parseGame(pgn); } catch { continue; }
    if (!game.whiteElo || !game.blackElo || seeds.has(beginning(game))) continue;
    const group = groups[band(game)];
    if (group.length < 4) group.push(game);
    if (groups.every(stratum => stratum.length === 4)) break;
  }
  if (groups.some(group => group.length < 4)) throw new Error('Need four held-out human games per rating band');
  return groups.flat();
}

async function metrics(engine: PuzzleEngine, games: ParsedGame[]) {
  const openings: Record<string, number> = {};
  const buckets = [0, 1, 2].map(() => ({ sampledMoves: 0, blunders: 0 }));
  for (const game of games) {
    const name = nameGame(game.moves.slice(0, 6).map(move => move.fenAfter))?.name.split(':')[0] ?? 'Unclassified';
    openings[name] = (openings[name] ?? 0) + 1;
  }
  for (const rating of [0, 1, 2]) {
    for (const game of games.filter(game => band(game) === rating).slice(0, 4)) {
      await engine.reset();
      const moves = game.moves.map(move => move.uci);
      for (const index of [11, 23, 39, 55]) {
        if (index >= moves.length - 1) continue;
        const a = (await engine.search(moves.slice(0, index), 'nodes 12000')).lines[0]?.score;
        const b = (await engine.search(moves.slice(0, index + 1), 'nodes 12000')).lines[0]?.score;
        if (!a || !b) continue;
        buckets[rating].sampledMoves++;
        if (pointsFor(a, true) - pointsFor(b, false) >= 0.25) buckets[rating].blunders++;
      }
    }
  }
  return {
    games: games.length,
    uniqueGames: new Set(games.map(game => game.moves.map(move => move.uci).join(' '))).size,
    openingFamilies: Object.keys(openings).length, openings,
    averagePlies: games.reduce((sum, game) => sum + game.moves.length, 0) / games.length,
    sampledBlundersByAverageRating: buckets,
  };
}

export async function benchmark(catalog: PuzzleData[], options: BenchOptions) {
  const simulated = async (path: string) => (JSON.parse(await readFile(path, 'utf8')) as PlayedGame[])
    .map(game => parseGame(game.pgn));
  const [stockfish, maia] = await Promise.all([simulated(options.stockfish), simulated(options.maia)]);
  const human = await sampleHuman(options, new Set([...stockfish, ...maia].map(beginning)));
  const engine = new PuzzleEngine(options.executable);
  try {
    await engine.start();
    return { engine: engine.name, humanOffset: options.humanOffset,
      lichess: await checkLichess(engine, catalog),
      human: await metrics(engine, human), stockfish: await metrics(engine, stockfish), maia: await metrics(engine, maia) };
  } finally { engine.close(); }
}

// Lichess CSV positions are arbitrary FENs, while self-play reuses full game histories.
async function checkLichess(engine: PuzzleEngine, catalog: PuzzleData[]) {
  const result: Record<string, { puzzles: number; solverMoves: number; agreed: number }> = {};
  for (const difficulty of DIFFICULTIES) {
    const eligible = catalog.filter(puzzle => puzzle.origin === 'lichess' && puzzle.difficulty === difficulty);
    const sample = [0, 1, 2, 3].map(index => eligible[Math.floor(index * eligible.length / 4)]).filter(Boolean);
    const counts = result[difficulty] = { puzzles: sample.length, solverMoves: 0, agreed: 0 };
    for (const puzzle of sample.map(readPuzzle)) {
      for (const expected of puzzle.moves.filter((_, i) => i % 2 === 0)) {
        await engine.reset();
        const search = await engine.search([], 'nodes 100000', 1, expected.before);
        counts.solverMoves++;
        if (search.best && puzzleMove(expected, search.best)) counts.agreed++;
      }
    }
  }
  return result;
}

export function describeCatalog(catalog: PuzzleData[]) {
  const totals: Record<string, Record<string, number>> = {};
  for (const puzzle of catalog) {
    const group = totals[puzzle.origin] ??= {};
    for (const name of [puzzle.difficulty, ...puzzle.categories]) group[name] = (group[name] ?? 0) + 1;
  }
  return totals;
}

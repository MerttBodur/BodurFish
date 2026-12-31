import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Chess } from 'chess.js';
import { materialBalance, tryMove } from '../../src/core/board';
import { forkBy } from '../../src/core/fork';
import { positionKey } from '../../src/core/openings';
import { parseGame } from '../../src/core/pgn';
import { ENDGAME_VARIATIONS, readPuzzle, type Category, type PuzzleData } from '../../src/core/puzzles';
import { expectedPoints } from '../../src/core/score';
import type { ParsedGame, Score } from '../../src/core/types';
import { PuzzleEngine, type Search } from './engine';
import type { PlayedGame } from './games';
import { pgnGames } from './input';
import { themesFromMoves } from './themes';

const SWING = 0.25;
const ADVANTAGE = 0.75;
const GAP = 0.30;
const VERIFY = [4_000_000, 16_000_000] as const;

export interface Candidate extends Omit<PuzzleData, 'difficulty' | 'rating'> {
  mate: boolean;
  gamePly: number;
  solverLevel?: number;
  matchup?: [number, number];
}

interface InputGame {
  game: ParsedGame;
  simulation?: PlayedGame;
}

export interface GenerationOptions {
  executable?: string;
  prefix: boolean;
  limit: number;
  games: number;
  scanNodes: number;
  mateOnly: boolean;
  nonMates: boolean;
  minMate: number;
  maxMate: number;
  offset: number;
  exclude?: readonly string[];
}

export function pointsFor(score: Score, solverToMove: boolean): number {
  return expectedPoints(solverToMove ? score : { ...score, value: -score.value });
}

export function classifyPhase(fen: string): Category {
  const phase: Record<string, number> = { n: 1, b: 1, r: 2, q: 4 };
  const remaining = new Chess(fen).board().flat().reduce((n, piece) => n + (piece ? phase[piece.type] ?? 0 : 0), 0);
  if (remaining <= 8) return 'endgame';
  return Number(fen.split(' ')[5]) <= 12 && remaining >= 18 ? 'opening' : 'middlegame';
}

export function clearWinner(search: Search, legalMoves: number): string | null {
  const [first, second] = search.lines;
  if (!first || first.moves[0] !== search.best || pointsFor(first.score, true) < ADVANTAGE) return null;
  if (legalMoves > 1 && (!second || pointsFor(first.score, true) - pointsFor(second.score, true) < GAP)) return null;
  return first.moves[0];
}

async function* inputGames(path: string, prefix: boolean): AsyncGenerator<InputGame> {
  const parse = (pgn: string) => {
    try { return parseGame(pgn); } catch { return null; }
  };
  if (path.endsWith('.json')) {
    const games = JSON.parse(await readFile(path, 'utf8')) as PlayedGame[];
    if (!Array.isArray(games)) throw new Error('Expected an array of simulated games');
    for (const simulation of games) {
      const game = parse(simulation.pgn);
      if (!game || !['stockfish', 'maia'].includes(simulation.origin)) throw new Error('Invalid simulated game');
      yield { game, simulation };
    }
  } else {
    for await (const pgn of pgnGames(path, prefix)) {
      const game = parse(pgn);
      if (game) yield { game };
    }
  }
}

const nodeLimit = (nodes: number) => 'nodes ' + nodes;
const isMateForMover = (score: Score | undefined) => score?.type === 'mate' && score.value > 0;

/** Verify each solver move under fresh searches and use the higher budget for the defender. */
async function advantageLine(engine: PuzzleEngine, history: string[], start: Chess): Promise<string[] | null> {
  const solver = start.turn();
  const initial = materialBalance(start.fen(), solver);
  const chess = new Chess(start.fen());
  const played: string[] = [];

  for (let turn = 0; turn < 4; turn++) {
    const count = Math.min(2, chess.moves().length);
    if (!count || chess.isGameOver()) return null;
    const accepted: (string | null)[] = [];
    for (const nodes of VERIFY) {
      await engine.reset();
      accepted.push(clearWinner(await engine.search([...history, ...played], nodeLimit(nodes), count), count));
      if (!accepted.at(-1)) return null;
    }
    const move = accepted[0];
    if (!move || move !== accepted[1] || !tryMove(chess, move)) return null;
    played.push(move);
    if (chess.isCheckmate()) return null;
    if (chess.isDraw()) return null;

    const defense = await engine.search([...history, ...played], nodeLimit(VERIFY[1]));
    if (!defense.best || !tryMove(chess, defense.best)) return null;
    const reply = defense.lines[0]?.score;
    if (!chess.isGameOver() && reply && pointsFor(reply, false) >= ADVANTAGE &&
      materialBalance(chess.fen(), solver) >= initial + 2) return played;
    if (chess.isGameOver()) return null;
    played.push(defense.best);
  }
  return null;
}

function immediateMates(chess: Chess) {
  return chess.moves({ verbose: true }).filter(move => move.san.endsWith('#'));
}

/** A mate search must prove the advertised distance; the defense must delay mate as long as possible. */
async function mateLine(engine: PuzzleEngine, history: string[], start: Chess, distance: number): Promise<string[] | null> {
  const chess = new Chess(start.fen());
  const played: string[] = [];
  for (let left = distance; left > 0; left--) {
    const mates = immediateMates(chess);
    if (left === 1) return mates.length ? [...played, mates[0].lan] : null;
    if (mates.length || chess.isGameOver()) return null;
    const count = Math.min(2, chess.moves().length);
    await engine.reset();
    const solver = await engine.search([...history, ...played], 'mate ' + left + ' nodes 1000000', count);
    const [best, alternative] = solver.lines;
    if (!best || !solver.best || best.moves[0] !== solver.best || !isMateForMover(best.score) || best.score.value !== left ||
      (alternative && isMateForMover(alternative.score) && alternative.score.value <= left)) return null;
    if (!tryMove(chess, solver.best)) return null;
    played.push(solver.best);
    const defense = await engine.search([...history, ...played], 'mate ' + left + ' nodes 1000000');
    const score = defense.lines[0]?.score;
    if (!defense.best || !score || score.type !== 'mate' || score.value !== 1 - left ||
      !tryMove(chess, defense.best)) return null;
    played.push(defense.best);
  }
  return null;
}

function candidate(input: InputGame, setupAt: number, line: string[]): Candidate {
  const setup = input.game.moves[setupAt];
  const position = positionKey(setup.fenAfter);
  const chess = new Chess(setup.fenAfter);
  const solver = chess.turn();
  let fork = false;
  const moves = line.map(uci => {
    if (chess.turn() === solver) fork ||= Boolean(forkBy(chess.fen(), uci));
    const move = tryMove(chess, uci);
    if (!move) throw new Error('Illegal verified move ' + uci);
    return move;
  });
  const themes = themesFromMoves(new Chess(setup.fenAfter), moves);
  const phase = ENDGAME_VARIATIONS.some(theme => themes.includes(theme)) ? 'endgame' : classifyPhase(setup.fenAfter);
  const categories = [phase, ...themes];
  const mate = chess.isCheckmate();
  if (mate) categories.push('mate');
  if (fork) categories.push('fork');
  const sim = input.simulation;
  const origin = sim?.origin ?? 'pgn';
  const id = 'bodurfish:' + createHash('sha256').update(position).digest('hex').slice(0, 20);
  return {
    id, fen: setup.fenBefore, setup: setup.uci, line, categories, origin, mate, gamePly: setupAt + 1,
    ...(sim ? {
      solverLevel: solver === 'w' ? sim.white : sim.black, matchup: [sim.white, sim.black],
      provenance: sim.engine + ' · ' + sim.white + ' White vs ' + sim.black + ' Black · ' + sim.opening,
    } : { provenance: input.game.site ?? input.game.white + ' vs ' + input.game.black }),
  };
}

export async function generatePuzzles(path: string, options: GenerationOptions): Promise<Candidate[]> {
  const seen = new Set<string>();
  for (const path of options.exclude ?? []) {
    const excluded = JSON.parse(await readFile(path, 'utf8')) as PuzzleData[];
    if (!Array.isArray(excluded)) throw new Error('Expected a puzzle catalog in ' + path);
    for (const puzzle of excluded) seen.add(positionKey(readPuzzle(puzzle).setup.after));
  }
  if (options.mateOnly && options.nonMates) throw new Error('Choose one of --mate-only and --non-mates');
  if (options.minMate > options.maxMate) throw new Error('--min-mate must be at most --max-mate');
  const engine = new PuzzleEngine(options.executable);
  const results: Candidate[] = [];
  const started = Date.now();
  let scanned = 0;
  let skipped = 0;
  try {
    await engine.start();
    for await (const input of inputGames(path, options.prefix)) {
      if (skipped++ < options.offset) continue;
      scanned++;
      await engine.reset();
      const chess = new Chess();
      const history: string[] = [];
      let preceding: Score | undefined;
      for (const [i, move] of input.game.moves.entries()) {
        if (!tryMove(chess, move.uci)) throw new Error('Illegal game move ' + move.uci);
        history.push(move.uci);
        if (i < Math.max(3, input.simulation?.openingPlies ?? 0) || chess.isGameOver()) continue;
        const legal = chess.moves().length;
        const key = positionKey(chess.fen());
        const turn = await engine.search(history, nodeLimit(options.scanNodes));
        const current = turn.lines[0]?.score;
        const before = preceding;
        preceding = current;
        if (legal < 2 || seen.has(key) || !current || !before) continue;
        let line: string[] | null = null;
        if (!options.nonMates && isMateForMover(current) && current.value >= options.minMate && current.value <= options.maxMate &&
            !(before.type === 'mate' && before.value < 0)) {
          line = await mateLine(engine, history, chess, current.value);
        } else if (!options.mateOnly && !isMateForMover(current) &&
            pointsFor(current, true) >= ADVANTAGE && pointsFor(current, true) - pointsFor(before, false) >= SWING) {
          line = await advantageLine(engine, history, chess);
        }
        if (!line) continue;
        const item = candidate(input, i, line);
        seen.add(key);
        results.push(item);
        console.log('Candidate ' + item.id + ' · ' + item.origin + ' · ' + item.categories.join(', ') + ' · ' + line.length + ' plies');
        if (results.length >= options.limit) break;
        // Keep the review queue diverse even if one game contains several qualifying positions.
        break;
      }
      if (results.length >= options.limit || scanned >= options.games) break;
    }
    console.log('Checked ' + scanned + ' games in ' + ((Date.now() - started) / 1000).toFixed(1) +
      ' s and accepted ' + results.length + ' candidates.');
    return results;
  } finally { engine.close(); }
}

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { importPuzzles } from './import';
import type { PuzzleData } from '../../src/core/puzzles';
import { benchmark, describeCatalog } from './benchmark';
import { appendPuzzles, publishPuzzles, type ReviewedCandidate } from './publish';
import { generatePuzzles, type GenerationOptions } from './generate';
import { openingSeeds, playMaia, playStockfish, randomStream, type OpeningSeed, type PlayedGame } from './games';

const USAGE = [
  'npm run puzzles -- import <export.csv[.zst]> <catalog.json> [--prefix] [--limit 900 [--preserve <lichess.json>] [--exclude <bodurfish.json>]]',
  'npm run puzzles -- seeds <games.pgn[.zst]> <seeds.json> [--prefix] [--seed 71]',
  'npm run puzzles -- simulate <seeds.json> <games.json> [--mode stockfish|maia] [--seed 71]',
  'npm run puzzles -- publish <reviewed.json> <catalog.json> --existing <lichess.json> [--append]',
  'npm run puzzles -- benchmark <lichess.json> <report.json> --human <games.pgn[.zst]> --stockfish <games.json> --maia <games.json>',
  'npm run puzzles -- generate <games.pgn[.zst]|simulations.json> <candidates.json> [--games 100] [--limit 30]',
  '  Generation options: [--prefix] [--offset 0] [--exclude <catalog.json>]... [--scan-nodes 150000] [--mate-only|--non-mates] [--min-mate 1] [--max-mate 4]',
  '  Stockfish options: [--ms 200] [--plies 200] [--jobs 4] [--engine <executable>]',
].join('\n');

async function readCatalog(path: string): Promise<PuzzleData[]> {
  const puzzles: unknown = JSON.parse(await readFile(path, 'utf8'));
  if (!Array.isArray(puzzles)) throw new Error('Expected a puzzle catalog in ' + path);
  return puzzles as PuzzleData[];
}

export async function writeJson(path: string, value: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const partial = path + '.' + process.pid + '.tmp';
  await writeFile(partial, JSON.stringify(value, null, 2) + '\n');
  await rename(partial, path);
}

export class Options {
  constructor(private readonly args: string[]) {}
  take(name: string): string | undefined {
    const i = this.args.indexOf('--' + name);
    if (i < 0) return undefined;
    const value = this.args[i + 1];
    if (!value || value.startsWith('--')) throw new Error('Missing value for --' + name);
    this.args.splice(i, 2);
    return value;
  }
  flag(name: string): boolean {
    const i = this.args.indexOf('--' + name);
    if (i < 0) return false;
    this.args.splice(i, 1);
    return true;
  }
  number(name: string, fallback: number, min: number, max: number): number {
    const value = Number(this.take(name) ?? fallback);
    if (!Number.isInteger(value) || value < min || value > max) throw new Error('Invalid --' + name);
    return value;
  }
  check(): void {
    if (this.args.length) throw new Error('Unexpected arguments: ' + this.args.join(' '));
  }
}

export async function run(args: string[]): Promise<void> {
  const [command, input, output, ...rest] = args;
  if (!input || !output) throw new Error(USAGE);
  const options = new Options(rest);
  if (command === 'import') {
    const prefix = options.flag('prefix');
    const limit = options.number('limit', 0, 0, 1_000_000);
    const preserve = options.take('preserve');
    const exclude = options.take('exclude');
    options.check();
    if (!limit && (preserve || exclude)) throw new Error('Supply --limit with --preserve or --exclude');
    const selection = limit ? {
      limit,
      preserve: preserve ? await readCatalog(preserve) : undefined,
      exclude: exclude ? await readCatalog(exclude) : undefined,
    } : undefined;
    const puzzles = await importPuzzles(input, 10, prefix, selection);
    await writeJson(output, puzzles);
    console.log('Imported ' + puzzles.length + ' Lichess puzzles.');
  } else if (command === 'seeds') {
    const prefix = options.flag('prefix');
    const random = randomStream(options.number('seed', 71, 0, 0xffffffff));
    options.check();
    const seeds = await openingSeeds(input, prefix, random);
    await writeJson(output, seeds);
    console.log('Selected ' + seeds.length + ' human opening positions from ' +
      new Set(seeds.map(seed => seed.family)).size + ' families.');
  } else if (command === 'simulate') {
    const mode = options.take('mode') ?? 'stockfish';
    const executable = options.take('engine');
    const ms = options.number('ms', 200, 20, 60_000);
    const jobs = options.number('jobs', 4, 1, 16);
    const plies = options.number('plies', 200, 12, 600);
    const random = randomStream(options.number('seed', 71, 0, 0xffffffff));
    options.check();
    const seeds = JSON.parse(await readFile(input, 'utf8')) as OpeningSeed[];
    if (!Array.isArray(seeds) || seeds.length < 24) throw new Error('Expected at least 24 opening seeds');
    let games: PlayedGame[];
    if (mode === 'maia') games = await playMaia(seeds, plies, random);
    else if (mode === 'stockfish') games = await playStockfish(seeds, { plies, ms, executable, jobs }, async pair => {
      console.log('Played ' + pair[0].white + ' vs ' + pair[0].black + ' in both colors (' + pair[0].opening + ').');
    });
    else throw new Error('Expected stockfish or maia for --mode');
    await writeJson(output, games);
    console.log('Saved ' + games.length + ' ' + mode + ' games.');
  } else if (command === 'generate') {
    const executable = options.take('engine');
    const exclude: string[] = [];
    for (let path = options.take('exclude'); path; path = options.take('exclude')) exclude.push(path);
    const generation: GenerationOptions = {
      executable, prefix: options.flag('prefix'), exclude,
      limit: options.number('limit', 30, 1, 10_000), games: options.number('games', 100, 1, 1_000_000),
      scanNodes: options.number('scan-nodes', 150_000, 2_000, 1_000_000),
      offset: options.number('offset', 0, 0, 1_000_000), mateOnly: options.flag('mate-only'),
      minMate: options.number('min-mate', 1, 1, 4), maxMate: options.number('max-mate', 4, 1, 4),
      nonMates: options.flag('non-mates'),
    };
    options.check();
    const puzzles = await generatePuzzles(input, generation);
    if (!puzzles.length) throw new Error('No candidates passed verification');
    await writeJson(output, puzzles);
  } else if (command === 'publish') {
    const existing = options.take('existing');
    const append = options.flag('append');
    options.check();
    if (!existing) throw new Error('Supply --existing with the Lichess catalog');
    const catalog = await readCatalog(existing);
    const reviewed = JSON.parse(await readFile(input, 'utf8')) as ReviewedCandidate[];
    if (!Array.isArray(reviewed) || !reviewed.length) throw new Error('Expected at least one reviewed puzzle');
    const published = append
      ? appendPuzzles(reviewed, catalog, await readCatalog(output))
      : publishPuzzles(reviewed, catalog);
    await writeJson(output, published);
    console.log(JSON.stringify(describeCatalog(published), null, 2));
  } else if (command === 'benchmark') {
    const human = options.take('human'), stockfish = options.take('stockfish'), maia = options.take('maia');
    if (!human || !stockfish || !maia) throw new Error('Supply --human, --stockfish and --maia');
    const prefix = options.flag('prefix'), executable = options.take('engine');
    const humanOffset = options.number('human-offset', 200, 1, 10_000_000);
    options.check();
    const catalog = JSON.parse(await readFile(input, 'utf8')) as PuzzleData[];
    await writeJson(output, await benchmark(catalog, { human, stockfish, maia, prefix, humanOffset, executable }));
  } else throw new Error(USAGE);
}

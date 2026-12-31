import { Chess } from 'chess.js';
import { BASE_CATEGORIES, CATEGORIES, DIFFICULTIES, lichessDifficulty, readPuzzle,
  type Category, type Difficulty, type Puzzle, type PuzzleData } from '../../src/core/puzzles';
import { positionKey } from '../../src/core/openings';
import { lines } from './input';
import { themesFromMoves } from './themes';

const MIN_POPULARITY = 80;
const MIN_PLAYS = 100;

// Reviewed solver moves in tagged zugzwangs. Each preserves the solver's position while spending a tempo.
const WAITING_MOVES: Readonly<Partial<Record<string, string>>> = {
  'lichess:0Svz6': 'h6h5', // Keeps the king opposition and gives White the move.
  'lichess:067E4': 'g2g3', // Spends the spare tempo so Black has to open the pawn structure.
  'lichess:05xI2': 'f2f3', // Holds the kingside while Black gives up the blockade.
};

export interface ImportSelection {
  limit: number;
  preserve?: readonly PuzzleData[];
  exclude?: readonly PuzzleData[];
}

export function csvFields(line: string): string[] {
  // Empty fields and escaped quotes are significant.
  const fields = [...line.matchAll(/(?:^|,)("(?:[^"]|"")*"|[^,]*)/g)];
  if (fields.map(field => field[0]).join('') !== line) throw new Error('Invalid CSV row');
  return fields.map(([, field]) => field.startsWith('"') ? field.slice(1, -1).replaceAll('""', '"') : field);
}

function suppliedThemes(tags: ReadonlySet<string>): Category[] {
  return CATEGORIES.filter(category => category !== 'passedPawn' && category !== 'waitingMove' &&
    tags.has(category === 'decoy' ? 'attraction' : category));
}

function expandedThemes(puzzle: Puzzle, tags?: ReadonlySet<string>): Category[] {
  const categories = new Set([
    ...puzzle.data.categories, ...themesFromMoves(new Chess(puzzle.setup.after), puzzle.moves),
  ]);
  const waitingMove = WAITING_MOVES[puzzle.data.id];
  if (waitingMove && tags?.has('zugzwang') && puzzle.moves.some((move, index) =>
    index % 2 === 0 && move.lan === waitingMove && !move.captured && !move.promotion && !/[+#]$/.test(move.san))) {
    categories.add('waitingMove');
  }
  return CATEGORIES.filter(category => categories.has(category));
}

export async function importPuzzles(
  path: string, perBand = 10, prefix = false, selection?: ImportSelection,
): Promise<PuzzleData[]> {
  const quotas = new Map<string, number>();
  for (const category of selection ? CATEGORIES : BASE_CATEGORIES) {
    const required = BASE_CATEGORIES.some(base => base === category) ? perBand : 1;
    for (const band of DIFFICULTIES) quotas.set(category + '/' + band, required);
  }
  const ids = new Set(selection?.exclude?.map(data => data.id));
  const positions = new Set(selection?.exclude?.map(data => positionKey(readPuzzle(data).setup.after)));
  const preserved = new Map<string, PuzzleData>();
  const selected: PuzzleData[] = [];
  const extra: PuzzleData[] = [];

  function count(categories: readonly Category[], band: Difficulty) {
    for (const category of categories) {
      const key = category + '/' + band;
      const remaining = quotas.get(key);
      if (remaining === 1) quotas.delete(key);
      else if (remaining !== undefined) quotas.set(key, remaining - 1);
    }
  }

  for (const data of selection?.preserve ?? []) {
    const puzzle = readPuzzle(data);
    const position = positionKey(puzzle.setup.after);
    if (data.origin !== 'lichess' || ids.has(data.id) || positions.has(position)) {
      throw new Error('Cannot preserve duplicate or non-Lichess puzzle ' + data.id);
    }
    const categories = expandedThemes(puzzle);
    preserved.set(data.id, { ...data, categories });
    ids.add(data.id);
    positions.add(position);
    count(categories, data.difficulty);
  }

  const unseenPreserved = new Set(preserved.keys());
  const selectedCount = () => preserved.size + selected.length;
  const requiredSize = selection?.limit ?? 0;
  const complete = () => !quotas.size && selectedCount() + extra.length >= requiredSize;
  if (selection && selectedCount() > requiredSize) throw new Error('Puzzle limit is smaller than the preserved catalog');
  let header = true;
  for await (const line of lines(path, prefix)) {
    if (header) {
      const columns = csvFields(line.replace(/^\uFEFF/, '')).slice(0, 8).join(',');
      if (columns !== 'PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes') {
        throw new Error('Unexpected Lichess puzzle CSV header');
      }
      header = false;
      continue;
    }
    if (!line) continue;
    const [sourceId, fen, moves, rating, , popularity, plays, themes] = csvFields(line);
    const value = Number(rating);
    if (!/^[a-zA-Z\d]{5}$/.test(sourceId) || !Number.isInteger(value) || value <= 0 ||
        !Number.isFinite(Number(popularity)) || Number(popularity) < MIN_POPULARITY ||
        !Number.isFinite(Number(plays)) || Number(plays) < MIN_PLAYS || !moves || !themes) continue;
    const id = 'lichess:' + sourceId;
    const previous = preserved.get(id);
    if (ids.has(id) && !unseenPreserved.has(id)) continue;
    const tags = new Set(themes.split(' '));
    const categories = suppliedThemes(tags);
    if (!categories.length) continue;
    const difficulty = lichessDifficulty(value);
    if (!selection && !categories.some(category => quotas.has(category + '/' + difficulty))) continue;
    if (selection && complete() && !previous) continue;
    const [setup, ...solution] = moves.trim().split(/\s+/);
    const data: PuzzleData = {
      id, fen, setup, line: solution, categories, difficulty, origin: 'lichess',
      rating: value, provenance: 'https://lichess.org/training/' + sourceId,
    };
    if (previous) {
      unseenPreserved.delete(id);
      if (previous.fen === fen && previous.setup === setup && previous.line.join(' ') === solution.join(' ')) {
        const updated = expandedThemes(readPuzzle({
          ...previous, categories: [...new Set([...previous.categories, ...data.categories])],
        }), tags);
        count(updated.filter(category => !previous.categories.includes(category)), previous.difficulty);
        previous.categories = updated;
      }
      if (complete() && !unseenPreserved.size) break;
      continue;
    }
    let puzzle: Puzzle;
    try { puzzle = readPuzzle(data); } catch { continue; }
    const position = positionKey(puzzle.setup.after);
    if (positions.has(position)) continue;
    data.categories = expandedThemes(puzzle, tags);
    const contributes = data.categories.some(category => quotas.has(category + '/' + difficulty));
    if (!contributes && selectedCount() + extra.length >= requiredSize) continue;
    positions.add(position);
    ids.add(id);
    if (contributes) {
      selected.push(data);
      count(data.categories, difficulty);
      if (selection && selectedCount() > requiredSize) throw new Error('Puzzle limit is too small to cover every category');
    } else {
      extra.push(data);
    }
    if (complete() && !unseenPreserved.size) break;
  }
  if (complete()) {
    const catalog = [...preserved.values(), ...selected, ...extra];
    return selection ? catalog.slice(0, requiredSize) : catalog;
  }
  const missing = [...quotas].map(([name, count]) => name + '=' + count);
  throw new Error('Puzzle export did not fill the catalog (' + (selectedCount() + extra.length) + ' accepted): ' +
    (missing.length ? 'still needed ' + missing.join(', ') : 'requested ' + requiredSize));
}

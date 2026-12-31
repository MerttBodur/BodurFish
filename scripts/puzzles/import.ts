import { CATEGORIES, DIFFICULTIES, lichessDifficulty, readPuzzle,
  type Category, type PuzzleData } from '../../src/core/puzzles';
import { positionKey } from '../../src/core/openings';
import { lines } from './input';

const MIN_POPULARITY = 80;
const MIN_PLAYS = 100;

export function csvFields(line: string): string[] {
  // Empty fields and escaped quotes are significant.
  const fields = [...line.matchAll(/(?:^|,)("(?:[^"]|"")*"|[^,]*)/g)];
  if (fields.map(field => field[0]).join('') !== line) throw new Error('Invalid CSV row');
  return fields.map(([, field]) => field.startsWith('"') ? field.slice(1, -1).replaceAll('""', '"') : field);
}

export async function importPuzzles(path: string, perBand = 10, prefix = false): Promise<PuzzleData[]> {
  const counts = new Map<string, number>(CATEGORIES.flatMap(category =>
    DIFFICULTIES.map(difficulty => [category + '/' + difficulty, 0] as const)));
  const ids = new Set<string>();
  const positions = new Set<string>();
  const puzzles: PuzzleData[] = [];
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
    const [id, fen, moves, rating, , popularity, plays, themes] = csvFields(line);
    const value = Number(rating);
    if (!/^[a-zA-Z\d]{5}$/.test(id) || !Number.isInteger(value) || value <= 0 ||
        !Number.isFinite(Number(popularity)) || Number(popularity) < MIN_POPULARITY ||
        !Number.isFinite(Number(plays)) || Number(plays) < MIN_PLAYS || !moves || !themes || ids.has(id)) continue;
    const tags = new Set(themes.split(' '));
    const categories = CATEGORIES.filter((tag: Category) => tags.has(tag));
    const difficulty = lichessDifficulty(value);
    const keys = categories.map(category => category + '/' + difficulty);
    if (!keys.some(key => (counts.get(key) ?? 0) < perBand)) continue;
    const [setup, ...solution] = moves.trim().split(/\s+/);
    const data: PuzzleData = {
      id: 'lichess:' + id, fen, setup, line: solution, categories, difficulty, origin: 'lichess',
      rating: value, provenance: 'https://lichess.org/training/' + id,
    };
    let position: string;
    try { position = positionKey(readPuzzle(data).setup.after); } catch { continue; }
    if (positions.has(position)) continue;
    positions.add(position);
    ids.add(id);
    puzzles.push(data);
    for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
    if ([...counts.values()].every(count => count >= perBand)) return puzzles;
  }
  const missing = [...counts].filter(([, count]) => count < perBand).map(([name, count]) => name + '=' + count);
  throw new Error('Puzzle export did not fill the catalog: ' + missing.join(', '));
}

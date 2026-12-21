// Turns the Lichess opening list into src/data/openings.json.
import { writeFileSync } from 'fs';
import { Chess } from 'chess.js';

const BASE = 'https://raw.githubusercontent.com/lichess-org/chess-openings/48a8c0e733facfdc9a3723fe882e51ec28014074/';
const positionKey = (fen) => fen.split(' ').slice(0, 4).join(' ');

const named = {};
const path = new Set();

for (const file of ['a', 'b', 'c', 'd', 'e']) {
  const res = await fetch(`${BASE}${file}.tsv`);
  if (!res.ok) throw new Error(`${file}.tsv: HTTP ${res.status}`);
  const rows = (await res.text()).trim().split('\n').slice(1);
  for (const row of rows) {
    const [eco, name, pgn] = row.split('\t');
    const chess = new Chess();
    try {
      chess.loadPgn(pgn);
    } catch {
      throw new Error(`Illegal move in ${eco} ${name}: ${pgn}`);
    }
    const replay = new Chess();
    for (const move of chess.history()) {
      replay.move(move);
      path.add(positionKey(replay.fen()));
    }
    named[positionKey(replay.fen())] = [eco, name];
  }
}

for (const key of Object.keys(named)) path.delete(key);
writeFileSync('src/data/openings.json', JSON.stringify({ named, path: [...path] }));
console.log(`${Object.keys(named).length} named positions, ${path.size} path positions`);

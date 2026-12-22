// Picks 10 easy and 10 hard puzzles from the Lichess puzzle database (CC0) into checks/rating-positions.json.
// It streams the compressed file and stops downloading once it has enough.
import { writeFileSync } from 'node:fs';
import { compose } from 'node:stream';
import { createZstdDecompress } from 'node:zlib';
import { Chess } from 'chess.js';

const SOURCE = 'https://database.lichess.org/lichess_db_puzzle.csv.zst';
const OUT = 'checks/rating-positions.json';
const PER_KIND = 10;
const EASY_MAX = 1000, HARD_MIN = 2700, MIN_POPULARITY = 90, MIN_PLAYS = 1000;
const HEADER_START = 'PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,';
const PROGRESS_EVERY = 500_000;
const SKIPPABLE_MIN = 0x184d2a50, SKIPPABLE_MAX = 0x184d2a5f, SKIPPABLE_SIZE = 12;

// The file is in pzstd format: each zstd frame follows a 12-byte skippable frame that holds its size.
// Node's zstd stream fails on skippable frames, so only the zstd frames are passed on.
async function* zstdFrames(chunks) {
  let pending = Buffer.alloc(0);
  let frameLeft = 0;
  for await (const chunk of chunks) {
    pending = Buffer.concat([pending, chunk]);
    while (pending.length) {
      if (frameLeft > 0) {
        const part = pending.subarray(0, frameLeft);
        frameLeft -= part.length;
        pending = pending.subarray(part.length);
        yield part;
      } else if (pending.length < SKIPPABLE_SIZE) {
        break;
      } else {
        const magic = pending.readUInt32LE(0);
        if (magic < SKIPPABLE_MIN || magic > SKIPPABLE_MAX || pending.readUInt32LE(4) !== 4) {
          throw new Error('Unexpected file format: no size frame before a zstd frame');
        }
        frameLeft = pending.readUInt32LE(8);
        pending = pending.subarray(SKIPPABLE_SIZE);
      }
    }
  }
  if (pending.length || frameLeft) throw new Error('The download ended in the middle of a frame');
}

async function* csvLines(text) {
  let rest = '';
  for await (const chunk of text) {
    const parts = (rest + chunk).split('\n');
    rest = parts.pop();
    yield* parts;
  }
  if (rest) yield rest;
}

function kindOf(rating) {
  if (rating <= EASY_MAX) return 'easy';
  if (rating >= HARD_MIN) return 'hard';
  return null;
}

// The CSV has no quoted fields in the columns used here, so a plain split is enough.
function toPuzzle(line) {
  const [id, fen, moves, rating, , popularity, plays, themes] = line.split(',');
  const kind = kindOf(Number(rating));
  if (!kind || Number(popularity) < MIN_POPULARITY || Number(plays) < MIN_PLAYS) return null;
  if (themes.split(' ').includes('mateIn1')) return null;
  const [opponent, solution] = moves.split(' ');
  const chess = new Chess(fen);
  chess.move({ from: opponent.slice(0, 2), to: opponent.slice(2, 4), promotion: opponent[4] });
  return { id, rating: Number(rating), fen: chess.fen(), solution, kind };
}

const res = await fetch(SOURCE);
if (!res.ok || !res.body) throw new Error(`${SOURCE}: HTTP ${res.status}`);
const text = compose(zstdFrames(res.body), createZstdDecompress()).setEncoding('utf8');

const picked = { easy: [], hard: [] };
let read = 0;
for await (const line of csvLines(text)) {
  if (read++ === 0) {
    if (!line.startsWith(HEADER_START)) throw new Error(`Unexpected header: ${line}`);
    continue;
  }
  const puzzle = toPuzzle(line);
  if (puzzle && picked[puzzle.kind].length < PER_KIND) picked[puzzle.kind].push(puzzle);
  if (read % PROGRESS_EVERY === 0) console.log(`${read} rows read: ${picked.easy.length} easy, ${picked.hard.length} hard`);
  if (picked.easy.length === PER_KIND && picked.hard.length === PER_KIND) break;
}
text.destroy();

if (picked.easy.length < PER_KIND || picked.hard.length < PER_KIND) {
  throw new Error(`Only ${picked.easy.length} easy and ${picked.hard.length} hard puzzles in ${read} rows`);
}
writeFileSync(OUT, JSON.stringify({ puzzles: [...picked.easy, ...picked.hard] }, null, 2) + '\n');
console.log(`${read} rows read (header included); wrote ${PER_KIND} easy and ${PER_KIND} hard puzzles to ${OUT}`);

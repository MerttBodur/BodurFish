# BodurFish Stage 1: Classic Review Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A free website where a player loads a chess game and sees the board, the opening name, a classic label on every move, and an accuracy score for both sides.

**Architecture:** A static site with no server. Stockfish runs in a Web Worker, and a pure `core` layer turns its evaluations into labels and accuracy without touching the page. The `core` layer takes the engine and the storage as arguments, so tests run in Node with the real engine, and later stages can add Maia-3 and plans beside it.

**Tech Stack:** TypeScript 7.1, Vite 8.4, Vitest 5.1, Playwright 1.66, chess.js 1.4.0, chessground 9.2.1, stockfish 19.0.2, idb 8.0.4, fake-indexeddb 6.2.9 (tests). Node 22 or newer. No UI framework.

**Spec:** [BodurFish: project design](https://claude.ai/artifact/WJkhU8TWpEg76pty4rFSv6)

## Global Constraints

- Static files only. All analysis runs in the player's browser. No server, account or usage limit.
- All text on the site is in English.
- Label cutoffs, in expected points lost: Best 0, Excellent up to 0.02, Good up to 0.05, Inaccuracy up to 0.10, Mistake up to 0.20, Blunder above 0.20. Each upper limit belongs to the milder label.
- A win is 1 expected point, a draw 0.5, a loss 0.
- Only standard chess games from the normal starting position, up to 300 moves (600 half-moves, counting each side's move separately).
- Stockfish is the lite single-threaded build. It must work without cross-origin isolation headers.
- Engine setting: `MultiPV 2`, `Hash 32`, `go nodes 400000`, with `ucinewgame` before every position so results repeat.
- Target: labels within two minutes for a 40-move game on an ordinary laptop.
- License: AGPL-3.0-or-later, because the app includes GPL code now and Maia-3 (AGPL-3.0) in stage 2.
- `src/core/` never imports from `src/ui/` and never uses `window` or `document`.

**Not in this stage:** move ratings, Heroic, Growth, On plan, human pick, comments, PGN download with comments, public launch.

## Review Focus

1. A PGN file with a hidden byte-order mark, Windows line endings or many games: it loads, and the player picks a game. (Task 2)
2. A player name that is misspelled, has no games, or meets a busy or unreachable site: a clear message, never a blank screen. (Task 3)
3. The player opens another game while one is being analyzed: the first analysis stops and never overwrites the second. (Task 6)
4. A game that continues after a possible 50-move draw, or ends in checkmate or stalemate: every move still gets a label. (Task 6)
5. Private browsing or full storage: the review still works, it is just not saved. (Task 7)

## File Structure

| File | Responsibility |
| --- | --- |
| `scripts/build-openings.mjs` | Turns the Lichess opening list into one JSON file |
| `scripts/copy-engine.mjs` | Copies the Stockfish files into `public/engine/` |
| `checks/engine.check.ts` | Compares small and full Stockfish labels |
| `src/core/types.ts` | Shared types |
| `src/core/openings.ts` | Position to opening name, and book check |
| `src/core/pgn.ts` | Splits, lists and parses games |
| `src/core/gameSources.ts` | Loads games by Lichess or Chess.com name |
| `src/core/score.ts` | Expected points, loss, accuracy |
| `src/core/sacrifice.ts` | Detects an offered piece |
| `src/core/labels.ts` | Classic label rules |
| `src/core/review.ts` | Runs the full review of one game |
| `src/engine/engineClient.ts` | UCI conversation with Stockfish |
| `src/engine/workerPort.ts` | Connects the client to a Web Worker |
| `src/storage/store.ts` | Saved evaluations and reviews |
| `src/ui/app.ts`, `loadScreen.ts`, `reviewScreen.ts`, `style.css` | The page |
| `tests/support/nodePort.ts` | Connects the client to Stockfish in Node |
| `tests/fixtures/*.pgn` | `opera.pgn`, `special-moves.pgn` |

Fixture moves, one game per file, with `White`, `Black`, `Date` and `Result` tags:

```
opera.pgn (Morphy vs Duke and Count, 1858.??.??, 1-0)
1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7
8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7
14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0

special-moves.pgn (Test White vs Test Black, *)
1. e4 a6 2. e5 d5 3. exd6 h6 4. dxc7 h5 5. cxb8=Q Rxb8 6. Nf3 h4 7. Be2 h3 8. O-O *
```

---

### Task 1: Project setup and opening names

**Files:**
- Create: `package.json`, `tsconfig.json` (strict), `vite.config.ts` (`base: './'`), `index.html`, `LICENSE`, `.gitignore`, `scripts/build-openings.mjs`, `src/core/types.ts`, `src/core/openings.ts`, `src/data/openings.json` (generated, committed)
- Test: `tests/openings.test.ts`

**Interfaces:**
- Produces, in `types.ts`:

```ts
export type Color = 'w' | 'b';
export interface Opening { eco: string; name: string }
```

- Produces, in `openings.ts`:

```ts
export function positionKey(fen: string): string;            // first four FEN fields
export function openingAt(fen: string): Opening | null;      // exact position only
export function isBookPosition(fen: string): boolean;        // on the path of any listed line
export function nameGame(fensAfterMoves: string[]): Opening | null; // last named position wins
```

- [ ] **Step 1: Set up the project.** Run `git init`, add the dependencies at the versions in Tech Stack, and add scripts: `dev`, `build` (`tsc --noEmit && vite build`), `test` (`vitest run`, set to include only `tests/**/*.test.ts`), `build:openings`.

- [ ] **Step 2: Write the failing tests**

```ts
const after = (moves: string) => { const c = new Chess(); return moves.split(' ').map(m => (c.move(m), c.fen())); };

test.each([
  ['Nf3 d5 g3', 'A07', "King's Indian Attack"],
  ['g3 d5 Nf3', 'A07', "King's Indian Attack"],               // same position, other move order
  ['Nf3 d5 c4', 'A09', 'Réti Opening'],
  ['d4 Nf6', 'A45', 'Indian Defense'],
  ['d4 Nf6 c4 e6 Nc3 Bb4', 'E20', 'Nimzo-Indian Defense'],
  ['e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6', 'C41', 'Philidor Defense'], // keeps last name
])('%s is %s %s', (moves, eco, name) => expect(nameGame(after(moves))).toEqual({ eco, name }));

test('a position outside the list has no name and is not book', () => {
  const fen = after('a4 h5 a5 h4').at(-1)!;
  expect(openingAt(fen)).toBeNull();
  expect(isBookPosition(fen)).toBe(false);
});

test('every line in the list is recognized', () => {
  expect(Object.keys(data.named)).toHaveLength(3865);
  expect(data.path).toHaveLength(7982 - 3865);
});
```

- [ ] **Step 3: Run** `npx vitest run tests/openings.test.ts`. Expected: FAIL, module not found.

- [ ] **Step 4: Write `scripts/build-openings.mjs`.** Download `a.tsv` to `e.tsv` from `https://raw.githubusercontent.com/lichess-org/chess-openings/48a8c0e733facfdc9a3723fe882e51ec28014074/`. Columns are `eco`, `name`, `pgn`. Play each line with chess.js and write `{ named: { [positionKey]: [eco, name] }, path: positionKey[] }`, where `path` holds the passed-through positions that have no name. Stop with an error if any line contains an illegal move.

- [ ] **Step 5: Run** `npm run build:openings`, then implement `openings.ts`. Load `path` into a `Set` once.

- [ ] **Step 6: Run** `npx vitest run tests/openings.test.ts && npm run build`. Expected: PASS, and `dist/` is created.

- [ ] **Step 7: Commit** `feat: project setup and opening names`

---

### Task 2: Read PGN games

**Files:**
- Create: `src/core/pgn.ts`, `tests/fixtures/opera.pgn`, `tests/fixtures/special-moves.pgn`
- Modify: `src/core/types.ts`
- Test: `tests/pgn.test.ts`

**Interfaces:**
- Produces, in `types.ts`:

```ts
export interface ParsedMove {
  ply: number;            // 1 for White's first move
  color: Color; san: string;
  uci: string;            // e2e4, e1g1, c7b8q
  fenBefore: string; fenAfter: string;
  captured: boolean;
}
export interface ParsedGame {
  id: string;             // white|black|date|all uci moves joined by spaces
  white: string; black: string; date: string; result: string;
  moves: ParsedMove[];
}
export interface GameSummary { white: string; black: string; date: string; result: string; pgn: string }
```

- Produces, in `pgn.ts`:

```ts
export type GameErrorCode = 'empty' | 'unreadable' | 'variant' | 'custom-start' | 'no-moves' | 'too-long' | 'file-too-big';
export class GameError extends Error { constructor(readonly code: GameErrorCode) }  // message from the table below
export const MAX_FILE_BYTES = 5_000_000;
export function listGames(text: string): GameSummary[];  // reads tags only, so big files stay fast
export function parseGame(pgn: string): ParsedGame;
```

| Code | Message |
| --- | --- |
| empty | Paste a game or choose a PGN file first. |
| unreadable | This game could not be read. Check that it is a complete PGN. |
| variant | BodurFish reviews standard chess only, not variants. |
| custom-start | BodurFish reviews games from the normal starting position only. |
| no-moves | This game has no moves. |
| too-long | This game is longer than 300 moves. |
| file-too-big | This file is larger than 5 MB. Export fewer games and try again. |

- [ ] **Step 1: Write the failing tests**

```ts
test('special moves keep their exact UCI form', () => {
  const uci = parseGame(fixture('special-moves.pgn')).moves.map(m => m.uci);
  expect(uci).toHaveLength(15);
  expect(uci[4]).toBe('e5d6');    // en passant
  expect(uci[8]).toBe('c7b8q');   // promotion
  expect(uci[14]).toBe('e1g1');   // castling
});
test('clock comments, variations, NAGs and 0-0 are accepted', () => {
  const g = parseGame('1. e4 {[%clk 0:03:00]} e5 $1 (1... c5 2. Nf3) 2. Nf3 Nc6 3. Bc4 Bc5 4. 0-0 Nf6 1-0');
  expect(g.moves.map(m => m.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O', 'Nf6']);
});
test('a byte-order mark, Windows line endings and two games', () => {
  const games = listGames('\uFEFF[White "A"]\r\n[Black "B"]\r\n\r\n1. e4 *\r\n\r\n[White "C"]\r\n[Black "D"]\r\n\r\n1. d4 *\r\n');
  expect(games.map(g => g.white)).toEqual(['A', 'C']);
  expect(parseGame(games[1].pgn).moves[0].san).toBe('d4');
});
test('a bracket inside a comment does not start a new game', () => {
  expect(listGames('[White "A"]\n\n1. e4 {see\n[Note "x"]} e5 *')).toHaveLength(1);
});
test.each([
  ['', 'empty'], ['hello world', 'unreadable'], ['1. e4 e5 2. Ke3 *', 'unreadable'],
  ['[Variant "Chess960"]\n\n1. e4 *', 'variant'],
  ['[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4P3/4K3 w - - 0 1"]\n\n1. e4 *', 'custom-start'],
  ['[White "A"]\n\n*', 'no-moves'], [knightShuffle(602), 'too-long'],
])('rejects %#', (pgn, code) => expect(() => parseGame(pgn)).toThrow(expect.objectContaining({ code })));
test('exactly 600 single moves is accepted', () => expect(parseGame(knightShuffle(600)).moves).toHaveLength(600));
```

`knightShuffle(n)` is a test helper that repeats `Nf3 Nf6 Ng1 Ng8` for `n` single moves.

- [ ] **Step 2: Run** `npx vitest run tests/pgn.test.ts`. Expected: FAIL, module not found.

- [ ] **Step 3: Implement `pgn.ts`.** Remove the byte-order mark and turn `\r\n` into `\n` first, because chess.js throws on the mark. chess.js also reads only one game per call. Start a new game at a line matching `/^\[\w+ "/` when the previous non-empty line is not a tag and no `{` comment is open. `Variant "Standard"` and a `FEN` tag equal to the normal starting position are accepted. Missing names become `White` and `Black`.

- [ ] **Step 4: Run** `npx vitest run tests/pgn.test.ts`. Expected: PASS.

- [ ] **Step 5: Commit** `feat: read PGN games`

---

### Task 3: Load games by player name

**Files:**
- Create: `src/core/gameSources.ts`
- Test: `tests/gameSources.test.ts`

**Interfaces:**
- Consumes: `listGames`, `GameSummary` from Task 2
- Produces:

```ts
export type Site = 'lichess' | 'chesscom';
export type SourceErrorCode = 'no-name' | 'not-found' | 'no-games' | 'busy' | 'unreachable';
export class SourceError extends Error { constructor(readonly code: SourceErrorCode, site: Site, player: string) }
export function recentGames(site: Site, player: string, fetchFn?: typeof fetch): Promise<GameSummary[]>; // newest first, up to 20
```

| Code | When | Message |
| --- | --- | --- |
| no-name | the name is blank | Enter a player name first. |
| not-found | status 404 | No player called "{player}" was found on {Lichess or Chess.com}. |
| no-games | no standard games found | "{player}" has no recent standard games on {site}. |
| busy | status 429 | {site} is busy. Wait a minute and try again. |
| unreachable | network error or any other status | {site} could not be reached. You can paste the game as PGN instead. |

- [ ] **Step 1: Test the open question from the spec in a real browser.** On any `https://` page, open the console and run both lines. Each must print a status of 200 and no CORS error. Record the result in the commit message.

```js
fetch('https://lichess.org/api/games/user/DrNykterstein?max=1', { headers: { Accept: 'application/x-chess-pgn' } }).then(r => console.log(r.status));
fetch('https://api.chess.com/pub/player/erik/games/archives').then(r => console.log(r.status));
```

If a site blocks the call, remove that site from the `Site` type and from this task, and tell the owner. PGN paste already covers its players.

- [ ] **Step 2: Write the failing tests with a fake `fetchFn`**

  - `lichess request`: the URL is `https://lichess.org/api/games/user/Some%20Name?max=20&clocks=false&evals=false&perfType=ultraBullet,bullet,blitz,rapid,classical,correspondence`, the `Accept` header is `application/x-chess-pgn`, and spaces around the name are trimmed.
  - `chess.com request`: the name is lowercased. It reads `https://api.chess.com/pub/player/{name}/games/archives`, then the newest monthly URL, then older ones, for at most 3 months or until 20 games are found.
  - `chess.com keeps only games with rules === 'chess'` and returns the newest first.
  - One test per row of the message table, asserting `code` and the full message. For `unreachable`, use both a rejected `fetch` and a status of 500.

- [ ] **Step 3: Run** `npx vitest run tests/gameSources.test.ts`. Expected: FAIL.

- [ ] **Step 4: Implement `recentGames`.** Request the months one after another, not in parallel.

- [ ] **Step 5: Run** `npx vitest run tests/gameSources.test.ts`. Expected: PASS.

- [ ] **Step 6: Commit** `feat: load games from Lichess and Chess.com`

---

### Task 4: Talk to Stockfish

**Files:**
- Create: `scripts/copy-engine.mjs`, `src/engine/engineClient.ts`, `src/engine/workerPort.ts`, `tests/support/nodePort.ts`
- Modify: `src/core/types.ts`, `package.json` (`predev` and `prebuild` run the copy script), `.gitignore` (`public/engine/`)
- Test: `tests/engineClient.test.ts`

**Interfaces:**
- Produces, in `types.ts`:

```ts
export type Score = { type: 'cp' | 'mate'; value: number };  // from the side to move
export interface EngineLine { move: string; score: Score; pv: string[] }
export interface PositionEval { lines: EngineLine[] }         // best first, 1 or 2 lines
```

- Produces, in `engineClient.ts`:

```ts
export const ENGINE_ID = 'sf19-lite-n400000-pv2';
export interface UciPort { send(command: string): void; onLine(cb: (line: string) => void): void; onError(cb: (e: Error) => void): void; close(): void }
export class EngineError extends Error {}   // "The chess engine could not start in this browser. Try a recent version of Chrome, Firefox or Safari."
export class EngineClient {
  static start(port: UciPort): Promise<EngineClient>;                    // EngineError after 60 s without readyok
  evaluate(fen: string, signal?: AbortSignal): Promise<PositionEval>;    // one at a time, rejects with AbortError
  close(): void;
}
```

- Produces: `workerPort(url: string): UciPort` and, for tests, `nodePort(kind?: 'lite-single' | 'single'): UciPort`

- [ ] **Step 1: Write the failing tests against the real engine through `nodePort`**

```ts
test('finds mate in one', async () => {
  const r = await engine.evaluate(MATE_IN_ONE);
  expect(r.lines).toHaveLength(2);
  expect(r.lines[0]).toMatchObject({ move: 'd1d8', score: { type: 'mate', value: 1 } });
});
test('one legal move gives one line', async () => {
  const r = await engine.evaluate('7k/8/8/8/8/8/r7/7K w - - 0 1');
  expect(r.lines.map(l => l.move)).toEqual(['h1g1']);
});
test('the same position gives the same answer twice', async () => {
  expect(await engine.evaluate(FEN)).toEqual(await engine.evaluate(FEN));
});
test('after an abort the next position still gets its own answer', async () => {
  const c = new AbortController();
  const first = engine.evaluate(FEN, c.signal); c.abort();
  await expect(first).rejects.toMatchObject({ name: 'AbortError' });
  expect((await engine.evaluate(MATE_IN_ONE)).lines[0].score.type).toBe('mate');
});
```

  `FEN` is `rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2`. `MATE_IN_ONE` is `6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1` (Rd8 is mate). Add two tests with a scripted fake port: `lines marked lowerbound or upperbound are ignored`, and `an error from the port rejects start and any running evaluate with EngineError`.

- [ ] **Step 2: Run** `npx vitest run tests/engineClient.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement.** On start: `uci`, wait for `uciok`, set `MultiPV 2` and `Hash 32`, then `isready`. For each position: `ucinewgame`, `isready`, `position fen …`, `go nodes 400000`. Keep the last `info` line for each `multipv` and finish on `bestmove`. On abort send `stop` and wait for that `bestmove` before starting the next position. `nodePort` starts `require('stockfish').findEngine(kind)` with `process.execPath`.

- [ ] **Step 4: Write `scripts/copy-engine.mjs`.** It copies `stockfish-19-lite-single.js` and `.wasm` from `node_modules/stockfish/bin/`, plus `Copying.txt`, to `public/engine/`.

- [ ] **Step 5: Run** `npx vitest run tests/engineClient.test.ts && npm run build`. Expected: PASS, and `dist/engine/` holds three files.

- [ ] **Step 6: Commit** `feat: Stockfish client`

---

### Task 5: Expected points, accuracy and labels

**Files:**
- Create: `src/core/score.ts`, `src/core/sacrifice.ts`, `src/core/labels.ts`
- Modify: `src/core/types.ts`
- Test: `tests/score.test.ts`, `tests/sacrifice.test.ts`, `tests/labels.test.ts`

**Interfaces:**
- Produces:

```ts
// types.ts
export type Label = 'Book' | 'Brilliant' | 'Great' | 'Best' | 'Excellent' | 'Good' | 'Miss' | 'Inaccuracy' | 'Mistake' | 'Blunder';
// score.ts
export function expectedPoints(score: Score): number;
export function moveLoss(before: number, after: number, playedBest: boolean): number; // 0 when playedBest, never negative, rounded to 4 decimals
export function moveAccuracy(loss: number): number;                                   // 0 to 100
export function gameAccuracy(whitePoints: number[], losses: number[]): { w: number | null; b: number | null };
// sacrifice.ts
export function offersPiece(fenBefore: string, uci: string): boolean;
// labels.ts
export interface MoveFacts {
  isBook: boolean; offersPiece: boolean; isRecapture: boolean;
  before: number;               // mover's expected points with the best move
  after: number;                // mover's expected points after the played move
  loss: number;
  second: number | null;        // mover's expected points with the engine's second move
  opponentLoss: number;         // loss of the opponent's previous move, 0 on ply 1
  beforeOpponentMove: number;   // mover's expected points before that move, 0.5 on ply 1
}
export function labelMove(f: MoveFacts): Label;
```

- [ ] **Step 1: Write the failing score tests**

```ts
test.each([[0, 0.5], [100, 0.591], [-100, 0.409], [300, 0.7511], [1000, 0.9754], [5000, 0.9754]])(
  '%i centipawns', (value, p) => expect(expectedPoints({ type: 'cp', value })).toBeCloseTo(p, 4));
test('mate is a certain win or loss', () => {
  expect(expectedPoints({ type: 'mate', value: 3 })).toBe(1);
  expect(expectedPoints({ type: 'mate', value: -2 })).toBe(0);
  expect(expectedPoints({ type: 'mate', value: 0 })).toBe(0);
});
test.each([[0, 100], [0.02, 92.4], [0.05, 80.82], [0.1, 64.58], [0.2, 41.02], [1, 0]])(
  'loss %d', (loss, acc) => expect(moveAccuracy(loss)).toBeCloseTo(acc, 2));
test('game accuracy', () => {
  expect(gameAccuracy([.5, .5, .5, .5, .5], [0, 0, 0, 0])).toEqual({ w: 100, b: 100 });
  const g = gameAccuracy([.5, .5, .7, .7, .7], [0, 0.2, 0, 0]);
  expect(g.w).toBe(100); expect(g.b).toBeCloseTo(50.9992, 3);
  expect(gameAccuracy([.5, .5], [0])).toEqual({ w: 100, b: null });
});
```

- [ ] **Step 2: Implement `score.ts`.** `expectedPoints` for centipawns is `1 / (1 + exp(-0.00368208 * cp))`, with `cp` limited to ±1000. `moveAccuracy` is 100 at zero loss, otherwise `103.1668100711649 * exp(-0.04354415386753951 * loss * 100) - 2.166924740191411`, limited to 0–100. Both follow [Lichess's formulas](https://lichess.org/page/accuracy), with the exact constants and the small bonus of 1 used in its open source code. `gameAccuracy` follows Lichess's method, using `loss` for each move:

  1. `p = whitePoints * 100`, `n = p.length`, `size = clamp(floor((n - 1) / 10), 2, 8)`.
  2. Windows are `min(size, n) - 2` copies of the first `size` values, then every run of `size` neighboring values.
  3. The weight of move `i` is the population standard deviation of window `i`, limited to 0.5–12.
  4. For each color, take the weighted mean and the harmonic mean of its move accuracies (count values below 1 as 1 in the harmonic mean only). The result is the average of the two means, or `null` with no moves.

- [ ] **Step 3: Write the failing sacrifice tests**

```ts
test.each([
  ['rn2kb1r/p3qppp/2p2n2/1p2p1B1/2B1P3/1QN5/PPP2PPP/R3K2R w KQkq - 0 10', 'c3b5', true],   // knight for two pawns
  ['3rkb1r/p2nqppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/2KR3R w k - 3 13', 'd1d7', true],           // rook for knight
  ['4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16', 'b3b8', true],               // queen
  ['rn1qkbnr/ppp2ppp/3p4/4P3/4P3/5b2/PPP2PPP/RNBQKB1R w KQkq - 0 5', 'd1f3', false],       // plain recapture
  ['rn2kb1r/p3qppp/5n2/1p2p1B1/2B1P3/1Q6/PPP2PPP/R3K2R w KQkq - 0 11', 'c4b5', false],
  ['4k3/4n3/8/8/3N4/8/8/4R1K1 w - - 0 1', 'd4f5', false],                                  // the only attacker is pinned
  ['5k2/4n3/8/8/3N4/8/8/4R1K1 w - - 0 1', 'd4f5', true],                                   // same, not pinned
  ['4k3/8/8/8/8/8/4P3/4K3 w - - 0 1', 'e2e4', false],
])('%s %s', (fen, uci, expected) => expect(offersPiece(fen, uci)).toBe(expected));
```

- [ ] **Step 4: Implement `sacrifice.ts` with this algorithm.** Legal moves handle pins and checks without extra code.

```ts
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
function exchangeGain(c: Chess, square: Square): number {      // for the side to move
  const cheapest = c.moves({ verbose: true }).filter(m => m.to === square && m.captured)
    .sort((a, b) => VALUE[a.piece] - VALUE[b.piece])[0];
  if (!cheapest) return 0;
  c.move(cheapest);
  const gain = VALUE[cheapest.captured!] - exchangeGain(c, square);
  c.undo();
  return Math.max(0, gain);
}
// offersPiece: play the move, then
//   won  = value captured + (promoted piece value - 1)
//   lost = highest exchangeGain over squares where the opponent can capture a piece that is not a pawn
//   return lost - won >= 1
```

- [ ] **Step 5: Write the failing label tests.** `facts(overrides)` starts from: not book, no piece offered, no recapture, `before 0.6, after 0.6, loss 0, second 0.58, opponentLoss 0, beforeOpponentMove 0.6`.

```ts
test.each([[0, 'Best'], [0.0001, 'Excellent'], [0.02, 'Excellent'], [0.0201, 'Good'], [0.05, 'Good'], [0.0501, 'Inaccuracy'],
  [0.1, 'Inaccuracy'], [0.1001, 'Mistake'], [0.2, 'Mistake'], [0.2001, 'Blunder']])(
  'loss %d is %s', (loss, label) => expect(labelMove(facts({ loss, after: 0.6 - loss }))).toBe(label));
test.each([
  ['Book', { isBook: true, loss: 0.09 }],
  ['Mistake', { isBook: true, loss: 0.12 }],                                     // a bad line in the list is still bad
  ['Brilliant', { offersPiece: true }],
  ['Best', { offersPiece: true, before: 0.45, after: 0.45, second: 0.44 }],      // still worse afterwards
  ['Best', { offersPiece: true, before: 0.99, after: 0.99, second: 0.96 }],      // already winning anyway
  ['Great', { second: 0.5 }],                                                    // only good move
  ['Best', { second: 0.5, isRecapture: true }],
  ['Best', { second: null }],                                                    // forced move
  ['Great', { before: 0.75, after: 0.75, second: 0.69, opponentLoss: 0.25, beforeOpponentMove: 0.5 }], // turns the game
  ['Miss', { before: 0.8, after: 0.6, loss: 0.2, opponentLoss: 0.3 }],
  ['Blunder', { before: 0.8, after: 0.3, loss: 0.5, opponentLoss: 0.3 }],        // worse than missing a chance
  ['Mistake', { before: 0.8, after: 0.65, loss: 0.15, opponentLoss: 0.05 }],     // opponent made no mistake
] as const)('%s', (label, o) => expect(labelMove(facts(o))).toBe(label));
```

- [ ] **Step 6: Implement `labelMove`.** The first matching row wins.

| Label | Rule |
| --- | --- |
| Book | `isBook` and `loss <= 0.10` |
| Brilliant | `offersPiece`, `loss <= 0.02`, `after >= 0.5`, and `second` is null or below 0.95 |
| Great | `loss <= 0.02`, not a recapture, `second` is not null, and either `before - second >= 0.10`, or `opponentLoss > 0.10`, `beforeOpponentMove <= 0.5`, `after >= 0.70` and `before - second >= 0.05` |
| Miss | `opponentLoss > 0.10`, `before >= 0.70`, `loss > 0.05`, and `after` from 0.40 up to but not including 0.70 |
| Others | the cutoff table in Global Constraints |

  Compare differences after rounding to 4 decimals, so 0.6 − 0.5 counts as 0.10.

- [ ] **Step 7: Run** `npx vitest run tests/score.test.ts tests/sacrifice.test.ts tests/labels.test.ts`. Expected: PASS.

- [ ] **Step 8: Commit** `feat: classic labels and accuracy`

---

### Task 6: Review a whole game

**Files:**
- Create: `src/core/review.ts`
- Modify: `src/core/types.ts`
- Test: `tests/review.test.ts`

**Interfaces:**
- Consumes: everything from Tasks 1, 2, 4 and 5
- Produces:

```ts
// types.ts
export interface ReviewedMove extends ParsedMove {
  label: Label; loss: number; before: number; after: number;
  bestSan: string;              // the engine's best move
}
export interface GameReview {
  game: ParsedGame; opening: Opening | null; moves: ReviewedMove[];
  accuracy: { w: number | null; b: number | null };
  engineId: string; createdAt: number;
}
export interface EvalCache { get(key: string): Promise<PositionEval | undefined>; put(key: string, value: PositionEval): Promise<void> }
// review.ts
export interface Evaluator { evaluate(fen: string, signal?: AbortSignal): Promise<PositionEval> }
export function reviewGame(game: ParsedGame, deps: { engine: Evaluator; cache: EvalCache },
  onProgress: (done: number, total: number) => void, signal: AbortSignal): Promise<GameReview>;
```

- [ ] **Step 1: Write the failing tests.** Use the real engine only for the first one.

```ts
test('the Opera Game', async () => {
  const r = await reviewGame(parseGame(fixture('opera.pgn')), { engine, cache: memoryCache() }, () => {}, signal());
  expect(r.opening).toEqual({ eco: 'C41', name: 'Philidor Defense' });
  expect(r.moves).toHaveLength(33);
  expect(r.moves[0].label).toBe('Book');
  for (const ply of [19, 25, 31]) expect(r.moves[ply - 1].label).toBe('Brilliant'); // Nxb5, Rxd7, Qb8+
  expect(r.moves[32]).toMatchObject({ san: 'Rd8#', loss: 0, after: 1 });
  expect(r.accuracy.w!).toBeGreaterThan(r.accuracy.b!);
}, 120_000);
```

  With a fake evaluator that returns equal scores, also test:

  - `special-moves.pgn gives 15 labeled moves`, and the engine receives each of the 16 positions once.
  - `progress starts at 0, ends at total, and never goes down`.
  - `a second review of the same game makes no engine calls`.
  - `two games that reach the same position by different moves share the saved result`.
  - `an abort during move 5 rejects with AbortError and starts no further evaluation`.
  - `a final checkmate counts as 1 for the winner, and a final stalemate as 0.5`, with no engine call for that position.
  - `a game that continues past 100 half-moves without a capture still labels every move`.
  - `book ends for good`: once one move leaves the book, a later return to a listed position is not Book.

- [ ] **Step 2: Run** `npx vitest run tests/review.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement `reviewGame`.** Evaluate each position once, starting position included, so `n` moves need `n + 1` evaluations. Skip the engine only when the side to move has no legal moves. Do not use chess.js `isGameOver()`, because it also reports draws that nobody claimed. The cache key is `ENGINE_ID + '|' + positionKey(fen)`, or the full FEN instead of the position key when the half-move clock is 60 or more. A move is a recapture when it captures on the square where the previous move captured. A failing cache read or write is ignored.

- [ ] **Step 4: Run** `npx vitest run tests/review.test.ts`. Expected: PASS.

- [ ] **Step 5: Commit** `feat: full game review`

---

### Task 7: Save reviews on the device

**Files:**
- Create: `src/storage/store.ts`
- Test: `tests/store.test.ts` (with `fake-indexeddb`)

**Interfaces:**
- Consumes: `EvalCache`, `GameReview`
- Produces:

```ts
export interface Store {
  evals: EvalCache;
  saveReview(r: GameReview): Promise<void>;          // key: game.id, replaces an older one
  getReview(gameId: string): Promise<GameReview | undefined>;
  listReviews(): Promise<GameReview[]>;              // newest first
  deleteReview(gameId: string): Promise<void>;
  persistent: boolean;                               // false when only kept in memory
}
export function openStore(): Promise<Store>;         // never rejects
```

- [ ] **Step 1: Write the failing tests:** `a review and an evaluation survive closing and reopening`, `saving the same game twice keeps one review, the newer`, `listReviews is newest first`, `deleteReview removes only that review`, `when IndexedDB cannot open, the store works in memory and persistent is false`, `when a write fails because storage is full, saveReview does not reject and the review can still be read`.

- [ ] **Step 2: Run** `npx vitest run tests/store.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement with `idb`.** Database `bodurfish`, version 1, object stores `evals` and `reviews`.

- [ ] **Step 4: Run** `npx vitest run tests/store.test.ts`. Expected: PASS.

- [ ] **Step 5: Commit** `feat: save reviews on the device`

---

### Task 8: The page

**Files:**
- Create: `src/ui/app.ts`, `src/ui/loadScreen.ts`, `src/ui/reviewScreen.ts`, `src/ui/style.css`, `playwright.config.ts` (Chromium, Firefox, WebKit, and one phone-sized Chromium)
- Modify: `index.html`
- Test: `e2e/review.spec.ts`

**Interfaces:**
- Consumes: `listGames`, `parseGame`, `recentGames`, `reviewGame`, `EngineClient`, `workerPort`, `openStore`
- Produces: the finished stage 1 page

**Load screen:** a text box labeled "Paste a PGN", a file button "Choose a PGN file", a name field with a Lichess or Chess.com choice and a "Find games" button, and "Your reviews" with open and delete. When there is more than one game, a list shows players, date and result, 50 at a time.

**Review screen:**

```
Morphy  98%   vs   Duke and Count  71%
C41 Philidor Defense
+----------------+   10. Nxb5  !!  Brilliant    cxb5  ?  Mistake
|                |   11. Bxb5+ ★   Best         Nbd7  ?! Inaccuracy
|     board      |
|                |   Selected: 10... cxb5   Mistake
+----------------+   Best was Qb4+.
[First] [Back] [Next] [Last] [Flip board] [New game]
```

The accuracy numbers and the best move above are examples only.

- [ ] **Step 1: Write the failing browser tests**

  - `reviews a pasted game`: paste `opera.pgn` and press "Review game". A progress bar appears, then "C41 Philidor Defense", 33 moves, and "Brilliant" on 10. Nxb5. Timeout 180 s.
  - `shows castling, en passant and promotion on the board`: step through `special-moves.pgn`. After 3. exd6 the d5 square is empty. After 5. cxb8=Q a white queen stands on b8. After 8. O-O the king is on g1 and the rook on f1.
  - `arrow keys move through the game`: Right, Left, Home and End.
  - `a file with two games asks which one to review`.
  - `a bad PGN shows its message and keeps the pasted text`.
  - `New game during analysis stops it`: start one game, press "New game", review another, and only the second appears.
  - `a finished review reopens after a page reload without running the engine`.
  - `player names are shown as plain text`: a game with `White "<img src=x onerror=alert(1)>"` shows that text and runs nothing.

- [ ] **Step 2: Run** `npx playwright test`. Expected: FAIL.

- [ ] **Step 3: Implement the page.** The board is a read-only chessground. Set text with `textContent`, never `innerHTML`. Start one engine on the first review and reuse it. Every error class shows its own message above the form.

  - Labels use a symbol and a word, never color alone: Book `📖`, Brilliant `!!`, Great `!`, Best `★`, Excellent `👍`, Good `✓`, Miss `✗`, Inaccuracy `?!`, Mistake `?`, Blunder `??`.
  - "Best was {bestSan}." appears only for Good, Miss, Inaccuracy, Mistake and Blunder.
  - Without an opening name, show "Unknown opening".
  - When `persistent` is false, show "Reviews cannot be saved in this browser window."
  - Below 700 px wide, the board sits above the move list.
  - The footer links to the source code and to the licenses of Stockfish, chessground and the Lichess opening list.

- [ ] **Step 4: Run** `npx playwright test`. Expected: PASS in all four projects.

- [ ] **Step 5: Commit** `feat: load and review screens`

---

### Task 9: Check the small engine and finish the stage

**Files:**
- Create: `checks/engine.check.ts`, `vitest.check.config.ts`, `README.md`, `docs/engine-check.md`

**Interfaces:**
- Consumes: `reviewGame`, `nodePort`
- Produces: `npm run check:engine`

**Gate:** on at least 200 moves outside the book, the small and full engines must agree on *good or bad* for at least 95% of moves. "Bad" means Miss, Inaccuracy, Mistake or Blunder. The check also prints exact label agreement, for information.

> The spec asks for 95% exact agreement. A trial on 132 moves gave 71% exact and 96% good or bad agreement. The small engine agreed exactly with itself only 82% of the time when it was given more thinking time, so labels near a cutoff change easily. The owner must approve this new gate before Task 9 starts.

- [ ] **Step 1: Write the check.** It is a Vitest file with its own config, so it can import the TypeScript code but never runs with `npm test`. `check:engine` is `vitest run --config vitest.check.config.ts`. It reviews games 1 to 6 of [this public file](https://raw.githubusercontent.com/niklasf/python-chess/master/data/pgn/kasparov-deep-blue-1997.pgn), in order, plus any `.pgn` files in `tests/fixtures/amateur/`, until it has 200 moves outside the book. It runs `nodePort('lite-single')` and `nodePort('single')` at 400,000 nodes, prints both percentages, writes them to `docs/engine-check.md`, and fails below the gate.

- [ ] **Step 2: Add at least three games by players rated 800 to 1600** to `tests/fixtures/amateur/`, because strong players rarely blunder. The owner's own games are ideal.

- [ ] **Step 3: Run** `npm run check:engine`. Expected: exit code 0. If it fails, raise the nodes to 800,000 in `EngineClient` and `ENGINE_ID`, and run it again. If it still fails, stop and tell the owner.

- [ ] **Step 4: Measure speed.** Review a 40-move game with `npm run build && npx vite preview` on the owner's laptop and phone. Write both times to `docs/engine-check.md`. The laptop must finish within 2 minutes.

- [ ] **Step 5: Write `README.md`:** what BodurFish is, how to run, test and build it, the licenses, and "BodurFish is not affiliated with Stockfish, Lichess or Chess.com."

- [ ] **Step 6: Run everything:** `npm test && npx playwright test && npm run build`. Expected: all pass.

- [ ] **Step 7: Commit** `chore: engine check and README`

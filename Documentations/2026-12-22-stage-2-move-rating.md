# BodurFish Stage 2: Move Rating Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every move in a review shows a move rating (how strong a player usually needs to be to find a good move there), and the player's own moves get Growth badges and temporary Heroic badges.

**Architecture:** Maia-3 runs in the browser through ONNX Runtime in its own Web Worker, beside the Stockfish worker from stage 1. A second pass runs after the label pass: for each position, `core/rateGame.ts` asks Maia-3 how likely each move is at 21 levels, asks Stockfish about any likely move it has not scored yet, sums the chances of the good group, smooths the curve and reads off the rating. Badges are a pure function of the stored rating, the move and the player's current rating, so they are computed when the review is shown and follow the player's rating as it changes.

**Tech Stack:** As stage 1, plus onnxruntime-web 1.31.1 (browser) and onnxruntime-node 1.31.1 (tests and checks only). Python 3.13 for the one offline reference script.

**Spec:** [BodurFish: project design](Human-style%20chess%20analyzer%20project%20design.md), sections "Move types", "Move rating" and "Build order". Stage 1 plan: [2026-12-21-stage-1-classic-review.md](2026-12-21-stage-1-classic-review.md).

## Global Constraints

- Everything from stage 1 still holds: static files only, English only, no cross-origin isolation headers, `src/core/` never imports from `src/ui/` and never uses `window` or `document`.
- Maia-3 model: `maia3-5m.fp16.onnx` from Hugging Face `bqrio/maia3-onnx`, revision `923df9a2e9396b54a09b168bb858ebbd5e5b76bc`. License AGPL-3.0.
- Reference code for Maia-3: GitHub `CSSLab/maia3`, commit `1e13597c42d4858b7cfd7cfdae01e297263364b2`.
- ONNX Runtime: wasm backend only, `numThreads = 1`, `graphOptimizationLevel: 'basic'` (the model page warns that `all` and `extended` break the fp16 model).
- Levels: 600 to 2600 in steps of 100 (21 levels), on the Lichess blitz scale. `elo_self` and `elo_oppo` are both the level.
- Good group: the best move and every move that loses at most 0.02 expected points, compared after rounding to 4 decimals as in stage 1.
- Move rating: the first level where the smoothed chance of the good group reaches 50%. Above 2600 there are only two bands: `2600+` and `2900+`.
- Temporary Heroic rule: smoothed chance at 2600 below 5%, and Stockfish's best move stayed best from depth 18 onward.
- Heroic badge: the turn is Heroic and missing the good group costs at least 0.05.
- Growth badge: not Heroic, move rating at least 100 above the player's rating (`2600+` counts as 2600), missing costs at least 0.05, and the player's rating is 2500 or less.
- Badges only on the player's own moves, never on Book moves. Badges never change a label or the accuracy score.
- The player's rating is stored on the Lichess blitz scale, as a whole number from 400 to 3300.

**Not in this stage:** On plan, the human pick, comments of any kind (including "far above your level" and "you should see this one"), the trained Heroic model, PGN download with comments, public launch.

## Review Focus

1. Black to move: Maia-3 expects the board mirrored and its moves mirrored. A wrong mirror gives plausible-looking but wrong chances and no error. (Tasks 1 and 2)
2. Maia-3 cannot start (old browser, blocked download, too little memory): labels and accuracy still show, with a clear message where ratings would be. (Task 10)
3. The player presses New game or opens a saved review while ratings are being computed: the rating pass stops and never writes into another game. (Tasks 6 and 10)
4. A review saved during stage 1 has no ratings: opening it shows the labels at once and then adds ratings, using the saved evaluations. (Task 10)
5. Rating lookup by name fails (no blitz games, misspelled name, site unreachable): a clear message, and the level picker and number field still work. (Tasks 8 and 9)

## File Structure

| File | Responsibility |
| --- | --- |
| `scripts/fetch-maia.mjs` | Downloads the model once, checks its hash, copies the ONNX Runtime wasm files into `public/maia/` |
| `scripts/maia_reference.py` | Offline: writes reference chances from the original Maia-3 |
| `scripts/pick-puzzles.mjs` | Offline: picks easy and hard Lichess puzzles for the rating check |
| `src/maia/encoding.ts` | Board to model input, move to model output index |
| `src/maia/maia.ts` | `Maia` class: chances of every legal move at each level |
| `src/maia/maia.worker.ts`, `src/maia/workerRuntime.ts` | Runs the model in a Web Worker |
| `src/core/moveRating.ts` | Levels, smoothing, rating from a curve, Heroic rule, rating text |
| `src/core/rateGame.ts` | Rates one turn and a whole game |
| `src/core/badges.ts` | Badge rules and the player's side |
| `src/core/ratingScale.ts` | Chess.com and FIDE to Lichess blitz, level choices |
| `src/storage/profile.ts` | The player's rating, saved on the device |
| `src/ui/ratingForm.ts` | The "Your rating" panel |
| `bench.html`, `src/bench.ts` | Speed page for Maia-3, also for phones |
| `tests/support/nodeMaia.ts` | Runs the model in Node for tests |
| `checks/rating.check.ts`, `checks/rating-positions.json` | Stage 2 done check |

---

### Task 1: Board and move encoding for Maia-3

**Files:**
- Create: `src/maia/encoding.ts`
- Test: `tests/maiaEncoding.test.ts`

**Interfaces:**
- Consumes: `Color` from `types.ts`
- Produces:

```ts
export const MAIA_MOVES = 4352;
export function encodeBoard(fen: string): Float32Array;       // length 64 * 12, index = square * 12 + channel
export function moveIndex(uci: string, turn: Color): number;  // index into logits_move
```

The encoding copies `tokenize_board` and `get_all_possible_moves` from the reference commit:

- Squares: `a1 = 0, b1 = 1, …, h8 = 63` (file + 8 × rank).
- Channels: pawn 0, knight 1, bishop 2, rook 3, queen 4, king 5 for the side to move; plus 6 for the other side.
- Black to move: every piece moves to `square ^ 56`, and the sides swap, so the mover is always in channels 0 to 5.
- Moves: a move that is not a promotion is `from * 64 + to`. A promotion is `4096 + (fromFile * 8 + toFile) * 4 + piece`, with `q 0, r 1, b 2, n 3`. For Black, flip both ranks (`9 - rank`) first.

- [ ] **Step 1: Write the failing tests**

```ts
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
const channelAt = (t: Float32Array, sq: number) => [...t.slice(sq * 12, sq * 12 + 12)].indexOf(1);

test('white to move', () => {
  const t = encodeBoard(START);
  expect([channelAt(t, 0), channelAt(t, 4), channelAt(t, 60), channelAt(t, 28)]).toEqual([3, 5, 11, -1]);
  expect(t.reduce((a, b) => a + b)).toBe(32);
});
test('black to move is mirrored and the sides swap', () => {
  const t = encodeBoard(AFTER_E4);
  expect(channelAt(t, 4)).toBe(5);    // black king e8 -> e1, mover
  expect(channelAt(t, 36)).toBe(6);   // white pawn e4 -> e5, other side
  expect(channelAt(t, 60)).toBe(11);  // white king e1 -> e8, other side
});
test.each([
  ['e2e4', 'w', 796], ['e7e5', 'b', 796], ['e1g1', 'w', 262], ['e8g8', 'b', 262],
  ['c7b8q', 'w', 4164], ['c7b8n', 'w', 4167], ['a2a1r', 'b', 4097],
] as const)('%s for %s is %i', (uci, turn, index) => expect(moveIndex(uci, turn)).toBe(index));
test('legal moves of every position in opera.pgn and special-moves.pgn map to different indexes below 4352');
```

- [ ] **Step 2: Run** `npx vitest run tests/maiaEncoding.test.ts`. Expected: FAIL, module not found.

- [ ] **Step 3: Implement `encoding.ts`.** Read the board with chess.js.

- [ ] **Step 4: Run** `npx vitest run tests/maiaEncoding.test.ts`. Expected: PASS.

- [ ] **Step 5: Commit** `feat: Maia-3 board and move encoding`

---

### Task 2: Maia-3 chances in Node, checked against the original

**Files:**
- Create: `scripts/fetch-maia.mjs`, `src/maia/maia.ts`, `tests/support/nodeMaia.ts`, `scripts/maia_reference.py`, `tests/fixtures/maia-reference.json` (generated, committed)
- Modify: `src/core/types.ts`, `package.json`, `.gitignore` (`public/maia/`)
- Test: `tests/maia.test.ts`

**Interfaces:**
- Consumes: `encodeBoard`, `moveIndex`, `MAIA_MOVES` from Task 1
- Produces:

```ts
// types.ts
export interface HumanModel {
  // For every legal move, its chance at each level, in the order of `levels`. Each level sums to 1.
  chances(fen: string, levels: readonly number[], signal?: AbortSignal): Promise<Map<string, number[]>>;
}
// maia.ts
export interface MaiaRuntime {   // logits_move for the batch, length batch * 4352
  run(tokens: Float32Array, eloSelf: Float32Array, eloOppo: Float32Array, batch: number): Promise<Float32Array>;
}
export class MaiaError extends Error {}  // "Move ratings could not start in this browser. Labels and accuracy are still correct."
export const MAIA_ID = 'maia3-5m-fp16';
export class Maia implements HumanModel { constructor(runtime: MaiaRuntime) }
// tests/support/nodeMaia.ts
export function nodeMaia(): Promise<MaiaRuntime>;   // onnxruntime-node, reads public/maia/maia3-5m.fp16.onnx
```

- [ ] **Step 1: Write `scripts/fetch-maia.mjs`.** It downloads `https://huggingface.co/bqrio/maia3-onnx/resolve/923df9a2e9396b54a09b168bb858ebbd5e5b76bc/maia3-5m.fp16.onnx` to `public/maia/` unless a file with the right SHA-256 is already there. Download it once, write its SHA-256 into the script as `MAIA_SHA256`, and stop with an error on any mismatch from then on. It also copies the `ort-wasm-simd-threaded*` `.wasm` and `.mjs` files from `node_modules/onnxruntime-web/dist/` to `public/maia/`. Add `onnxruntime-web@1.31.1` to dependencies and `onnxruntime-node@1.31.1` to devDependencies, and run the script in `predev`, `prebuild` and a new `pretest`.

- [ ] **Step 2: Write `scripts/maia_reference.py`.** Install the reference with `pip install git+https://github.com/CSSLab/maia3@1e13597c42d4858b7cfd7cfdae01e297263364b2`. Load the `maia3-5m` checkpoint and run it the way `maia3/uci.py` does (`tokenize_board`, `get_historical_tokens`, the model, `get_legal_moves_mask`, softmax), with the current board repeated as all 8 history slots, because that is what the ONNX export does. For 24 positions and levels 600, 1500 and 2600, write the 10 most likely moves and their chances to `tests/fixtures/maia-reference.json` as `[{ fen, elo, top: [[uci, chance], …] }]`. The positions: the positions before plies 1, 2, 9, 10, 19, 20, 25 and 26 of `opera.pgn`, all 15 positions before a move in `special-moves.pgn` except the first, and the positions before plies 20 and 21 of `tests/fixtures/amateur/lichess-7rzcutsf.pgn`. About half have Black to move, and they include en passant, promotion and castling.

- [ ] **Step 3: Run** `python scripts/maia_reference.py` and commit nothing yet.

- [ ] **Step 4: Write the failing tests** with the real model, except the last one.

```ts
test('every legal move gets a chance, and each level sums to 1', async () => {
  const c = await maia.chances(START, [600, 1500, 2600]);
  expect(c.size).toBe(20);
  for (const i of [0, 1, 2]) expect([...c.values()].reduce((s, v) => s + v[i], 0)).toBeCloseTo(1, 5);
});
test('a weak player usually recaptures the pawn', async () => {
  const c = await maia.chances(AFTER('e4 d5 exd5'), [600]);
  expect(c.get('d8d5')![0]).toBeGreaterThan(0.3);
});
test('strong players find mate in one more often', async () => {
  const p = (await maia.chances('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', [600, 2600])).get('d1d8')!;
  expect(p[1]).toBeGreaterThan(0.5);
  expect(p[1]).toBeGreaterThanOrEqual(p[0]);
});
test('the only legal move has chance 1', async () => {
  expect((await maia.chances('7k/8/8/8/8/8/r7/7K w - - 0 1', [1500])).get('h1g1')).toEqual([1]);
});
test('matches the original Maia-3 within 0.01', async () => {
  for (const { fen, elo, top } of reference) {
    const c = await maia.chances(fen, [elo]);
    for (const [uci, p] of top) expect(Math.abs(c.get(uci)![0] - p)).toBeLessThanOrEqual(0.01);
  }
});
test('an aborted signal rejects with AbortError and never runs the model');  // fake runtime
```

- [ ] **Step 5: Run** `npx vitest run tests/maia.test.ts`. Expected: FAIL.

- [ ] **Step 6: Implement `Maia.chances`.** One `run` per call, with the board repeated once per level. For each level, take the logits of the legal moves only (chess.js `lan` gives the UCI form) and apply softmax over them.

- [ ] **Step 7: Run** `npx vitest run tests/maia.test.ts`. Expected: PASS. If the reference test fails, do not loosen it: stop and tell the owner, because the spec requires the browser model to match the original.

- [ ] **Step 8: Commit** `feat: Maia-3 move chances` with the reference JSON.

---

### Task 3: Maia-3 in the browser, and how fast it runs

**Files:**
- Create: `src/maia/maia.worker.ts`, `src/maia/workerRuntime.ts`, `bench.html`, `src/bench.ts`, `docs/speed.md`
- Modify: `vite.config.ts` (second input `bench.html`)
- Test: `e2e/maia.spec.ts`

**Interfaces:**
- Consumes: `MaiaRuntime`, `MaiaError`, `Maia`, `LEVELS` (define `LEVELS` here in `src/core/moveRating.ts` as the 21 levels; Task 5 adds the rest of the file)
- Produces: `startWorkerRuntime(): Promise<MaiaRuntime>`, which rejects with `MaiaError` when the worker or the model fails, or after 60 s

- [ ] **Step 1: Write the failing browser test** `the speed page finishes`: open `bench.html`, and within 180 s the page shows lines starting `Model loaded in`, `Median per position, 21 levels:` and `Downloaded:`. It runs in all four Playwright projects.

- [ ] **Step 2: Run** `npx playwright test e2e/maia.spec.ts`. Expected: FAIL.

- [ ] **Step 3: Implement the worker and the runtime.** Start the worker with `new Worker(new URL('./maia.worker.ts', import.meta.url), { type: 'module' })`. In the worker set `ort.env.wasm.numThreads = 1` and `ort.env.wasm.wasmPaths` to the `maia/` folder next to the page, and create the session with `executionProviders: ['wasm']`. Messages carry an id, and the tensors are transferred, not copied.

- [ ] **Step 4: Implement the speed page.** It loads the model, runs one warm-up, then times `Maia.chances` with all 21 levels on the 33 positions of `opera.pgn` (bundle the PGN text). It prints the load time, the median time per position, and the total size downloaded (sum of `transferSize` over resource entries), as plain text.

- [ ] **Step 5: Run** `npx playwright test e2e/maia.spec.ts`. Expected: PASS.

- [ ] **Step 6: Measure on real devices.** Run `npm run build && npx vite preview --host`, open `bench.html` on the owner's laptop and phone, and write the three numbers for each device in `docs/speed.md`. If the laptop median is above 500 ms, stop and tell the owner: a 40-move game would then spend over 40 s in Maia-3 alone. If the download is far above the spec's "about 13 MB", say so in the report.

- [ ] **Step 7: Commit** `feat: run Maia-3 in the browser` with the measured numbers in the message.

---

### Task 4: Stockfish search depth and chosen moves

**Files:**
- Modify: `src/engine/engineClient.ts`, `src/core/types.ts`, `tests/review.test.ts`, `tests/store.test.ts`, `tests/engineClient.test.ts` (fakes and expected results gain the new fields)
- Test: `tests/engineClient.test.ts`

**Interfaces:**
- Produces:

```ts
// types.ts
export interface PositionEval {
  lines: EngineLine[];
  depth: number;          // depth of the last complete info line of multipv 1
  bestDepth: number;      // first depth from which multipv 1 always started with the final best move
}
// engineClient.ts
export const ENGINE_ID = `sf19-lite-n${ENGINE_NODES}-pv2-v2`;  // new id, so stage 1 cache entries are not read
evaluate(fen: string, signal?: AbortSignal, searchMoves?: readonly string[]): Promise<PositionEval>;
```

- [ ] **Step 1: Write the failing tests**

```ts
test('searchmoves limits the lines to those moves', async () => {
  const r = await engine.evaluate(START, undefined, ['a2a3', 'h2h3']);
  expect(r.lines.map(l => l.move).sort()).toEqual(['a2a3', 'h2h3']);
});
test('the next plain search has two lines again', async () => {
  await engine.evaluate(START, undefined, ['a2a3', 'h2h3', 'b2b3']);
  const r = await engine.evaluate(START);
  expect(r.lines).toHaveLength(2);
  expect(r.lines.map(l => l.move)).not.toContain('a2a3');
});
test('depth and bestDepth are reported', async () => {
  const r = await engine.evaluate(FEN);
  expect(r.bestDepth).toBeGreaterThanOrEqual(1);
  expect(r.bestDepth).toBeLessThanOrEqual(r.depth);
});
```

  With a scripted fake port, `bestDepth is where the final best move took over for good`: info lines for multipv 1 at depths 1 to 4 with first moves `e2e4, d2d4, e2e4, e2e4`, a `seldepth` on each, then `bestmove e2e4`, give `depth 4, bestDepth 3`.

- [ ] **Step 2: Run** `npx vitest run tests/engineClient.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement.** Before every search send `setoption name MultiPV value N`, where `N` is the number of `searchMoves`, or 2 without them, then `isready`. With moves, use `go nodes 400000 searchmoves …`. Read `depth` with `/\bdepth (\d+)/` so `seldepth` is not matched.

- [ ] **Step 4: Run** `npm test`. Expected: PASS, including the updated stage 1 tests.

- [ ] **Step 5: Commit** `feat: search depth and chosen moves in the engine client`

---

### Task 5: From chances to a move rating

**Files:**
- Modify: `src/core/moveRating.ts`, `src/core/types.ts`
- Test: `tests/moveRating.test.ts`

**Interfaces:**
- Produces:

```ts
// types.ts
export type MoveRating = { level: number } | { band: '2600+' | '2900+' };
// moveRating.ts
export const LEVELS: readonly number[];          // 600, 700, …, 2600
export const GOOD_LOSS = 0.02, HEROIC_MAX_CHANCE = 0.05, HEROIC_MIN_DEPTH = 18;
export function smoothCurve(chances: readonly number[]): number[];  // never falls as the level rises
export function isHeroic(curve: readonly number[], bestDepth: number): boolean;
export function ratingFromCurve(curve: readonly number[], heroic: boolean): MoveRating;
export function ratingValue(r: MoveRating): number;                 // the level, or 2600 / 2900 for a band
export function formatRating(r: MoveRating): string;                // '1840', '≤600', '2600+', '2900+'
```

- [ ] **Step 1: Write the failing tests.** `ramp(level, below, from)` is a test helper: a 21-value curve with `below` at every level under `level` and `from` at `level` and above.

```ts
test.each([
  [[0.1, 0.3, 0.2, 0.6], [0.1, 0.25, 0.25, 0.6]],
  [[0.5, 0.4, 0.3], [0.4, 0.4, 0.4]],
  [[0.1, 0.2, 0.9], [0.1, 0.2, 0.9]],
])('smooths %j', (input, expected) => smoothCurve(input).forEach((v, i) => expect(v).toBeCloseTo(expected[i], 6)));
test.each([
  [ramp(1900, 0.4, 0.6), false, { level: 1850 }],
  [ramp(1900, 0.49, 0.9), false, { level: 1800 }],      // 1802.4 rounds to the nearest 10
  [ramp(600, 0, 0.7), false, { level: 600 }],
  [ramp(2600, 0.1, 0.3), false, { band: '2600+' }],
  [ramp(2600, 0.01, 0.03), true, { band: '2900+' }],
])('rating %#', (curve, heroic, expected) => expect(ratingFromCurve(curve, heroic)).toEqual(expected));
test.each([[0.04, 18, true], [0.05, 30, false], [0.01, 17, false]])(
  'heroic with %d at 2600 and best from depth %i', (p, depth, expected) =>
    expect(isHeroic(ramp(600, 0, p), depth)).toBe(expected));
test('text', () => expect([{ level: 1840 }, { level: 600 }, { band: '2600+' }, { band: '2900+' }].map(formatRating))
  .toEqual(['1840', '≤600', '2600+', '2900+']));
```

- [ ] **Step 2: Run** `npx vitest run tests/moveRating.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement.** `smoothCurve` is the least-squares fit that never falls (pool adjacent violators), with each value limited to 0–1. `ratingFromCurve` finds the first level `k` with `curve[k] >= 0.5`. At `k = 0` the rating is 600. Otherwise it interpolates linearly between `LEVELS[k - 1]` and `LEVELS[k]` and rounds to the nearest 10. With no such level it returns `2900+` when `heroic`, else `2600+`. `isHeroic` is `curve[20] < 0.05 && bestDepth >= 18`.

- [ ] **Step 4: Run** `npx vitest run tests/moveRating.test.ts`. Expected: PASS.

- [ ] **Step 5: Commit** `feat: move rating from human chances`

---

### Task 6: Rate every turn of a game

**Files:**
- Create: `src/core/rateGame.ts`
- Modify: `src/core/review.ts`, `src/core/types.ts`
- Test: `tests/rateGame.test.ts`

**Interfaces:**
- Consumes: `Evaluator`, `EvalCache`, `HumanModel`, `PositionEval`, everything in `moveRating.ts`
- Produces:

```ts
// types.ts
export interface TurnRating {
  rating: MoveRating;
  found: boolean;          // the played move is in the good group
  missCost: number;        // expected points lost by missing the good group; 0 when unknown
  heroic: boolean;
}
export interface GameReview { /* stage 1 fields */ ratings?: TurnRating[]; you?: Color | null }  // ratings: one per move
// review.ts, now exported. The key with searchMoves is the stage 1 key + '|' + the moves sorted and joined by spaces.
export function evaluateCached(fen: string, deps: { engine: Evaluator; cache: EvalCache }, signal: AbortSignal,
  searchMoves?: readonly string[]): Promise<PositionEval>;
// rateGame.ts
export interface RatingDeps { engine: Evaluator; maia: HumanModel; cache: EvalCache }
export const CANDIDATE_MIN_CHANCE = 0.05, MAX_CANDIDATES = 4;
export function rateTurn(fen: string, played: { uci: string; after: number }, deps: RatingDeps, signal: AbortSignal): Promise<TurnRating>;
export function rateGame(review: GameReview, deps: RatingDeps,
  onProgress: (done: number, total: number) => void, signal: AbortSignal): Promise<TurnRating[]>;
```

`Evaluator.evaluate` gains the optional third argument `searchMoves`, as in Task 4.

`rateTurn`, in this order:

1. `ev = evaluateCached(fen)`. `before = expectedPoints(ev.lines[0].score)`. Record the points of each line's move, and `played.after` for the played move.
2. `chances = maia.chances(fen, LEVELS)`.
3. Candidates: moves without recorded points whose highest chance at any level is at least 0.05, most likely first, at most 4. If there are any, `evaluateCached(fen, …, candidates)` and record their points.
4. The good group: recorded moves with `round4(before - points) <= 0.02`.
5. `curve = smoothCurve(sum of the group's chances at each level)`, `heroic = isHeroic(curve, ev.bestDepth)`, `rating = ratingFromCurve(curve, heroic)`.
6. `found` when the played move is in the group. `missCost` is `before - played.after` when not found; when found, it is `before` minus the best recorded points outside the group, or 0 with none.

`rateGame` calls `rateTurn(move.fenBefore, { uci: move.uci, after: move.after }, …)` for each move, in order.

- [ ] **Step 1: Write the failing tests** with a fake engine that records its calls and a fake `HumanModel`, plus one real test.

  - `three equal moves share the chance`: lines `e2e4` and `d2d4` at 0 cp, Maia gives `e2e4, d2d4, g1f3` 0.3 each at every level, the candidate search scores `g1f3` at 0 cp. Rating `{ level: 600 }`. With `d2d4` and `g1f3` at −200 cp instead, rating `{ band: '2600+' }`.
  - `the engine is asked only about new, likely moves`: Maia gives six moves outside the lines with highest chances `0.5, 0.2, 0.1, 0.06, 0.05, 0.04`. The candidate search gets the first four, in that order: the fifth qualifies but the limit is 4, and the sixth is below 0.05.
  - `no candidate search when every likely move is already scored`.
  - `heroic needs a low chance at 2600 and a deep search`: chance 0.03 at all levels, `bestDepth` 20, gives `heroic: true, rating { band: '2900+' }`. `bestDepth` 12 gives `heroic: false, rating { band: '2600+' }`.
  - `a missed group costs the played move's loss`: best line +100 cp (0.591 points), a move outside the group played with `played.after` 0.441, gives `found: false` and `missCost` close to 0.15.
  - `a found move costs the gap to the best move outside the group`: lines at +100 cp and 0 cp, the best move played, gives `found: true` and `missCost` close to 0.091. With a forced move, `missCost: 0`.
  - `rateGame rates every move, reports progress from 0 to total, and makes no new plain engine call for positions the label pass already saved`.
  - `an abort during move 3 rejects with AbortError and asks nothing more of the engine or Maia`.
  - Real engine and real Maia-3, timeout 120 s: `the recapture after 1. e4 d5 2. exd5 rates 1000 or less`.

- [ ] **Step 2: Run** `npx vitest run tests/rateGame.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement** `evaluateCached` (move the cache logic out of `scorePosition`, which then uses it) and `rateGame.ts`.

- [ ] **Step 4: Run** `npm test`. Expected: PASS.

- [ ] **Step 5: Commit** `feat: rate every turn of a game`

---

### Task 7: Badges

**Files:**
- Create: `src/core/badges.ts`
- Test: `tests/badges.test.ts`

**Interfaces:**
- Consumes: `TurnRating`, `ReviewedMove`, `ParsedGame`, `ratingValue`
- Produces:

```ts
export interface Badge { kind: 'Heroic' | 'Growth'; found: boolean }
export const GROWTH_GAP = 100, MIN_MISS_COST = 0.05, GROWTH_MAX_PLAYER = 2500;
export function badgeFor(move: ReviewedMove, turn: TurnRating, playerRating: number): Badge | null;
export function badgeText(b: Badge): string;   // 'Heroic', 'Heroic chance', 'Growth', 'Growth chance'
export function guessSide(game: ParsedGame, names: readonly string[]): Color | null;  // trimmed, case ignored
```

`badgeFor` does not check whose move it is; the caller passes only the player's moves.

- [ ] **Step 1: Write the failing tests.** `turn(o)` starts from `{ rating: { level: 1840 }, found: false, missCost: 0.15, heroic: false }`, and `move(o)` from a Mistake.

```ts
test.each([
  ['Growth chance', {}, {}, 1500],
  ['Growth', { found: true, missCost: 0.12 }, { label: 'Brilliant' }, 1500],
  [null, { rating: { level: 1590 } }, {}, 1500],                     // less than 100 above
  ['Growth chance', { rating: { level: 1600 } }, {}, 1500],          // exactly 100 above
  [null, { missCost: 0.0499 }, {}, 1500],
  ['Growth chance', { rating: { band: '2600+' } }, {}, 2500],
  [null, { rating: { band: '2600+' } }, {}, 2501],                   // no Growth above 2500
  ['Heroic chance', { heroic: true, rating: { band: '2900+' } }, {}, 2700],
  ['Heroic', { heroic: true, found: true, rating: { band: '2900+' } }, { label: 'Best' }, 1200],
  [null, { heroic: true, missCost: 0.04, rating: { band: '2900+' } }, {}, 1200],
  [null, {}, { label: 'Book' }, 1500],
] as const)('%s', (text, t, m, player) => {
  const b = badgeFor(move(m), turn(t), player);
  expect(b && badgeText(b)).toBe(text);
});
test.each([[['magnus'], 'w'], [[' DUKE and Count '], 'b'], [['someone'], null]] as const)(
  'side for %j', (names, side) => expect(guessSide({ ...opera, white: 'Magnus', black: 'Duke and Count' }, names)).toBe(side));
```

- [ ] **Step 2: Run** `npx vitest run tests/badges.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement `badges.ts`.**

- [ ] **Step 4: Run** `npx vitest run tests/badges.test.ts`. Expected: PASS.

- [ ] **Step 5: Commit** `feat: Heroic and Growth badges`

---

### Task 8: The player's rating: lookup, conversion and storage

**Files:**
- Create: `src/core/ratingScale.ts`, `src/storage/profile.ts`
- Modify: `src/core/gameSources.ts`
- Test: `tests/ratingScale.test.ts`, `tests/profile.test.ts`, `tests/gameSources.test.ts`

**Interfaces:**
- Produces:

```ts
// gameSources.ts. New code 'no-rating': "{player}" has no blitz rating on {site}.
export function blitzRating(site: Site, player: string, fetchFn?: typeof fetch): Promise<number>;  // the site's own scale
// ratingScale.ts
export const MIN_RATING = 400, MAX_RATING = 3300;
export function isValidRating(n: number): boolean;     // whole number in range
export function toLichessBlitz(scale: 'chesscom' | 'fide', rating: number): number;  // whole number, limited to the range
export const LEVEL_CHOICES: readonly { name: string; rating: number }[];
// profile.ts
export interface Profile { rating: number; source: 'lichess' | 'chesscom' | 'fide' | 'level' | 'manual'; names: string[] }
export function loadProfile(storage?: Pick<Storage, 'getItem'> | null): Profile | null;   // null when missing or invalid
export function saveProfile(p: Profile, storage?: Pick<Storage, 'setItem'> | null): boolean;  // false when not saved
```

`LEVEL_CHOICES`: Beginner 800, Novice 1100, Intermediate 1400, Club player 1700, Strong club player 2000, Expert 2300, Master 2500.

`toLichessBlitz` interpolates linearly between anchors from [ChessGoals](https://chessgoals.com/rating-comparison/) (July 2026). Outside the anchors it keeps the gap of the nearest anchor.

- Chess.com blitz to Lichess blitz: `500 1090, 600 1160, 700 1225, 800 1290, 900 1360, 1000 1425, 1100 1490, 1200 1555, 1300 1620, 1400 1685, 1500 1755, 1600 1820, 1700 1885, 1800 1950, 1900 2015, 2000 2080, 2100 2145, 2200 2210, 2300 2275, 2400 2340, 2500 2410, 2600 2475, 2700 2540, 2800 2610, 2900 2675, 3000 2745`.
- FIDE to Lichess blitz: `1700 1655, 1740 1755, 1780 1820, 1800 1850, 1820 1885, 1840 1915, 1865 1950, 1890 1980, 1915 2015, 1940 2045, 1965 2080, 2020 2145, 2075 2210, 2135 2275, 2190 2340, 2245 2410, 2300 2475, 2350 2540, 2400 2610, 2445 2675, 2485 2745`. ChessGoals calls its FIDE data unreliable below about 1550, so the result is only a suggestion the player can change, as the spec says.

- [ ] **Step 1: Test in a real browser that both lookups are allowed.** On any `https://` page, both lines must print 200 and no CORS error. Record the result in the commit message.

```js
fetch('https://lichess.org/api/user/DrNykterstein').then(r => console.log(r.status));
fetch('https://api.chess.com/pub/player/erik/stats').then(r => console.log(r.status));
```

- [ ] **Step 2: Write the failing tests**

  - `blitzRating` with a fake `fetchFn`: Lichess reads `https://lichess.org/api/user/{name}` and returns `perfs.blitz.rating`. Chess.com lowercases the name, reads `https://api.chess.com/pub/player/{name}/stats` and returns `chess_blitz.last.rating`. A missing blitz entry, or a Lichess blitz entry with `games: 0`, is `no-rating` with its full message. A 404 is `not-found`, 429 is `busy`, and a rejected fetch or a status of 500 is `unreachable`.
  - `toLichessBlitz`: `chesscom 1000 → 1425`, `chesscom 1050 → 1458`, `chesscom 400 → 990`, `chesscom 3100 → 2845`, `fide 1800 → 1850`, `fide 1500 → 1455`, `fide 2485 → 2745`.
  - `profile`: a saved profile loads again. `null` for a missing key, for text that is not JSON, for a rating of 3301 or 1500.5, for an unknown `source`, and for `names` that is not a list of strings. `loadProfile` returns `null` and `saveProfile` returns `false` when storage throws or is `null`.

- [ ] **Step 3: Run** `npx vitest run tests/ratingScale.test.ts tests/profile.test.ts tests/gameSources.test.ts`. Expected: FAIL.

- [ ] **Step 4: Implement.** In `gameSources.ts`, move the `get` helper out of `recentGames` so both functions share it. The profile key is `bodurfish.profile`. The default storage is `localStorage`, reached inside `try`, because private windows can throw on access.

- [ ] **Step 5: Run** the same command. Expected: PASS.

- [ ] **Step 6: Commit** `feat: the player's rating`

---

### Task 9: The "Your rating" panel

**Files:**
- Create: `src/ui/ratingForm.ts`
- Modify: `src/ui/app.ts`, `src/ui/loadScreen.ts`, `src/ui/style.css`
- Test: `e2e/rating.spec.ts`

**Interfaces:**
- Consumes: `blitzRating`, `toLichessBlitz`, `LEVEL_CHOICES`, `isValidRating`, `loadProfile`, `saveProfile`
- Produces: `createRatingForm(current: Profile | null, onSaved: (p: Profile) => void): { element: HTMLElement }`

**Panel:**

```
Your rating
BodurFish compares each move's difficulty with your rating.
Lichess name  [__________] [Use my Lichess rating]
Chess.com name [_________] [Suggest from Chess.com]
FIDE rating   [____]       [Suggest from FIDE]
Or pick a level [Club player ▾] [Use this level]
Rating (Lichess blitz) [1700]  [Save]
```

The first three buttons and "Use this level" only fill the rating field and remember the source. Save checks the number with `isValidRating`, otherwise it shows "Enter a whole number from 400 to 3300." A name used for a lookup is added to `names`.

- Without a profile, the load screen shows only this panel. After Save it shows the usual load screen with a line on top: "Your rating: 1700 · Change". Change opens the panel again.
- When "Find games" succeeds, the name is added to the profile's `names`, keeping at most 5.
- When the profile cannot be saved, it is kept for this window, and the stage 1 notice already explains that nothing is saved.

- [ ] **Step 1: Write the failing browser tests.** Mock both sites with `page.route`.

  - `a first visit asks for a rating, and it stays after a reload`: pick "Club player", press Use this level and Save. The paste box appears, and after a reload "Your rating: 1700" is shown.
  - `the Lichess name fills in the blitz rating`: the mocked user has blitz 1834. The field shows 1834.
  - `the Chess.com suggestion is converted`: the mocked blitz is 1000. The field shows 1425.
  - `a failed lookup explains itself and the level picker still works`: the mocked user has no blitz rating. The message `"nobody" has no blitz rating on Lichess.` appears, and picking a level and saving still works.
  - `a rating out of range is refused`: 5000 shows the range message and saves nothing.

- [ ] **Step 2: Run** `npx playwright test e2e/rating.spec.ts`. Expected: FAIL.

- [ ] **Step 3: Implement the panel**, with `textContent` only, as in stage 1. Update the stage 1 browser tests so they save a rating first.

- [ ] **Step 4: Run** `npx playwright test`. Expected: PASS in all four projects.

- [ ] **Step 5: Commit** `feat: your rating panel`

---

### Task 10: Ratings and badges on the review screen

**Files:**
- Modify: `src/ui/app.ts`, `src/ui/reviewScreen.ts`, `src/ui/style.css`, `README.md`
- Test: `e2e/review.spec.ts`

**Interfaces:**
- Consumes: `rateGame`, `Maia`, `startWorkerRuntime`, `MaiaError`, `badgeFor`, `badgeText`, `guessSide`, `formatRating`, `loadProfile`
- Produces, in `ReviewScreen`:

```ts
showReview(review: GameReview, playerRating: number): void;
setRatingProgress(done: number, total: number): void;
showRatings(ratings: TurnRating[]): void;
showRatingError(message: string): void;
onSideChange(cb: (you: Color | null) => void): void;
```

**Flow in `app.ts`:** after the label pass, save the review and show it at once. Then start the rating pass on the same engine and a Maia-3 worker that starts on first use and is reused, with the same `AbortController` as the review. When it finishes, save the review again with `ratings` and show them. A saved review without `ratings` runs only the rating pass when opened. A `MaiaError` shows its message in place of the ratings, and the next review tries to start Maia-3 again.

**Screen:**

```
Your side: (•) Morphy  ( ) Duke and Count  ( ) Neither
Finding move ratings… 12 of 33                     <- only while the pass runs
10. Nxb5  !! Brilliant  2140  🌱 Growth
            cxb5  ? Mistake   1250
Selected: 10. Nxb5  !! Brilliant  🌱 Growth
Move rating 2140: about half of players rated 2140 find a good move here.
```

- The side starts from `review.you`, then from `guessSide` with the profile's names and the name used for "Find games", else Neither. Changing it saves the review and redraws the badges, with no new analysis. With Neither, the line "Choose your side to see badges." appears under the choice.
- Badge tags: Heroic `⚔`, Growth `🌱`, followed by the `badgeText` words. Only on the player's moves.
- Rating text for the selected move, by `formatRating`:
  - a level: "Move rating {n}: about half of players rated {n} find a good move here."
  - `≤600`: "Move rating 600 or less: almost every player finds a good move here."
  - `2600+`: "Move rating 2600+: very hard, but a super GM would probably find it."
  - `2900+`: "Move rating 2900+: a super GM would probably miss it."
- Under the move list: "Move ratings use the Lichess blitz scale. Slow games may look slightly harder than they were."
- The footer adds Maia-3 (AGPL-3.0) and ONNX Runtime (MIT) with links, and so does `README.md`.

- [ ] **Step 1: Write the failing browser tests.** Save a rating of 800 first.

  - `ratings appear after the labels`: paste `opera.pgn`. The labels appear, then every move shows a rating within 300 s.
  - `badges follow the side`: with the side set to Morphy, at least one White move shows "Growth" and no Black move shows a badge. With Neither, no badges and the hint line.
  - `New game during the rating pass stops it`: start `opera.pgn`, press New game once the labels show, review `special-moves.pgn`. Only its ratings appear, and the saved Opera review has no `ratings`.
  - `a saved review without ratings gets them when opened`: review `special-moves.pgn`, remove `ratings` from the saved record with `page.evaluate` on IndexedDB `bodurfish`, reload, open it. The labels show at once, then the ratings.
  - `ratings that cannot start leave the labels`: abort requests to `**/maia/**` with `page.route`. The labels and accuracy show, with "Move ratings could not start in this browser. Labels and accuracy are still correct."

- [ ] **Step 2: Run** `npx playwright test e2e/review.spec.ts`. Expected: FAIL.

- [ ] **Step 3: Implement.**

- [ ] **Step 4: Run** `npm test && npx playwright test && npm run build`. Expected: all pass.

- [ ] **Step 5: Commit** `feat: move ratings and badges in the review`

---

### Task 11: Check the ratings and finish the stage

**Files:**
- Create: `scripts/pick-puzzles.mjs`, `checks/rating-positions.json` (generated, committed), `checks/rating.check.ts`, `docs/rating-check.md`
- Modify: `package.json`, `docs/speed.md`, `README.md`

**Interfaces:**
- Consumes: `rateTurn`, `reviewGame`, `rateGame`, `nodePort`, `nodeMaia`
- Produces: `npm run check:rating` (`vitest run --config vitest.check.config.ts checks/rating.check.ts`). `check:engine` now names `checks/engine.check.ts` the same way.

The spec's done test for this stage: simple recaptures rate low, known hard moves rate high, and equal moves do not inflate the rating.

- [ ] **Step 1: Write `scripts/pick-puzzles.mjs`.** It streams `https://database.lichess.org/lichess_db_puzzle.csv.zst` (CC0) through Node's zstd decompression and stops once it has 10 puzzles of each kind: easy (rating 1000 or less) and hard (rating 2700 or more), both with popularity at least 90, at least 1,000 plays, and no `mateIn1` theme. Columns are `PuzzleId,FEN,Moves,Rating,…`. The first move in `Moves` is the opponent's: play it on `FEN`, and the puzzle position and solution are the position after it and the second move. Write `{ puzzles: [{ id, rating, fen, solution, kind }] }`.

- [ ] **Step 2: Write the check.** Each position is rated with `rateTurn`, with the best move as the played move.

  | Group | Positions | Gate |
  | --- | --- | --- |
  | Simple recaptures | after `e4 d5 exd5`; `e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4`; `e4 c5 Nf3 d6 d4 cxd4`; `d4 Nf6 c4 e6 Nc3 Bb4 a3 Bxc3+`; `e4 e5 Nf3 Nc6 Bb5 a6 Bxc6` | each 1000 or less |
  | Equal moves | the last two recaptures above, where two recaptures are about equal | each rates no higher than when only Stockfish's first move counts as good |
  | Easy puzzles | 10 from the JSON | median 1400 or less |
  | Hard puzzles | 10 from the JSON | median at least 2200, none below 1600 |
  | Heroic is rare | every move of the engine check's games, both sides | Heroic on at most 2% of moves outside the book |

  It writes every rating, each gate's result, and the share of Growth moves for a player rated 1500, to `docs/rating-check.md`, and fails if a gate fails.

- [ ] **Step 3: Run** `npm run check:rating`. Expected: exit code 0. If a gate fails, do not change the numbers: stop and show the owner the report. The spec calls the Heroic numbers "starting guesses to tune", and that is the owner's call.

- [ ] **Step 4: Measure the full review.** With `npm run build && npx vite preview --host`, review a 40-move game on the owner's laptop and phone. Write the time to labels and the time to ratings for each to `docs/speed.md`. Labels on the laptop must still arrive within 2 minutes.

- [ ] **Step 5: Run everything:** `npm test && npx playwright test && npm run build`. Expected: all pass.

- [ ] **Step 6: Tick the spec's open question** "Before stage 2: how fast do Stockfish and Maia-3 run together" in the design document, with a link to `docs/speed.md`, and update `README.md` with the new scripts.

- [ ] **Step 7: Commit** `chore: rating check and stage 2 speed`

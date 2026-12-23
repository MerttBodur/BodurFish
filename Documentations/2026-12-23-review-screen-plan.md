# Review Screen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn BodurFish's review into a Chess.com-style game review (coach comments, evaluation bar, graph, label stickers) with no rating step in front of it; move ratings stay as background work for the Growth and Heroic badges.

**Architecture:** Core gains per-move engine data, a game-rating source, board helpers, a fork detector, a fact finder and a template coach, all pure TypeScript under `src/core/` and unit-tested with vitest. The UI keeps vanilla DOM with the `el()` helper and chessground, split into small files under `src/ui/review/`, restyled to the handoff's light theme. End-to-end tests (Playwright) follow each UI change.

**Tech Stack:** Vite 8, TypeScript 7, vitest 5, Playwright 1.66, chess.js 1.4.0, chessground 9.2.1, Stockfish 19 WASM, Maia-3 via onnxruntime-web, idb.

**Spec:** [2026-12-23-review-screen-design.md](2026-12-23-review-screen-design.md), with [chess-review-handoff/HANDOFF.md](chess-review-handoff/HANDOFF.md), [Main.dc.html](chess-review-handoff/Main.dc.html) and [screenshot.png](chess-review-handoff/screenshot.png) as the look and markup reference. Executors read the spec and the handoff before their task.

## Global Constraints

- `src/core/` never imports from `src/ui/` and never uses `window` or `document`.
- No third-party requests from the site. Rubik comes from `@fontsource/rubik` (npm, SIL OFL), imported in CSS.
- English only. Static files only, all analysis in the browser.
- Each UI file under 400 lines; functions under 50 lines.
- Colors exactly as HANDOFF.md "Colors"; font Rubik 400/500/700/800/900; card radius 24px; buttons radius 14-16px and at least 44px tall.
- Code ported from lichess-puzzler `tagger/cook.py` keeps a comment crediting it (AGPL-3.0, <https://github.com/ornicar/lichess-puzzler>), and the footer credits it.
- Move rating numbers and rating sentences never appear on screen.
- The coach never states a piece, square, capture or mate that chess.js has not confirmed by playing the moves.
- Unit tests: run from PowerShell in `C:\Users\mert_\source\BodurFish` (uppercase drive; lowercase `c:` makes vitest load twice and fail). Command form: `npx vitest run tests/<file>.test.ts`.
- End-to-end checks during a task: `npx playwright test e2e/<file>.spec.ts --project=chromium`. The full four-browser run happens once, in Task 12.
- Commit messages: conventional type prefix, ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. **A game ending in checkmate or stalemate:** the last move has `evalAfter: null` and `lineAfter: []`. The eval text shows the result, the bar is full or centered, the coach and facts do not throw. Pinned in Task 1 (data), Task 5 (facts) and Task 9 (format).
2. **A one-move game:** the graph has two points and no division by zero; the mistakes list may be empty. Pinned in Task 10 (graph).
3. **Promotions inside engine lines** (5-character UCI such as `c7c8q`): SAN conversion and material counting count the new queen. Pinned in Task 3.
4. **Reviews saved before this change** (no `version`, no new fields): opening one re-runs the review and keeps the side the player chose. Pinned in Task 7 (e2e).
5. **A flipped board:** the sticker sits on the destination square, and the eval bar turns over with the board. Pinned in Task 9 (format unit test and the flip e2e test).

---

### Task 1: Per-move engine data and review version

**Files:**

- Modify: `src/core/types.ts`, `src/core/review.ts`
- Test: `tests/review.test.ts`; also fix compile of `tests/badges.test.ts` (its `move()` helper must supply the new fields)

**Interfaces:**

- Produces, in `types.ts`:
  - `ReviewedMove` gains `evalAfter: Score | null` (White's view; `null` when the game is over after the move), `lineAfter: string[]` (UCI pv from `fenAfter`, `[]` when the game is over), `bestLine: string[]` (UCI pv from `fenBefore`, starting with the best move).
  - `GameReview` gains `version?: number` and `startEval?: Score` (White's view, the starting position).
- Produces, in `review.ts`: `export const REVIEW_VERSION = 2;` and `export function isCurrentReview(r: GameReview): boolean` (true only when `r.version === REVIEW_VERSION`). `reviewGame` sets `version: REVIEW_VERSION` and `startEval`.
- White's view means: if the side to move in the scored FEN is Black, negate `value` (for both `cp` and `mate`).

- [ ] **Step 1: Write the failing tests** in `tests/review.test.ts`, using the existing `fakeEngine` (score 0, best = first legal move) and a new fake whose score is `{ type: 'cp', value: 50 }` for the side to move:

```ts
test('each move keeps the engine lines and the score after it, from White\'s side', async () => {
  const r = await reviewGame(parseGame(fixture('special-moves.pgn')), { engine: fiftyEngine(), cache: memoryCache() }, () => {}, signal());
  expect(r.version).toBe(REVIEW_VERSION);
  expect(r.startEval).toEqual({ type: 'cp', value: 50 });
  expect(r.moves[0].evalAfter).toEqual({ type: 'cp', value: -50 });  // Black to move after 1. e4
  expect(r.moves[1].evalAfter).toEqual({ type: 'cp', value: 50 });
  expect(r.moves[0].bestLine[0]).toBe(new Chess(r.moves[0].fenBefore).moves({ verbose: true })[0].lan);
  expect(r.moves[0].lineAfter.length).toBeGreaterThan(0);
});

test('a move that ends the game has no score and no line after it', async () => {
  const r = await reviewGame(parseGame('1. f3 e5 2. g4 Qh4# 0-1'), { engine: fakeEngine(), cache: memoryCache() }, () => {}, signal());
  expect(r.moves[3]).toMatchObject({ evalAfter: null, lineAfter: [] });
});

test('isCurrentReview tells old saved reviews apart', () => {
  expect(isCurrentReview({ version: REVIEW_VERSION } as GameReview)).toBe(true);
  expect(isCurrentReview({} as GameReview)).toBe(false);
});
```

- [ ] **Step 2: Run and see them fail**

Run: `npx vitest run tests/review.test.ts`
Expected: FAIL (`REVIEW_VERSION` not exported, fields undefined).

- [ ] **Step 3: Implement.** In `reviewGame`, `Scored` also keeps the White's-view score of `lines[0]` (or `null` when there are no lines). Fill the three fields per move and the two per review. Update `move()` in `tests/badges.test.ts` with `evalAfter: null, lineAfter: [], bestLine: []`.

- [ ] **Step 4: Run tests and type check**

Run: `npx vitest run tests/review.test.ts tests/badges.test.ts` then `npx tsc --noEmit`
Expected: PASS, no type errors.

- [ ] **Step 5: Commit**

```bash
git add src/core/types.ts src/core/review.ts tests/review.test.ts tests/badges.test.ts
git commit -m "feat: keep engine lines and scores per reviewed move"
```

---

### Task 2: The player's rating from the game file

**Files:**

- Modify: `src/core/types.ts`, `src/core/pgn.ts`, `src/core/badges.ts`
- Create: `src/core/playerRating.ts`
- Test: `tests/pgn.test.ts`, `tests/badges.test.ts`, create `tests/playerRating.test.ts`

**Interfaces:**

- Produces: `ParsedGame` gains optional `site?: string`, `whiteElo?: number`, `blackElo?: number` (from `Site`, `WhiteElo`, `BlackElo`; Elo only when the tag is a whole number).
- Produces: `export function playerRating(game: ParsedGame, you: Color | null, saved: number | null): number | null` in `playerRating.ts`.
  1. When `you` is a color and `game.site` matches `/lichess\.org/i`, that side's Elo as is; when it matches `/chess\.com/i`, `toLichessBlitz('chesscom', elo)`. Used only if `isValidRating` holds for the result.
  2. Else `saved`.
  3. Else `null`.
- Changes: `badgeFor(move, turn, playerRating: number | null)`: with `null`, Growth is never given; Heroic still is.

- [ ] **Step 1: Write the failing tests**

```ts
// tests/pgn.test.ts
test('keeps the site and both ratings', () => {
  const g = parseGame('[Site "https://lichess.org/abc"]\n[WhiteElo "1840"]\n[BlackElo "?"]\n\n1. e4 *');
  expect(g).toMatchObject({ site: 'https://lichess.org/abc', whiteElo: 1840 });
  expect(g.blackElo).toBeUndefined();
});

// tests/playerRating.test.ts
const game = (site: string) => ({ ...parseGame('1. e4 *'), site, whiteElo: 1000, blackElo: 1500 });
test.each([
  ['https://lichess.org/x', 'w', 1700, 1000],
  ['https://lichess.org/x', 'b', null, 1500],
  ['Chess.com', 'w', null, 1425],          // through the Chess.com table
  ['Some club', 'w', 1700, 1700],          // unknown site: the saved rating
  ['Some club', 'w', null, null],
  ['https://lichess.org/x', null, 1700, 1700],
] as const)('%s as %s with saved %s gives %s', (site, you, saved, expected) =>
  expect(playerRating(game(site), you, saved)).toBe(expected));
test('an Elo out of range falls back to the saved rating', () =>
  expect(playerRating({ ...game('lichess.org'), whiteElo: 100 }, 'w', 1600)).toBe(1600));

// tests/badges.test.ts (add to the table)
//   ['Heroic chance', { heroic: true, rating: { band: '2900+' } }, {}, null],
//   [null, {}, {}, null],    // Growth needs a rating
```

- [ ] **Step 2: Run and see them fail**

Run: `npx vitest run tests/pgn.test.ts tests/playerRating.test.ts tests/badges.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement** the three changes above. `parseGame` reads tags with the existing `readTags`.

- [ ] **Step 4: Run tests and type check**

Run: `npx vitest run tests/pgn.test.ts tests/playerRating.test.ts tests/badges.test.ts` then `npx tsc --noEmit`
Expected: PASS. (`src/ui/` callers still pass a number, which stays valid.)

- [ ] **Step 5: Commit** with message `feat: read the player's rating from the game file`.

---

### Task 3: Board helpers (lines, SAN, material)

**Files:**

- Create: `src/core/board.ts`
- Test: `tests/board.test.ts`

**Interfaces:**

- Produces:
  - `export type PieceName = 'king' | 'queen' | 'rook' | 'bishop' | 'knight' | 'pawn';`
  - `export type Thing = Exclude<PieceName, 'king'> | 'material';` (what was lost or won)
  - `export const VALUES: Record<PieceSymbol, number>`: p 1, n 3, b 3, r 5, q 9, k 0.
  - `export function pieceName(p: PieceSymbol): PieceName`
  - `export function uciToSan(fen: string, uci: string): string | null` (`null` if illegal)
  - `export function lineToSan(fen: string, line: readonly string[], max: number): string[]` (stops at the first illegal move)
  - `export function materialBalance(fen: string, color: Color): number` (color's material minus the other side's, by `VALUES`)
  - `export interface Played { fen: string; captured: { color: Color; piece: PieceSymbol; square: Square }[] }`
  - `export function playQuiet(fen: string, line: readonly string[]): Played | null`: plays up to 6 plies; after that keeps going while the last played ply was a capture, up to 10 plies; stops early when the line ends; `null` if any move is illegal. `captured` lists every capture in order (en passant counts as a pawn).
  - `export function nameThing(captured: readonly PieceSymbol[], net: number): Thing`: the largest captured piece whose value is at most `net`; when that is a pawn and `net >= 2`, or there is none, `net === 1 ? 'pawn' : 'material'`.

- [ ] **Step 1: Write the failing tests** with these names and assertions (the builder picks legal lines that produce them):

```ts
test('uciToSan reads promotions', () => expect(uciToSan('8/2P5/8/8/8/8/8/k6K w - - 0 1', 'c7c8q')).toBe('c8=Q+'));
test('uciToSan gives null for an illegal move', () => expect(uciToSan(START, 'e2e5')).toBeNull());
test('lineToSan stops at an illegal move', () => expect(lineToSan(START, ['e2e4', 'e7e5', 'a1a5'], 6)).toEqual(['e4', 'e5']));
test('materialBalance counts a promoted queen', () => {
  const p = playQuiet('8/2P5/8/8/8/8/8/k6K w - - 0 1', ['c7c8q'])!;
  expect(materialBalance(p.fen, 'w')).toBe(9);
});
test('playQuiet plays 6 plies of a quiet line', () => expect(plies(playQuiet(START, TEN_QUIET_PLIES)!)).toBe(6));
test('playQuiet finishes a trade that is still going at ply 6', ...);   // plies 6 and 7 capture, 8 quiet: plays 8
test('playQuiet stops at 10 plies', ...);                                 // captures at plies 6-10: plays 10
test('playQuiet gives null for an illegal move', () => expect(playQuiet(START, ['e2e4', 'e2e4'])).toBeNull());
test.each([[['q'], 9, 'queen'], [['q'], 4, 'material'], [['n', 'p'], 3, 'knight'], [['p'], 1, 'pawn'], [['p', 'p'], 2, 'material']] as const)(
  'nameThing(%j, %d) is %s', (c, net, thing) => expect(nameThing(c, net)).toBe(thing));
```

(`plies` = the number of moves played, which the builder exposes for the test through `Played`, for example a `plies: number` field. If added, list it in `Played`.)

- [ ] **Step 2: Run and see them fail.** Run: `npx vitest run tests/board.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** with chess.js (`move({ from, to, promotion })` throws on illegal moves: catch and return `null`).
- [ ] **Step 4: Run.** Run: `npx vitest run tests/board.test.ts`. Expected: PASS.
- [ ] **Step 5: Commit** with message `feat: board helpers for lines and material`.

---

### Task 4: Fork detector (ported from lichess-puzzler)

**Files:**

- Create: `src/core/fork.ts`
- Test: `tests/fork.test.ts`

**Interfaces:**

- Consumes: `VALUES`, `PieceName`, `pieceName` from Task 3.
- Produces: `export function forkBy(fenBefore: string, uci: string): { forker: PieceName; targets: [PieceName, PieceName] } | null`. Plays `uci`, then decides whether the moved piece forks, by the `cook.py` `fork` rule:
  - the moved piece is not a king;
  - it is not in a bad spot: it is attacked, and either it has no defender or it is attacked by a piece worth less (king counts as 99 here);
  - count the opponent's non-pawn pieces it attacks that are worth more than it (king 99), or that are hanging (no defender) and do not themselves attack the forking square;
  - a fork when the count is at least 2. `targets` are the two most valuable counted pieces, most valuable first.
- Uses chess.js `attackers(square, color)` for attacks and defenders. Header comment credits `tagger/cook.py` from lichess-puzzler, AGPL-3.0.

- [ ] **Step 1: Write the failing tests**

```ts
// Black's Nc2+ forks the white king on e1 and rook on a1.
const AFTER_KE1 = '4k3/8/8/8/3n4/8/8/R3K3 b - - 1 1';
test('a knight check that hits king and rook', () =>
  expect(forkBy(AFTER_KE1, 'd4c2')).toEqual({ forker: 'knight', targets: ['king', 'rook'] }));
test('no fork when the forking knight can simply be taken', () =>   // Bb1 takes the undefended knight
  expect(forkBy('4k3/8/8/8/3n4/8/8/RB2K3 b - - 0 1', 'd4c2')).toBeNull());
test('attacking one piece is not a fork', () =>
  expect(forkBy('4k3/8/8/8/3n4/8/8/4K3 b - - 1 1', 'd4c2')).toBeNull());
test('a king move is never a fork', ...);   // builder picks a king move that attacks two pieces
```

- [ ] **Step 2: Run and see them fail.** Run: `npx vitest run tests/fork.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `forkBy`.**
- [ ] **Step 4: Run.** Run: `npx vitest run tests/fork.test.ts`. Expected: PASS.
- [ ] **Step 5: Commit** with message `feat: fork detector ported from lichess-puzzler`.

---

### Task 5: Facts (group A)

**Files:**

- Create: `src/core/facts.ts`
- Test: `tests/facts.test.ts`

**Interfaces:**

- Consumes: Task 1 fields; Task 3 `playQuiet`, `materialBalance`, `nameThing`, `uciToSan`, `pieceName`; Task 4 `forkBy`.
- Produces:

```ts
export type Fact =
  | { kind: 'mateAllowed'; n: number; reply: string | null }   // reply: SAN, only when n === 1
  | { kind: 'mateMissed'; n: number; best: string }
  | { kind: 'forkAllowed'; reply: string; targets: [PieceName, PieceName] }
  | { kind: 'fork'; targets: [PieceName, PieceName] }
  | { kind: 'materialLost'; thing: Thing; undefended: { piece: PieceName; square: Square } | null }
  | { kind: 'materialMissed'; thing: Thing; best: string }
  | { kind: 'materialWon'; thing: Thing };
export const BAD_LABELS: ReadonlySet<Label>;   // Inaccuracy, Mistake, Miss, Blunder
export function findFact(move: ReviewedMove, before: Score | null, prev: ParsedMove | undefined): Fact | null;
```

`before` is the White's-view score of the position before the move: the previous move's `evalAfter`, or the review's `startEval` for ply 1. `prev` is the previous move.

The rules are in the spec, section "Facts (group A)". Checked in this order, first match wins, and the label decides which may apply. Bad labels may get facts 1 to 5; other labels may get `fork` and `materialWon`.

1. `mateAllowed`: `evalAfter` is mate for the opponent (White's view sign against the mover) and `before` was not. Confirmed by playing `lineAfter` from `fenAfter` and reaching checkmate; `reply` is `lineAfter[0]` as SAN when `n === 1`.
2. `mateMissed`: `before` is mate for the mover, the move is not itself checkmate, and `evalAfter` is not mate for the mover. Confirmed by playing `bestLine` from `fenBefore` to checkmate; `best` = `move.bestSan`.
3. `forkAllowed` (bad labels): `forkBy(fenAfter, lineAfter[0])`. `fork` (good labels): `forkBy(fenBefore, move.uci)`.
4. `materialLost`: baseline FEN = `prev.fenBefore` when `prev` was a capture, else `move.fenBefore`. End = `playQuiet(fenAfter, lineAfter)`. Net = balance(baseline) - balance(end), from the mover's side; a fact when net is at least 1. `thing` = `nameThing(mover's pieces captured, including prev's capture when the baseline moved back, net)`. `undefended` when the first capture in `lineAfter` takes a mover piece that, in `fenAfter`, is attacked by the opponent and has no defender.
5. `materialMissed`: best = `playQuiet(fenBefore, bestLine)`; played = `playQuiet(fenBefore, [move.uci, ...lineAfter])`. A fact when balance(best) - balance(played) is at least 1 and balance(best) - balance(baseline) is at least 1. `thing` from the opponent's pieces captured in the best line and that second difference.
6. `materialWon`: as 4 with the sign turned: balance(end) - balance(baseline) is at least 1. `thing` from the opponent's pieces captured.

Any `null` from `playQuiet` or `uciToSan`, or an empty line, drops that fact and checking moves on.

The spec says a fact also carries "the squares it concerns". No screen element uses them in this build, so `Fact` leaves them out (YAGNI); add them when something draws them.

- [ ] **Step 1: Write the failing tests.** A helper `reviewed(fenBefore, uci, label, { lineAfter, bestLine, evalAfter })` builds a `ReviewedMove` with chess.js (`san`, `fenAfter`, `bestSan` from `bestLine[0]`).

```ts
const FOOL = 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2';
const FOOL_BLACK = 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2';
test('mate allowed, in one', () => expect(findFact(
  reviewed(FOOL, 'g2g4', 'Blunder', { lineAfter: ['d8h4'], evalAfter: { type: 'mate', value: -1 } }),
  { type: 'cp', value: -30 }, undefined)).toEqual({ kind: 'mateAllowed', n: 1, reply: 'Qh4#' }));
test('mate missed', () => expect(findFact(
  reviewed(FOOL_BLACK, 'd7d6', 'Blunder', { bestLine: ['d8h4'], lineAfter: ['b1c3'], evalAfter: { type: 'cp', value: -200 } }),
  { type: 'mate', value: -1 }, undefined)).toEqual({ kind: 'mateMissed', n: 1, best: 'Qh4#' }));
test('fork allowed', () => expect(findFact(
  reviewed('4k3/8/8/8/3n4/8/3K4/R7 w - - 0 1', 'd2e1', 'Blunder', { lineAfter: ['d4c2', 'e1d1', 'c2a1'], evalAfter: { type: 'cp', value: -500 } }),
  { type: 'cp', value: -300 }, undefined)).toEqual({ kind: 'forkAllowed', reply: 'Nc2+', targets: ['king', 'rook'] }));
test('material lost, with the undefended piece', () => expect(findFact(
  reviewed('4k3/8/8/3q4/8/8/8/4KB2 w - - 0 1', 'f1c4', 'Blunder', { lineAfter: ['d5c4', 'e1d2'], evalAfter: { type: 'cp', value: -1200 } }),
  { type: 'cp', value: -900 }, undefined)).toEqual({ kind: 'materialLost', thing: 'bishop', undefended: { piece: 'bishop', square: 'c4' } }));
test('material missed', () => expect(findFact(
  reviewed('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1', 'e1e2', 'Mistake', { bestLine: ['d1d5'], lineAfter: ['d5a5'], evalAfter: { type: 'cp', value: -400 } }),
  { type: 'cp', value: 900 }, undefined)).toEqual({ kind: 'materialMissed', thing: 'queen', best: 'Rxd5' }));
test('material won', () => expect(findFact(
  reviewed('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1', 'd1d5', 'Best', { lineAfter: ['e8e7'], evalAfter: { type: 'cp', value: 900 } }),
  { type: 'cp', value: 900 }, undefined)).toEqual({ kind: 'materialWon', thing: 'queen' }));
test('an ordinary recapture wins nothing', ...);   // 1. e4 d5 2. exd5 Qxd5 from parseGame; Qxd5 as Best, lineAfter ['b1c3'], prev = exd5: null
test('a Brilliant sacrifice gets no loss fact', ...);  // the material-lost position labelled Brilliant: null
test('an illegal engine line gives no fact', ...);     // the material-lost position with lineAfter ['a1a2']: null
test('the last move of a finished game gives no fact and does not throw', ...);  // Qh4# itself, evalAfter null, lineAfter []
```

- [ ] **Step 2: Run and see them fail.** Run: `npx vitest run tests/facts.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement `findFact`**, one small function per fact, under 50 lines each.
- [ ] **Step 4: Run.** Run: `npx vitest run tests/facts.test.ts`. Expected: PASS.
- [ ] **Step 5: Commit** with message `feat: find one confirmed fact per move`.

---

### Task 6: Coach text

**Files:**

- Create: `src/core/coach.ts`, `src/core/coachTemplates.ts` (sentence data only)
- Test: `tests/coach.test.ts`

**Interfaces:**

- Consumes: `findFact`, `Fact`, `BAD_LABELS` (Task 5); `Badge`, `badgeText` (`badges.ts`); `GameReview`.
- Produces:

```ts
export interface Coach { tag: string; title: string; text: string }
export function coachGame(review: GameReview, you: Color | null, badges: readonly (Badge | null)[]): Coach[];  // one per move
export function startCoach(review: GameReview, you: Color | null): Coach;
export const TEMPLATES: Record<Situation, { titles: string[]; texts: string[] }>;  // in coachTemplates.ts
```

`Situation` keys: `mateAllowed`, `mateAllowedInOne`, `mateMissed`, `mateMissedInOne`, `forkAllowed`, `fork`, `materialLost`, `materialMissed`, `materialWon`, `undefended`, `fallbackBad`, `best`, `excellent`, `good`, `great`, `brilliant`, `book`, `growthChance`, `heroicChance`, `growthFound`, `heroicFound`. Each has 3 to 5 `texts` and 3 to 5 `titles` (the badge and `undefended` situations have texts only; they add a sentence and never set the title).

Canonical sentences (the first variant of each). Every other variant uses exactly the same placeholders:

| Situation | Text | Title |
| --- | --- | --- |
| mateAllowed | `This allows checkmate in {n}.` | `Checkmate is coming` |
| mateAllowedInOne | `This allows {reply}, checkmate.` | `Checkmate is coming` |
| mateMissed | `{Owner} missed mate in {n}, starting with {best}.` | `A missed mate` |
| mateMissedInOne | `{Owner} missed mate with {best}.` | `A missed mate` |
| forkAllowed | `This lets {reply} fork {owners} {piece1} and {piece2}.` | `Watch the fork` |
| fork | `Fork! This attacks {others} {piece1} and {piece2}.` | `Fork!` |
| materialLost | `This loses {thing}.` | `This loses {thing}` |
| undefended | `{Owners} {piece} on {square} was not defended.` | (none) |
| materialMissed | `{Owner} missed a chance to win {thing} with {best}.` | `Free material` |
| materialWon | `This wins {thing}.` | `Free material` |
| fallbackBad | `{Label}. {best} was best.` | `{Label}` |
| best / excellent / good / great / brilliant | `The best move.` / `Nearly the best move.` / `A solid move.` / `The only good move here.` / `A sound sacrifice.` | per label |
| book | `A known opening move.{opening}` | `Opening move` |
| growthChance | `The move that held, {best}, is above your level today. Worth learning.` | (none) |
| heroicChance | `{best} was very hard to find, even for a top grandmaster.` | (none) |
| growthFound | `You found a move that players at your level usually miss.` | (none) |
| heroicFound | `Few top grandmasters would have found this.` | (none) |

Rules:
- `{thing}`: `a knight` etc., or `material`. `{opening}`: ` ` + opening name + `.`, or empty when unknown.
- Owner wording, for the mover's side: `{Owner}` is the subject (`You` / `White`), `{Owners}` the possessive at the start of a sentence (`Your` / `White's`), and `{owners}` the possessive inside one (`your` / `White's`). `{others}` is the other side's possessive (`your` / `Black's`). The player's side is "you"; the other side gets its color name. With `you === null`, color names for both.
- The text is the fact sentence, then `undefended` if present, then the badge sentence if there is a badge. With no fact: `fallbackBad` for bad labels, else the label's own sentence.
- Tag: `{n}. {san}: {label in lower case}` for White, `{n}… {san}: …` for Black, plus ` · {badgeText}` with a badge (for example `18. Re2: mistake · Growth chance`).
- Variant order: one deck per situation (texts and titles separately), shuffled with a PRNG seeded from an FNV-1a hash of `review.game.id + '|' + key`. A deck is drawn in order and reshuffled from the same PRNG when it runs out. `coachGame` walks the moves in ply order, so the same game always gets the same words.
- `startCoach`: tag `Game start`, title `Ready to look back?`. Text with a color: `You had {White|Black} and {won|lost|drew} in {N} moves.{opening}` (unfinished `*`: `You had White in a game of {N} moves.`). With `null`: `{white name} vs {black name}, {N} moves.{opening}`. N = number of full moves, `Math.ceil(plies / 2)`.

- [ ] **Step 1: Write the failing tests**

```ts
test('every variant keeps the placeholders of its first sentence', () => {
  for (const [key, t] of Object.entries(TEMPLATES)) {
    const want = placeholders(t.texts[0]);
    for (const v of t.texts) expect(placeholders(v), key).toEqual(want);
    expect(t.texts.length, key).toBeGreaterThanOrEqual(3);
    expect(t.texts.length, key).toBeLessThanOrEqual(5);
  }
});
test('your blunder that loses a bishop', () => {
  const c = coachGame(bishopReview, 'w', [null])[0];   // the Task 5 material-lost position as a one-move review
  expect(c.tag).toBe('1. Bc4: blunder');
  expect(c.text).toMatch(/bishop/);
  expect(c.text).toMatch(/Your bishop on c4 was not defended/);
});
test('the other side is named by color', () => expect(coachGame(bishopReview, 'b', [null])[0].text).toMatch(/White's bishop on c4/));
test('no side known: color names', () => expect(coachGame(bishopReview, null, [null])[0].text).not.toMatch(/\byou/i));
test('a badge adds its sentence after the fact and to the tag', ...);   // Growth chance: tag ends ' · Growth chance', text contains the bestSan and ends with the growthChance sentence
test('no fact on a bad label falls back to the label line', ...);       // Inaccuracy, quiet position: text starts 'Inaccuracy.' and contains bestSan
test('the same game gives the same words, and variants do not repeat before all are used', ...);
test('start of a game you lost', () => expect(startCoach(foolReview, 'w').text).toMatch(/^You had White and lost in 2 moves\./));
```

(`placeholders(s)` = the sorted list of `{...}` names in `s`. `foolReview` = the review of `1. f3 e5 2. g4 Qh4# 0-1` built with Task 1 fields by hand.)

- [ ] **Step 2: Run and see them fail.** Run: `npx vitest run tests/coach.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `coachTemplates.ts` (the variants, within the facts each situation may state) and `coach.ts`.
- [ ] **Step 4: Run.** Run: `npx vitest run tests/coach.test.ts`. Expected: PASS.
- [ ] **Step 5: Commit** with message `feat: template coach comments`.

---

### Task 7: No rating gate, and app wiring

**Files:**

- Modify: `src/ui/loadScreen.ts`, `src/ui/app.ts`, `src/ui/reviewScreen.ts` (signature only), `e2e/rating.spec.ts`, `e2e/review.spec.ts`

**Interfaces:**

- Consumes: `playerRating` (Task 2), `isCurrentReview` (Task 1).
- Changes:
  - `loadScreen.showRating(profile)` never hides the rest. Without a profile: a quiet line `Your rating: not set · ` and a `Set` button; with one: `Your rating: 1640 · ` and `Change`. Either button opens the existing rating form in place; saving returns to the line.
  - `app.sideOf(r): Color | null | undefined`: `r.you` when defined, else `guessSide(...)`, and `undefined` when that finds nothing. `undefined` means not known yet; `null` means Neither.
  - `app.show` passes `playerRating(game, you ?? null, profile?.rating ?? null)` to the screen. `reviewScreen.showReview(review, rating: number | null)`.
  - `onOpenReview`: when `!isCurrentReview(saved)`, run `startReview(saved.game)` and keep `saved.you` on the new result before saving it.
  - The header tagline becomes `Load a chess game and see where it turned, move by move.`

- [ ] **Step 1: Update the e2e tests first.**
  - `rating.spec.ts`: the first test becomes "a first visit opens on Review a game": `Paste a PGN` is visible, `Your rating: not set` is visible; `Set` opens the form; saving 1700 by level shows `Your rating: 1700`; after a reload `Change` opens the form. The out-of-range test expects `Paste a PGN` to stay visible. The other tests first click `Set`.
  - `review.spec.ts`: remove `saveRating` and the `beforeEach` call to it. Add a test: "a review saved before this version is reviewed again and keeps its side". Review `SHORT`, wait for the saved review, then in IndexedDB delete `version` and set `you: 'b'`. Reload, open it, and expect the progress bar to show, then 4 moves, then the saved record to have `version: 2` and `you: 'b'`.
- [ ] **Step 2: Run and see them fail.** Run: `npx playwright test e2e/rating.spec.ts e2e/review.spec.ts --project=chromium`. Expected: the changed tests FAIL.
- [ ] **Step 3: Implement** the changes above.
- [ ] **Step 4: Run.** Run the same command. Expected: PASS. Also `npx tsc --noEmit` passes.
- [ ] **Step 5: Commit** with message `feat: open on the review, rating from the game file`.

---

### Task 8: Light theme, Rubik and credits

**Files:**

- Modify: `package.json` (add `@fontsource/rubik` 5.3.1 to dependencies), `src/ui/style.css`, `src/ui/app.ts` (footer)

**Interfaces:**

- Produces CSS custom properties on `:root`, used by every later task: `--bg #E9EDEB`, `--card #FFFFFF`, `--inner #EEF2F0`, `--quiet #E1E8E4`, `--ink #1D2321`, `--ink-2 #4B5651`, `--accent #1C7F63`, `--board-light #F4F6F5`, `--board-dark #AEB8B3`, `--dubious #F2C14E`, `--mistake #F08A3C`, `--blunder #C8322B`. Rubik imported from `@fontsource/rubik/{400,500,700,800,900}.css`.
- The load screen panels become white 24px-radius cards on `--bg`; buttons follow the handoff (main = accent, quiet = `--quiet`).
- Footer adds: `Coach comments use ideas from ` [lichess-puzzler](https://github.com/ornicar/lichess-puzzler) ` (AGPL-3.0). Font: ` [Rubik](https://github.com/googlefonts/rubik) ` (OFL).`

- [ ] **Step 1: Add a footer test** to `e2e/review.spec.ts`, next to "the footer credits Maia-3": the `lichess-puzzler` and `Rubik` links have those hrefs. Add one more test: no request leaves the site's origin while loading the page and reviewing `SHORT` (`page.on('request')`, compare `new URL(url).origin` with the base origin).
- [ ] **Step 2: Run and see the footer test fail.** Run: `npx playwright test e2e/review.spec.ts --project=chromium -g "footer|origin"`. Expected: the footer test FAILS.
- [ ] **Step 3: Implement.** `npm install @fontsource/rubik@5.3.1`, then the CSS and the footer.
- [ ] **Step 4: Run.** Run the same command, then `npm run build`. Expected: PASS, and the build succeeds.
- [ ] **Step 5: Commit** with message `feat: light theme and self-hosted Rubik` (include `package-lock.json`).

---

### Task 9: Review screen, board column

**Files:**

- Create: `src/ui/review/format.ts` (pure, no DOM), `src/ui/review/pieces.ts`, `src/ui/review/board.ts`
- Modify: `src/ui/reviewScreen.ts`, `src/ui/style.css`, `e2e/review.spec.ts`
- Test: create `tests/format.test.ts`

**Interfaces:**

- Produces, in `format.ts`:
  - `export function evalText(s: Score | null, result: string): string`: cp gives `+1.3` / `−0.4` (U+2212 minus, one decimal, `+0.0` for 0); mate gives `+M3` / `−M3`; `null` gives the result as `1–0`, `0–1` or `½–½` (`*` gives `–`).
  - `export function evalWords(s: Score | null, result: string, you: Color | null): string`: under 0.5 pawns `About even`; 0.5 to 2 `{Side} is better`; 2 and more `{Side} is winning`; mate `{Side} mates in {n}` (`{Side} mates next move` for 1); game over `White won` / `Black won` / `Draw`. `{Side}` is `You're` / `You` for the player's side (`You're better`, `You're winning`, `You mate in 3`), else `White` / `Black`. (My call: symmetric thresholds, where the handoff's sample used 0.6 on one side.)
  - `export function whitePercent(points: number): number` = points × 100, used for the bar. The bar is centered (50) when the engine is off.
  - `export function stickerAt(square: Square, orientation: 'white' | 'black'): { left: string; top: string }`: percentages of the top-right corner of the square, as the handoff's `stickerX`/`stickerY` (`left` = (column + 1) × 12.5%, `top` = row × 12.5%, rows and columns counted from the top-left as the viewer sees it).
  - `export const MARKS: Record<Label, string>`: Book, Best, Excellent, Good `''`; Inaccuracy `?!`; Mistake `?`; Miss `✗`; Blunder `??`; Great `!`; Brilliant `!!`. Also `export const MARK_COLORS: Record<Label, { bg: string; ink: string } | null>` from the handoff's `T` (Miss uses the mistake orange).
- Produces, in `pieces.ts`: `export function pieceCss(): string`, the 12 chessground piece rules (`.cg-wrap piece.knight.white { background-image: url("data:image/svg+xml,...") }`), built from the handoff's `PIECE` paths and styles (fill, stroke `#1D2321` 7 with `paint-order: stroke`, inner lines 4.5). Credit comment: from the design handoff.
- Produces, in `board.ts`: `export function createBoard(): BoardView` with `element`, `show(fen, lastMove: [Key, Key] | undefined, check: Color | false)`, `setArrow(uci: string | null)`, `setSticker(square: Square | null, label: Label | null)`, `setEval(percentWhite: number)`, `setPlayers(top: PlayerInfo, bottom: PlayerInfo)`, `flip(): Color` and `orientation(): Color`. `PlayerInfo = { name: string; you: boolean; accuracy: number | null; color: Color }`. Name rows show `Morphy (You) · 84%` with a color dot; class `player-name` on the name text and `accuracy` on the percentage.
- Board look: drop the brown and cburnett CSS imports. Squares, 18px corners and coordinates follow the handoff. Last move is one see-through accent over both square colors. The arrow is a chessground `autoShapes` brush `best` in `#1C7F63`, opacity 0.9, line width 16 (or the thickest that looks right). The sticker is an absolutely placed element over the board, rotated 9deg, from `stickerAt`. Under the board: read-only `FEN` and `PGN` inputs with ids `review-fen` and `review-pgn` (the load screen already uses `pgn`).
- `reviewScreen.ts` now lays out the three columns (HANDOFF "Layout"), with the board column built from `board.ts`. When the columns wrap on narrow screens, the board comes first, then the coach, then the engine and moves (CSS `order`). The analysis progress panel (`progressbar`, "Reviewing positions: X of N") stays and is restyled as a card. The old move list, controls and side choice move into the right and left columns unchanged for now; Tasks 10 and 11 replace them.

- [ ] **Step 1: Write the failing unit tests** in `tests/format.test.ts`:

```ts
test.each([
  [{ type: 'cp', value: 130 }, '*', '+1.3'], [{ type: 'cp', value: -40 }, '*', '−0.4'], [{ type: 'cp', value: 0 }, '*', '+0.0'],
  [{ type: 'mate', value: 3 }, '*', '+M3'], [{ type: 'mate', value: -1 }, '*', '−M1'],
  [null, '0-1', '0–1'], [null, '1/2-1/2', '½–½'],
] as const)('evalText(%j, %s) is %s', (s, r, t) => expect(evalText(s, r)).toBe(t));
test.each([
  [{ type: 'cp', value: 20 }, 'w', 'About even'], [{ type: 'cp', value: -100 }, 'w', 'Black is better'],
  [{ type: 'cp', value: 300 }, 'w', "You're winning"], [{ type: 'mate', value: -1 }, null, 'Black mates next move'],
  [{ type: 'mate', value: 3 }, 'w', 'You mate in 3'], [null, null, 'Black won'],
] as const)('evalWords(%j, %s) is %s', (s, you, w) => expect(evalWords(s, '0-1', you)).toBe(w));
test('sticker on h8, white at the bottom', () => expect(stickerAt('h8', 'white')).toEqual({ left: '100%', top: '0%' }));
test('sticker on a1, board flipped', () => expect(stickerAt('a1', 'black')).toEqual({ left: '100%', top: '0%' }));
test('sticker on e4, white at the bottom', () => expect(stickerAt('e4', 'white')).toEqual({ left: '62.5%', top: '50%' }));
test('pieceCss has 12 pieces', () => expect(pieceCss().match(/background-image/g)).toHaveLength(12));
```

(`stickerAt` uses chessground's `Color` (`'white' | 'black'`) for orientation.)

- [ ] **Step 2: Run and see them fail.** Run: `npx vitest run tests/format.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `format.ts` and `pieces.ts`, then run the unit tests until they PASS.
- [ ] **Step 4: Update the e2e tests.** `.players` becomes `.player-name` in `review.spec.ts`. Add a test that on `special-moves.pgn` at ply 9 (`cxb8=Q`) a sticker element is visible and the eval bar has `role="img"` with an `aria-label` starting `Evaluation:`. Add a test that Flip board swaps the two `.player-name` texts and turns the eval bar over (its White part moves from the bottom to the top). Keep the castling, en passant and promotion test as it is: it reads chessground's `piece` elements, which still exist.
- [ ] **Step 5: Implement** `board.ts` and the new layout in `reviewScreen.ts`.
- [ ] **Step 6: Run.** Run: `npx vitest run tests/format.test.ts` and `npx playwright test e2e/review.spec.ts --project=chromium`. Expected: PASS.
- [ ] **Step 7: Commit** with message `feat: restyled board with eval bar and stickers`.

---

### Task 10: Review screen, engine card, moves, graph and controls

**Files:**

- Create: `src/ui/review/engineCard.ts`, `src/ui/review/moveList.ts`, `src/ui/review/graph.ts`
- Modify: `src/ui/review/format.ts`, `src/ui/reviewScreen.ts`, `src/ui/style.css`, `e2e/review.spec.ts`
- Test: `tests/format.test.ts`

**Interfaces:**

- Consumes: `evalText`, `evalWords`, `MARKS`, `MARK_COLORS` (Task 9); `lineToSan` (Task 3); `badgeFor`, `badgeText`.
- Produces, in `format.ts`:
  - `export function whitePoints(review: GameReview): number[]` = `[moves[0].before, ...moves.map(m => m.color === 'w' ? m.after : 1 - m.after)]`.
  - `export function graphPaths(points: readonly number[], ply: number, dots: readonly number[]): { area: string; now: string; dots: string }` on the handoff's 292×150 view box: x from 8 to 284 over `points.length - 1` steps (one step when there is a single move), y = `146 - 1.4 × percent`; `dots` are plies.
- `engineCard.ts`: the dark card with the number (`evalText`), the words (`evalWords`) and a `role="switch"` button named `Engine` (`aria-checked`). The best line is `Best line: ` + the first 6 SAN moves of `lineAfter` (at ply 0, `moves[0].bestLine`); when the game is over, `The game is over.`. When off: the number shows `Off`, the words `Engine is paused`, the line `Switch the engine on to see its best line.`, and the bar is centered. The arrow, graph and coach stay.
- `moveList.ts`: rows of `{n} {white} {black}`. Each move is a button with `data-ply`, `data-label="{Label}"`, the SAN, the mark in its color from `MARK_COLORS`, and, for a badge, a `span.badge` showing `🌱` or `⚔` with `aria-label` and `title` = `badgeText(badge)`. The current move is dark (`aria-current="step"`). The list scrolls in its own area and keeps the current move visible (reuse `keepVisible`). No rating numbers anywhere.
- `graph.ts`: the "Who was winning" SVG from `graphPaths`, dots on the player's Mistake, Miss and Blunder moves (none while the side is unknown or Neither). Clicking the graph goes to the nearest ply.
- Controls: five buttons with `aria-label` `First move`, `Previous move`, `Next move`, `Last move`, `Flip board`, icons from the handoff; Next is the accent button. Arrow keys work as before.
- Under the move list: the quiet line `Finding Growth moves… {done} of {total}` during the rating pass; the Maia-3 error message in its place on failure. `setRatingProgress`, `showRatings` and `showRatingError` keep their names.

- [ ] **Step 1: Write the failing unit tests**

```ts
test('graph with one move has two points and no NaN', () => {
  const g = graphPaths([0.5, 0.6], 1, []);
  expect(g.area).not.toMatch(/NaN|Infinity/);
  expect(g.now).toBe('M284.0 0V150');
});
test('graph marker at the start', () => expect(graphPaths([0.5, 0.6, 0.4], 0, []).now).toBe('M8.0 0V150'));
test('whitePoints turns Black moves to White\'s side', ...);   // a two-move review with after 0.6 then 0.7 gives [before, 0.6, 0.3]
```

- [ ] **Step 2: Run and see them fail.** Run: `npx vitest run tests/format.test.ts`. Expected: FAIL.
- [ ] **Step 3: Update the e2e tests.** "reviews a pasted game" checks `[data-ply="19"]` has `data-label="Brilliant"` and shows `!!`. The ratings tests stop reading `.move-rating`: "a finished review reopens" waits for the saved record to have 4 ratings; "ratings appear after the labels" waits for `Finding Growth moves…` to show and then hide, and asserts no element on the page matches a rating number pattern (`/\b(≤600|2600\+|2900\+)\b/`). `badges()` reads `.badge` `aria-label` (`/^Growth/`). New test: the Engine switch off shows `Off` and `Engine is paused`; on again shows a number. New test: clicking the graph moves the current move.
- [ ] **Step 4: Implement** format additions, the three files and their wiring in `reviewScreen.ts`; remove the `.move-rating`, `ratingSentence` and scale-note code.
- [ ] **Step 5: Run.** Run: `npx vitest run tests/format.test.ts` and `npx playwright test e2e/review.spec.ts --project=chromium`. Expected: PASS.
- [ ] **Step 6: Commit** with message `feat: engine card, move list and graph`.

---

### Task 11: Review screen, coach card, side question and mistakes list

**Files:**

- Create: `src/ui/review/coachCard.ts`
- Modify: `src/ui/reviewScreen.ts`, `src/ui/style.css`, `e2e/review.spec.ts`, `Documentations/Human-style chess analyzer project design.md`

**Interfaces:**

- Consumes: `coachGame`, `startCoach` (Task 6); `badgeFor`; the screen's `you: Color | null | undefined` (Task 7).
- `coachCard.ts`: the left column per HANDOFF. Coach card with `.coach-tag`, `.coach-title` and `.coach-text`. `Better was {bestSan}` with a `Hide arrow` / `Show on board` button, shown only for Good, Miss, Inaccuracy, Mistake and Blunder. Stepping to another move turns the arrow back on. A `Jump to next mistake` button wraps to the first. Below it, the "Your mistakes (N)" card lists the player's Mistake, Miss and Blunder moves as `Move {n}, {san}` with their marks; clicking one goes there. With none: `No mistakes this game.`, and the jump button is hidden.
- Side question: at ply 0, when `you === undefined`, the coach card shows `Which side were you?` with buttons named by the two player names and `Neither`. Until it is answered, the mistakes card, graph dots and badges are hidden. When `you` is known (or Neither), the ply-0 card shows `startCoach` plus a quiet `Change side` button that brings the question back (my call: the design gives no other way to change the side). Answering calls the existing `onSideChange`.
- Coach texts are computed once per review with `coachGame`, and again when the side changes or ratings arrive.
- Removes the old `.selected` panel and the radio side choice.

- [ ] **Step 1: Update the e2e tests.** `selected(page)` becomes `page.locator('.coach-tag')`. Expected texts become `2… Nc6` (U+2026), `1. e4`, `1… e5`, and `Game start` at the start. "badges follow the side" clicks the `Morphy` button in the coach card instead of the radio, expects `Which side were you?` before that, and uses `Change side` then `Neither` after the reload. New test: White hangs a bishop in `1. e4 e5 2. Ba6 bxa6 *`. After choosing the White player's name in the side question, the coach text at ply 3 contains `loses a bishop` and `bishop on a6 was not defended`, and the mistakes card lists `Move 2, Ba6`.
- [ ] **Step 2: Run and see them fail.** Run: `npx playwright test e2e/review.spec.ts --project=chromium`. Expected: the changed tests FAIL.
- [ ] **Step 3: Implement** `coachCard.ts` and its wiring.
- [ ] **Step 4: Run.** Run the same command. Expected: PASS.
- [ ] **Step 5: Follow-up doc.** In the project design's goals and build order, put the review first and mark this redesign done, linking this design.
- [ ] **Step 6: Commit** with message `feat: coach card, side question and mistakes list`.

---

### Task 12: Full verification

**Files:** none new; fixes only where a check fails.

- [ ] **Step 1:** `npx tsc --noEmit`. Expected: no errors.
- [ ] **Step 2:** `npm test` (PowerShell, `C:\`). Expected: all PASS.
- [ ] **Step 3:** `npm run build`. Expected: success; `dist/` has no request to another origin (`grep -r "fonts.googleapis" dist` finds nothing).
- [ ] **Step 4:** `npx playwright test`, all four projects. Expected: all PASS. The phone project shows the board first, then the coach, then the moves.
- [ ] **Step 5:** Compare the review screen at 1440×1008 with `screenshot.png` (a Playwright screenshot of the Opera game at ply 7) and list any difference not explained by the spec's "Changes to the handoff".
- [ ] **Step 6: Commit** any fixes with message `fix: ...` describing them.

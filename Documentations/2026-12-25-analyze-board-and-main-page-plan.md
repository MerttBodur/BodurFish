# Analyze Board and Simpler Main Page: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The main page asks only for a username, the BodurFish title always leads back to it, and an Analyze button opens an interactive board with the engine and the coach, without any game.

**Architecture:** An analysis is a `GameReview` with no moves and a `startFen`. Every move on the board is then a move of the player's own, so the line code that already exists (branches, marks, coach, arrow, delete menu) does the work, and the game view only hides what needs a game. The PGN panel moves from the main page into a dialog on the Analyze board.

**Tech Stack:** TypeScript 7, chess.js 1.4.0, chessground 9.2.1, vitest 5, Playwright 1.66. No new dependency.

**Spec:** the section "What was decided" below. There is no separate design document.

## What was decided

From the owner, 2026-12-25:

1. "Your rating" and "Review a game" leave the main page. Only the username part stays there.
2. Your reviews stay below the username part, and show only when there are some.
3. "BodurFish" at the top is clickable on every page and leads to the main page.
4. An **Analyze** button stands beside it on every page. It opens a board with the engine and no game.
5. The Analyze board is as interactive as a game review: moves by dragging or clicking, branches, evaluation and bar, best-move arrow, marks, coach comments, step buttons and keys, sounds, Flip and the delete menu.
6. It opens on the starting position, and a pasted FEN takes it to any other position.
7. Pasting a PGN and choosing a PGN file move to the Analyze page. A loaded game opens as a normal full review.

The owner approved the plan on 2026-12-25 and confirmed: there is no saved rating. The player's rating comes with their games, found by username.

My calls, seen by the owner:

- The rating form goes completely, and with it the rating saved in the browser. A game without a rating in its file gets no Growth badges any more. Heroic badges, labels and accuracy do not change.
- "Load a PGN" is a button at the top of the Analyze page that opens a dialog.
- An analysis is not saved, like your own lines in a review. Leaving the page, or loading another position, clears it. Pressing Analyze while you are there does nothing, so no work is lost by accident.
- On the Analyze board the parts that need a game are hidden: the move counts, the mistakes list, "Who was winning", the side question and "Back to game".
- The PGN field shows the moves up to the position on the board, ready to copy.
- The browser's Back button works as it does today: it leaves the site.

## Global Constraints

- `src/core/` never imports from `src/ui/` and never uses `window` or `document`.
- Files under 400 lines, functions under 50. No mutation of shared data: return new arrays, maps and objects.
- English only. Static site, all analysis in the browser, no new outside services, no new dependency.
- `REVIEW_VERSION` stays 3. Saved reviews open without a new analysis, and a review looks and works as it does today.
- The coach never says something untrue. A converted rating is never shown as the player's rating.
- Text is added as text nodes through `el()`; never `innerHTML`.
- TDD: write the test, see it fail, then write the code.
- Unit tests run from PowerShell with an uppercase drive: `Set-Location C:\Users\mert_\source\BodurFish; npx vitest run tests/<file>.test.ts`. The whole suite, as two commands at the same time: `npx vitest run --exclude tests/review.test.ts` and `npx vitest run tests/review.test.ts`.
- Type check: `npx tsc --noEmit`.
- End-to-end: `npx playwright test e2e/<file>.spec.ts --project=chromium --fully-parallel`. It builds the site and uses port 4173, so only one run at a time. Add `--timeout=40000` when a test should fail.
- Work on the branch `analyze-board`. Commits: conventional prefix, ending with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. Never push.

## Review Focus

1. **A FEN that is not a possible position** (no king, the side that just moved still in check, castling rights without a rook, 25 queens): a clear message, the board stays as it was, and the engine never gets it. Tasks 1 and 2.
2. **A FEN with Black to move at move 23:** the first move reads `23… Kd7`, and the coach and the PGN field count on from there. Tasks 1 and 2.
3. **A FEN that is already checkmate or stalemate:** the result shows, no piece can be moved, and no engine is needed. Task 2.
4. **Leaving the Analyze board while the engine thinks,** for a review or the main page: nothing from the analysis shows up there, and the search stops. Task 2.
5. **A visitor who saved a rating before this change:** the site opens normally, and their saved reviews still open. Task 4.

---

### Task 1: An analysis in the core

**Files:**
- Create: `src/core/analysis.ts`
- Modify: `src/core/types.ts` (`ParsedGame`), `src/core/pgn.ts` (error code), `src/core/lines.ts` (`fenAt`, `playAt`, `stepFrom`), `src/core/lineReview.ts` (`neededFens`), `src/ui/review/format.ts` (`movesText`), `src/ui/review/gameView.ts` (uses `movesText`)
- Test: `tests/analysis.test.ts` (new), `tests/lines.test.ts`, `tests/lineReview.test.ts`, `tests/format.test.ts`

**Interfaces:**
- Consumes: `playAt`, `stepFrom`, `lineReview`, `neededFens` as they are today.
- Produces:
  - `ParsedGame.startFen?: string` in `types.ts`: where an analysis starts. A game leaves it out.
  - `GameErrorCode` gets `'bad-fen'` with the message `This position cannot be analyzed. Check that it is a complete FEN.`
  - `analysis.ts`: `readFen(text: string): string`, `createAnalysis(startFen: string): GameReview`, `isAnalysis(review: GameReview): boolean`
  - `lines.ts`: `startFenOf(game: ParsedGame): string`
  - `format.ts`: `movesText(moves: readonly ParsedMove[]): string`

- [ ] **Step 1: Write the failing tests for `analysis.ts`**

```ts
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

test.each([
  ['spaces around it', `  ${START} `, START],
  ['no move counters', '4k3/8/8/8/8/8/8/4K2R w K', '4k3/8/8/8/8/8/8/4K2R w K - 0 1'],
  ['castling rights without the rook', '4k3/8/8/8/8/8/8/4K2R w KQkq - 0 1', '4k3/8/8/8/8/8/8/4K2R w K - 0 1'],
])('readFen accepts %s', (_name, text, fen) => expect(readFen(text)).toBe(fen));

test.each([
  ['nothing', ''], ['other text', 'hello'],
  ['no black king', '8/8/8/8/8/8/8/4K3 w - - 0 1'],
  ['a king that could be taken', '4k3/8/8/8/8/8/4Q3/4K3 w - - 0 1'],
  ['more than 16 pieces of one side', 'QQQQkQQQ/QQQQQQQQ/QQQQQQQQ/8/8/8/8/4K3 b - - 0 1'],
])('readFen refuses %s', (_name, text) =>
  expect(() => readFen(text)).toThrow('This position cannot be analyzed. Check that it is a complete FEN.'));

test('an analysis is a review without moves', () => {
  const review = createAnalysis(START);
  expect(review).toMatchObject({ moves: [], you: null, opening: null, accuracy: { w: null, b: null }, version: 3 });
  expect(review.game).toMatchObject({ white: 'White', black: 'Black', result: '*', moves: [], startFen: START });
  expect(isAnalysis(review)).toBe(true);
});
```

- [ ] **Step 2: Write the failing tests for lines, needed positions and text**

`tests/lines.test.ts`, `describe('in an analysis')`, with `const analysis = createAnalysis(fen).game`:

```ts
test('starts on its own position and plays from there', () => {
  const { lines, place } = play(['e2e4', 'e7e5'], at(0), [], analysis);
  expect(fenAt(analysis, [], at(0))).toBe(START);
  expect(place).toEqual(at(0, 2));
  expect(lines[1]).toMatchObject({ from: 0, parent: 1, move: { ply: 2, san: 'e5' } });
});
test('counts on from the move number of the position', () => {
  const late = createAnalysis('4k3/8/8/8/8/8/8/4K2R b K - 5 23').game;
  const { lines } = play(['e8d7', 'e1g1'], at(0), [], late);
  expect(lines.map((l) => l.move.ply)).toEqual([46, 47]);
});
test('Next and Last go into the first line from the start', () => {
  const { lines } = play(['e2e4', 'e7e5'], at(0), [], analysis);
  expect(stepFrom(analysis, lines, at(0), 'next')).toEqual(at(0, 1));
  expect(stepFrom(analysis, lines, at(0), 'last')).toEqual(at(0, 2));
  expect(stepFrom(analysis, [], at(0), 'next')).toEqual(at(0));
});
```

`tests/lineReview.test.ts`: `neededFens(createAnalysis(START), [], { ply: 0, line: null }, new Map())` equals `[START]`; with the start position known it equals `[]`; for a game review without lines it stays `[]`.

`tests/format.test.ts`: `movesText` gives `1. e4 e5 2. Nf3` for those three moves, `23... Kd7 24. O-O` for a line that starts with Black at ply 46, and `''` for no moves.

- [ ] **Step 3: Run them and see them fail**

Run: `npx vitest run tests/analysis.test.ts tests/lines.test.ts tests/lineReview.test.ts tests/format.test.ts`
Expected: FAIL, `analysis.ts` not found and `movesText` is not a function.

- [ ] **Step 4: Implement**

- `readFen`: `new Chess(text.trim())` reads and completes the FEN. Refuse when the king of the side that is not to move is attacked, or a side has more than 16 pieces. Keep a castling right only when its king and rook stand on their first squares. Every refusal is `new GameError('bad-fen')`.
- `createAnalysis`: `game.id` is `analysis|<fen>`, `date` is `''`, `engineId` is `ENGINE_ID`, `createdAt` is `0`: it is never saved.
- `startFenOf`: `game.moves[0]?.fenBefore ?? game.startFen ?? DEFAULT_POSITION`. `fenAt` uses it for ply 0.
- `playAt`: the move played from the start has the ply after the one the FEN stands at, `(fullmove - 1) * 2`, plus 1 when Black is to move. For a normal game this is 0, as today.
- `stepFrom`: only when the game has no moves, `next` and `last` from `line: null` follow the lines. In a review they stop at the end of the game, as today.
- `movesText` replaces the function of that name in `gameView.ts`, which then adds the result itself, so a review's PGN field does not change.

- [ ] **Step 5: Run the tests**

Run: the four files again, then the whole suite and `npx tsc --noEmit`.
Expected: PASS, no type errors.

- [ ] **Step 6: Commit**

```bash
git add -A src tests
git commit -m "feat: an analysis is a review without a game"
```

---

### Task 2: The Analyze board and the header

**Files:**
- Create: `src/ui/review/positionText.ts`, `src/ui/header.ts`, `src/ui/analyze.css`, `e2e/analyze.spec.ts`
- Modify: `src/ui/review/gameView.ts`, `src/ui/review/coachCard.ts`, `src/ui/reviewScreen.ts`, `src/ui/app.ts`, `src/ui/style.css` (header rules)
- Test: `e2e/analyze.spec.ts`, `e2e/review.spec.ts` (the two header tests)

**Interfaces:**
- Consumes: `createAnalysis`, `isAnalysis`, `readFen`, `startFenOf`, `movesText` from Task 1.
- Produces:
  - `header.ts`: `createHeader(h: { onHome(): void; onAnalyze(): void }, head: HTMLElement): { element: HTMLElement; show(page: 'home' | 'review' | 'analyze'): void }`
  - `positionText.ts`: `createPositionText(onLoadFen: (fen: string) => void): { element: HTMLElement; show(fen: string, pgn: string): void; setEditable(isEditable: boolean): void }`. It calls `readFen` itself, shows the error, and answers only with a FEN that can be analyzed.
  - `reviewScreen.ts`: `createReviewScreen(h: { onNewGame(): void; onLoadFen(fen: string): void }, analyst: LineAnalyst)`, and a new method `showAnalysis(review: GameReview): void`
  - `app.ts`: `showAnalysis(startFen?: string)`, used by Task 3.

**What the page shows:** the same three columns as a review. The header reads `BodurFish`, `Analyze`, then `Analysis board` where a review has its opening. The coach says at the start: title `Your move`, text `Play a move for either side and I will tell you what I think of it.`, tag `Analysis`. The FEN field can be edited, with a **Load** button beside it; Enter does the same.

- [ ] **Step 1: Write the failing end-to-end tests** in `e2e/analyze.spec.ts`

| Test | Checks |
|---|---|
| `Analyze opens a board with the engine and no game` | From the main page, the button **Analyze**. FEN field has the start position; `.engine-number` becomes a number; an arrow is drawn; 20 moves are possible for White; coach title `Your move`; no `Who was winning`, no `Move summary`, no `Which side were you?`, no `Back to game`, no `New game` |
| `moves get marks, comments and branches` | Play `e2e4 e7e5 g1f3`; the list reads `1. e4`, `e5`, `2. Nf3`, each gets `data-label`; the coach tag reads `2. Nf3: book`; the PGN field reads `1. e4 e5 2. Nf3`. Press ArrowLeft, play `f1c4`; a branch `2. Bc4` appears one level deeper. A right click on it and **Delete move** removes it |
| `the step buttons walk from the start through the line` | After two moves: Home, then Next move twice, ends on the second move; Last move from the start does the same |
| `a pasted FEN opens that position` | Load `4k3/8/8/8/8/8/8/4K2R b K - 5 23`, play `e8d7`: the list reads `23… Kd7`, the PGN field `23... Kd7`. The lines from before are gone |
| `a FEN that cannot be analyzed leaves the board alone` | Play `e2e4`, load `4k3/8/8/8/8/8/4Q3/4K3 w - - 0 1`: the message from Task 1 shows with role `alert`, the line `1. e4` is still there. The next good FEN clears the message |
| `a finished position shows its result` | Load `rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3` with the engine file blocked: `.engine-words` reads `Black won`, no piece can be moved, no message about the engine |
| `a missed mate on the first move is named` | Load `6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1`, play `g1f1`: the coach's comment contains `mate` |
| `BodurFish leads to the main page from everywhere` | From the Analyze board and from a review, a click on the link **BodurFish** shows the player name field. Pressing **Analyze** again opens a fresh board without the old line |
| `Analyze while the board is open keeps the line` | Play `e2e4`, press **Analyze**: `1. e4` is still there |
| `leaving while the engine thinks stops it` | Hold the engine as the tests in `lines.spec.ts` do, play a move, go to the main page and review a game: the review opens without lines, without an old evaluation, and with its own marks |
| `the page fits a phone` | At 360 × 800: no sideways scrolling, and the header's items do not overlap |

Update `the review header is one row…` and `the review header fits a phone` in `e2e/review.spec.ts` for the new header: on a phone the title and Analyze share the first row, and the opening and `New game` the second.

- [ ] **Step 2: Run them and see them fail**

Run: `npx playwright test e2e/analyze.spec.ts --project=chromium --fully-parallel --timeout=40000`
Expected: FAIL, no button named Analyze.

- [ ] **Step 3: Build the header**

`<h1>` holds a link with `href="./"`; a plain click calls `onHome` without loading the page again, and a click with Ctrl, Shift or the middle button is left to the browser. **Analyze** is a `button.secondary` with `aria-current="page"` while that page is open. The tagline shows only on the main page and reads `Find your games and see where each one turned, move by move.`

- [ ] **Step 4: Show an analysis in the game view**

- `show` starts the line engine for an analysis: after `reset`, `follow(review, [], START, false)`, so the first position is evaluated without a move.
- The evaluation, the bar and the arrow come from the line engine when the place is in a line **or** the review is an analysis.
- `lineComment` passes `lineReview` the review with `startEval` taken from `scoreOf(known, startFenOf(game))` in an analysis. Without it, a mate missed on the first move is not named.
- Hidden in an analysis: the graph, the summary and mistakes pages, the side question and `Change side`, `Back to game`. `showPlayers` shows `White` and `Black` without an accuracy.
- The PGN field shows `movesText` of `pathTo(lines, line)`; at the start it is empty.
- `gameView.ts` is at 356 lines: `createPositionText` moves to its own file. If it still passes 400, move `badgesOf`, `playerInfo` and `showPlayers` to `src/ui/review/players.ts`.

- [ ] **Step 5: Wire it up in `app.ts`**

`showAnalysis(startFen = DEFAULT_POSITION)` calls `leave()`, sets `shown` to null, and shows the review screen. It never writes to the store. The Analyze button does nothing while an analysis is on screen; `onLoadFen` calls `showAnalysis(fen)`.

- [ ] **Step 6: Run the tests**

Run: `npx playwright test e2e/analyze.spec.ts e2e/lines.spec.ts e2e/review.spec.ts --project=chromium --fully-parallel`, the unit suite and `npx tsc --noEmit`.
Expected: PASS.

- [ ] **Step 7: Look at it**

Screenshots of the Analyze board at 1440 × 1000 and 390 × 844: at the start, after three moves with a branch, and with the FEN message. Fix what looks wrong.

- [ ] **Step 8: Commit**

```bash
git add -A src e2e
git commit -m "feat: an analysis board with the engine and the coach"
```

---

### Task 3: Load a PGN from the Analyze board

**Files:**
- Create: `src/ui/pgnDialog.ts`, `e2e/support.ts`
- Modify: `src/ui/loadScreen.ts` (loses the panel, `onText`, `onFile`, `showGames`), `src/ui/reviewScreen.ts` (the button), `src/ui/app.ts`, `src/ui/analyze.css`
- Test: `e2e/analyze.spec.ts`, and the helpers of `e2e/review.spec.ts`, `e2e/lines.spec.ts`, `e2e/games.spec.ts`

**Interfaces:**
- Consumes: `createReviewScreen` and `showAnalysis` from Task 2.
- Produces:
  - `pgnDialog.ts`: `createPgnDialog(h: { onText(text: string): void; onFile(file: File): Promise<void>; onPickGame(game: GameSummary): void }): { element: HTMLDialogElement; open(): void; close(): void; showError(message: string | null): void; showGames(games: GameSummary[]): void }`
  - `createReviewScreen`'s handlers get `onLoadPgn(): void`; its button **Load a PGN** stands where a review has `New game`.
  - `e2e/support.ts`: `pastePgn(page: Page, text: string): Promise<void>` goes to the Analyze board, opens the dialog, fills `Paste a PGN` and presses `Review game`.

- [ ] **Step 1: Write the failing tests** in `e2e/analyze.spec.ts`

| Test | Checks |
|---|---|
| `a pasted PGN opens as a full review` | `pastePgn` with a 4-move game: the dialog is closed, 4 `[data-ply]` moves, `Who was winning` shows, `New game` shows |
| `a bad PGN keeps the dialog and the text` | `1. e4 e5 2. Ke3 *`: `This game could not be read. Check that it is a complete PGN.` shows inside the dialog, and the text is still there |
| `Escape closes the dialog and keeps the analysis` | Play `e2e4`, open the dialog, press Escape: `1. e4` is still there and **Load a PGN** has the focus |
| `keys in the dialog do not step the board` | Play `e2e4`, open the dialog, focus the button `Review game`, press ArrowLeft: the FEN field does not change |

Move `a file with two games asks which one to review` and `a bad PGN shows its message…` from `review.spec.ts` here. In `games.spec.ts`, `a PGN file with several games takes the place of the found games` is deleted: the two lists are on different pages now.

- [ ] **Step 2: Run them and see them fail**

Run: `npx playwright test e2e/analyze.spec.ts --project=chromium --fully-parallel --timeout=40000`
Expected: FAIL, no button named `Load a PGN`.

- [ ] **Step 3: Build the dialog**

A native `<dialog>` opened with `showModal()`, titled `Load a PGN`, with a **Close** button. The paste field, the file button, the message and the list of games of a file move over from `loadScreen.ts` with their texts unchanged. It stops its `keydown` events from reaching the page. It closes when a review starts. `el`, `title` and `knownDate` are exported from `loadScreen.ts`.

- [ ] **Step 4: Change the helpers of the older tests to `pastePgn`**

`review()` in `review.spec.ts` and `lines.spec.ts` keeps its name and its wait for `[data-ply]:visible`; only the way in changes.

- [ ] **Step 5: Run the tests**

Run: all of `e2e/` in Chromium, fully parallel, the unit suite and `npx tsc --noEmit`.
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add -A src e2e
git commit -m "feat: load a PGN from the analysis board"
```

---

### Task 4: The main page asks only for a username

**Files:**
- Create: `src/storage/browserStorage.ts` (`defaultStorage`, moved)
- Delete: `src/ui/ratingForm.ts`, `src/storage/profile.ts`, `tests/profile.test.ts`, `e2e/rating.spec.ts`
- Modify: `src/ui/loadScreen.ts`, `src/ui/app.ts`, `src/ui/review/sounds.ts` (import), `src/core/playerRating.ts`, `src/core/gameSources.ts` (`blitzRating` and `no-rating` go), `src/core/ratingScale.ts` (`LEVEL_CHOICES` and the FIDE table go), `src/ui/style.css`, `README.md`
- Test: `e2e/games.spec.ts`, `tests/playerRating.test.ts`, `tests/ratingScale.test.ts`, `tests/gameSources.test.ts`

**Interfaces:**
- Consumes: the header and the dialog from Tasks 2 and 3.
- Produces: `playerRating(game: ParsedGame, you: Color | null): number | null`; null when the file has no usable rating or the site is unknown.

- [ ] **Step 1: Write the failing tests** in `e2e/games.spec.ts`

| Test | Checks |
|---|---|
| `the main page asks only for a username` | `Find games by player` is the only visible `.panel`; no `Paste a PGN`, no `Your rating`, no `Rating for other games`, no `Your reviews` |
| `saved reviews show below the username` | After one review, the main page has the panel `Your reviews` with one row, below the username panel. Deleting the row hides the panel |
| `a rating saved by an older version is ignored` | `localStorage` has `bodurfish.profile` with rating 1406 and names; the page opens without an error, a game without ratings reviews normally, and Growth shows `–` in the summary |

In `a picked game opens from the color in its row…`, the lines that write `bodurfish.profile` go. `tests/playerRating.test.ts` loses the `saved` column: the cases that gave the saved rating now give `null`.

- [ ] **Step 2: Run them and see them fail**

Run: `npx playwright test e2e/games.spec.ts --project=chromium --fully-parallel --timeout=40000` and `npx vitest run tests/playerRating.test.ts`
Expected: FAIL, the rating line and `Your reviews` are visible, and `playerRating` returns the saved rating.

- [ ] **Step 3: Take the parts out**

The side of a game is still guessed from the name last searched for (`lastPlayer`), then asked. The reviews panel is hidden while the list is empty, so `No saved reviews yet.` goes. Remove the CSS rules that no element uses any more. `rg "profile|ratingForm|blitzRating|LEVEL_CHOICES" src tests e2e` finds only the test about the older version.

- [ ] **Step 4: Update `README.md`**

New section `The analysis board`: how to open it, that moves get the same evaluation, marks and comments as in a review, the FEN field, `Load a PGN`, and that nothing on it is saved. `Finding your games` no longer says that a PGN is pasted there. `Move ratings` no longer says that a rating can be set on the start page: a game without one gets no Growth badges.

- [ ] **Step 5: Run everything**

Run: the unit suite, `npx tsc --noEmit`, and `npx playwright test --fully-parallel` in all four browsers.
Expected: PASS.

- [ ] **Step 6: Look at it**

Screenshots of the main page at 1440 × 1000 and 390 × 844: without reviews, with two reviews, and after a search.

- [ ] **Step 7: Commit**

```bash
git add -A src tests e2e README.md
git commit -m "feat: the main page asks only for a username"
```

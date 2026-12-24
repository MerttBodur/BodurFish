# Move Summary and Piece Sounds Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fill the empty space in the coach card with a scrolling, Chess.com-style count of every move type for both players, plus Heroic and Growth, and play a sound for each move.

**Architecture:** Core gains one new label (Tricky, `!?`) and pure counting functions. The UI gains a summary table inside the coach card, one icon module shared by the table and the move list, and a small sound module called when the current ply changes.

**Tech Stack:** Vite 8, TypeScript 7, vitest 5, Playwright 1.66, chess.js 1.4.0. No new dependency.

**Spec:** The owner's request of 2026-12-24, written out under "Requirements", on top of [2026-12-23-review-screen-design.md](2026-12-23-review-screen-design.md).

## Requirements

1. The empty box under the coach's comment shows the total of each move type, like Chess.com, and scrolls up and down.
2. It has every Chess.com type: Brilliant, Great, Tricky, Book, Best, Excellent, Good, Inaccuracy, Mistake, Miss, Blunder. BodurFish has all but **Tricky** (`!?`, "Karmaşık" in the Turkish site), which Chess.com added on 2026-12-15.
3. It also has our own Heroic and Growth moves.
4. The counts come first; then each type gets its own icon and color.
5. Sounds for move, capture, check, checkmate and castling.
6. Below the coach's comment there are two buttons, Moves and Mistakes. Each opens its own page in the coach card (owner, 2026-12-24). The separate "Your mistakes" card goes away.

## Decisions (approved by the owner on 2026-12-24)

- **Tricky rule.** Chess.com: a Good move or an Inaccuracy that puts the opponent in a hard spot, by a sacrifice or a threat such as a fork or checkmate, when the best move is not the same kind of threat; simple recaptures do not count. BodurFish: the same, where "hard spot" means the opponent's best reply is at least 0.10 expected points better than the second best (the limit Great already uses for "only good move"). Chess.com's "most players at your rating wouldn't find it" is left out, because labels are made before the move ratings.
- **Tricky needs a playable position** (added after the final review): the mover still has at least 0.40 expected points, the floor Miss uses. Without it a hung queen counted as a "sacrifice". The coach says "one reply is clearly better than the rest", not "only one reply is good", which is untrue when the opponent is losing anyway. This replaces the texts in Task 1.
- **Tricky is not a mistake.** Some moves now called Inaccuracy become Tricky. The coach praises them and still shows the better move.
- **Heroic and Growth show found / all chances**, such as `1/3`, because the move list marks missed chances with the same icon. They are counted for the player only; the other side shows `–`.
- **Heroic and Growth come first in the table**, so they are visible without scrolling.
- **Moves and Mistakes pages.** Moves (the count table) is open first. The Mistakes button shows the count, `Mistakes (2)`. Without a side (unknown or Neither) there are no mistakes to list, so both buttons are hidden and the table shows. The open page stays open while stepping; a newly opened review starts on Moves. "Jump to next mistake" stays under both pages.
- **Sounds:** Enigmahack's `sfx` set from Lichess, AGPL-3.0-or-later like BodurFish. Lichess's standard sounds are on its non-free list, and Chess.com's are its own property. The set has no checkmate or castling sound: checkmate uses its `Victory.mp3`, castling plays the move sound twice (king, then rook).
- **A sound on/off button** joins the step buttons. It is the one thing here not asked for; a page that makes noise needs an off switch.

## Global Constraints

- `src/core/` never imports from `src/ui/` and never uses `window` or `document`.
- No third-party requests from the site; sounds are served from `public/sounds/`.
- English only. No Chess.com icons, images or sounds.
- UI files under 400 lines, functions under 50. No mutation of shared data.
- The step buttons must not move when stepping through a game at 1440 × 1008.
- Unit tests run from PowerShell in `C:\Users\mert_\source\BodurFish` (uppercase drive): `npx vitest run tests/<file>.test.ts`.
- End-to-end during a task: `npx playwright test e2e/review.spec.ts --project=chromium -g "<title>"`. All four browsers run once, in Task 4.
- Commits: conventional prefix, ending with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Review Focus

1. **Side unknown or Neither, or ratings still loading:** Heroic and Growth show `–`, never `0`. Task 2.
2. **No player rating:** Growth shows `–`, Heroic still counts. Task 2.
3. **Longest comment plus better move plus long mistakes list:** the open page shrinks and scrolls; the step buttons stay put. Task 2.
4. **Capture that is also check, castling with check, mate:** only one sound: checkmate, then check, then castling, then capture. Task 4.
5. **Holding the arrow key:** a new sound stops the old one, including castling's second tap. Task 4.

---

### Task 1: The Tricky label

**Files:**

- Create: `src/core/tricky.ts`, `tests/tricky.test.ts`, `tests/reviewTricky.test.ts`
- Modify: `src/core/types.ts`, `src/core/labels.ts`, `src/core/review.ts`, `src/core/coachTemplates.ts`, `src/ui/review/format.ts`, `README.md`
- Test: `tests/labels.test.ts`, `tests/coach.test.ts`, `tests/format.test.ts`, `e2e/review.spec.ts`

**Interfaces:**

- Consumes: `offersPiece(fenBefore, uci): boolean`, `forkBy(fenBefore, uci): Fork | null`.
- Produces: `Label` includes `'Tricky'`; `setsProblem(fenBefore: string, uci: string): boolean`; `MoveFacts` gains `isTricky: boolean`; `REVIEW_VERSION = 3`.

- [ ] **Step 1: Write the failing tests**

`tests/tricky.test.ts`:

```ts
const BISHOP_C4 = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/8/PPPP1PPP/RNBQK1NR w KQkq - 2 3';
test.each([
  [BISHOP_C4, 'd1h5', true],                          // threatens Qxf7#
  [BISHOP_C4, 'c4f7', true],                          // gives a bishop for a pawn
  [BISHOP_C4, 'g1f3', false],                         // quiet move
  ['4k2r/8/8/3N4/8/8/8/4K3 w - - 0 1', 'd5c7', false], // check, attacks the king only
  ['r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', 'd5c7', true],  // forks king and rook
] as const)('%s %s: %s', (fen, uci, expected) => expect(setsProblem(fen, uci)).toBe(expected));
```

`tests/labels.test.ts` (add `isTricky: false` to the `facts` helper, and these cases):

```ts
['Tricky', { isTricky: true, loss: 0.03, after: 0.57 }],
['Tricky', { isTricky: true, loss: 0.1, after: 0.5 }],
['Excellent', { isTricky: true, loss: 0.02, after: 0.58 }],
['Mistake', { isTricky: true, loss: 0.11, after: 0.49 }],
['Good', { isTricky: true, isRecapture: true, loss: 0.03, after: 0.57 }],
['Miss', { isTricky: true, before: 0.75, after: 0.67, loss: 0.08, opponentLoss: 0.3 }],
```

New file `tests/reviewTricky.test.ts`, with `isBookPosition` mocked to `false` (these positions are in the opening list) and a scripted `Evaluator` on `1. e4 e5 2. Bc4 Nc6 3. Qh5 *`: before `Qh5` the best move is `g1f3` at +60 cp with `d1h5` second; after it Black's lines score −30 and −400 cp. Test name: `a threat with one good reply is Tricky`; expect `moves[4].label` to be `'Tricky'`. A second test, `a threat with two good replies is not Tricky`, scores Black's lines −30 and −40 and expects `'Good'`. All other positions score 0.

`tests/format.test.ts`: add `'Tricky'` to the labels for which `betterMove` returns the best move. `tests/coach.test.ts`: add `tricky: { move: labelled('Tricky') }` to `FILLED`.

- [ ] **Step 2: Run them and see them fail**

Run: `npx vitest run tests/tricky.test.ts tests/labels.test.ts tests/reviewTricky.test.ts tests/review.test.ts tests/format.test.ts tests/coach.test.ts`
Expected: FAIL, `setsProblem` missing and `Tricky` never returned.

- [ ] **Step 3: Implement**

- `setsProblem` is true when `offersPiece`, or `forkBy` is not null, or the move threatens mate. Mate threat: after the move, if the opponent is not in check, give the turn back to the mover (swap the FEN's side field, set en passant to `-`) and see whether any legal move ends in `#`.
- `labelMove`: after the Miss line and before Best, return `'Tricky'` when `isTricky && !isRecapture && loss > 0.02 && loss <= 0.10`.
- `reviewGame` computes `isTricky` as: `setsProblem` for the played move, not for the engine's best move, and the next position has a second line with `round4(expectedPoints(first) - expectedPoints(second)) >= 0.10`. Skip the work when the loss is outside the range above.
- `format.ts`: mark `!?`, color `{ bg: '#6D4BC3', ink: '#FFFFFF' }`, and add Tricky to `HAS_BETTER`. Leave `BAD_LABELS` and `MISTAKES` alone.
- `coachTemplates.ts`, new situation `tricky`: titles `'Tricky move'`, `'Tricky'`, `'A tricky choice'`; texts `'Hard to answer: only one reply is good.'`, `'This sets a problem. Only one reply is good.'`, `'Not the best move, but only one reply is good.'`.
- `REVIEW_VERSION = 3`, so saved reviews are labeled again from cached positions when opened (their move ratings are found again too). Update the version number in the e2e test "a review saved before this version…".
- README: one line on Tricky next to the labels.

- [ ] **Step 4: Run the tests from Step 2 and `npx tsc --noEmit`**

Expected: PASS, no type errors. The Opera Game test must still find its three Brilliant moves.

- [ ] **Step 5: Run the version e2e test**

Run: `npx playwright test e2e/review.spec.ts --project=chromium -g "saved before this version"`
Expected: PASS.

- [ ] **Step 6: Commit** `feat: Tricky label for moves that are hard to answer`

---

### Task 2: The Moves and Mistakes pages

**Files:**

- Create: `src/core/moveCounts.ts`, `src/ui/review/moveSummary.ts`, `tests/moveCounts.test.ts`
- Modify: `src/ui/review/moveList.ts`, `src/ui/review/coachCard.ts`, `src/ui/review/gameView.ts`, `src/ui/style.css`
- Test: `e2e/review.spec.ts`

**Interfaces:**

- Produces in `moveCounts.ts`:
  - `LABEL_ORDER: readonly Label[]` = Brilliant, Great, Tricky, Book, Best, Excellent, Good, Inaccuracy, Mistake, Miss, Blunder.
  - `countLabel(moves: readonly ReviewedMove[], label: Label): Record<Color, number>`
  - `countBadge(badges: readonly (Badge | null)[], kind: Badge['kind']): { found: number; total: number }`
- Produces in `moveSummary.ts`:
  - `createMoveSummary(): { element: HTMLElement; show(s: SummaryData): void }`
  - `interface SummaryData { review: GameReview; you: Color | null | undefined; badges: readonly (Badge | null)[]; hasRatings: boolean; hasPlayerRating: boolean }`
- Changes: `markTags(label: Label)` instead of `markTags(move)`; `createCoachColumn(handlers, summary: HTMLElement)`.

- [ ] **Step 1: Write the failing unit tests**

```ts
test('countLabel counts each side on its own', () =>
  expect(countLabel(moves(['w', 'Best'], ['b', 'Best'], ['w', 'Best'], ['b', 'Miss']), 'Best')).toEqual({ w: 2, b: 1 }));
test('LABEL_ORDER has all 11 labels once', () => expect(new Set(LABEL_ORDER).size).toBe(11));
test('countBadge splits found from all chances', () =>
  expect(countBadge([null, growth(true), growth(false), heroic(false)], 'Growth')).toEqual({ found: 1, total: 2 }));
```

- [ ] **Step 2: Run** `npx vitest run tests/moveCounts.test.ts`. Expected: FAIL, module missing.

- [ ] **Step 3: Implement `moveCounts.ts`** and run Step 2 again. Expected: PASS.

- [ ] **Step 4: Write the failing e2e tests** (`summaryRow(page, name)` is the table row whose row header is `name`)

- `the coach card counts every move type`: review `1. e4 e5 2. Ba6 bxa6`. The table has 13 rows in the order Heroic, Growth, then `LABEL_ORDER`; the numbers of the label rows add up to 4 and match the `data-label` values in the move list. Before a side is picked, Heroic and Growth show `–` twice.
- `the summary scrolls`: at 1440 × 1008, `scrollHeight > clientHeight`; after `focus()` and pressing `End`, `scrollTop > 0` and the current move has not changed.
- Extend `badges follow the side`: after picking Morphy, the Growth row's White cell equals found/all counted from `badges(page)`, and Black's is `–`; after Neither, both are `–`.
- `Moves and Mistakes are two pages of the coach card`: before a side is picked there are no page buttons and the table shows. After picking Ann in `1. e4 e5 2. Ba6 bxa6`: "Moves" is pressed, the table shows, the list does not; clicking "Mistakes (1)" shows the list and hides the table; the choice survives a step; "Neither" hides the buttons and brings the table back.
- Extend `a long mistakes list scrolls…`: open the Mistakes page first; on every step the page is at least 150px high and lies inside `.coach-card`.
- Existing tests that look for the heading "Your mistakes (N)" look for the button "Mistakes (N)" instead, and open that page before using its rows. `the finished review has headings` loses that heading.

Run: `npx playwright test e2e/review.spec.ts --project=chromium -g "counts every move type|summary scrolls|two pages|badges follow|long mistakes"`
Expected: FAIL.

- [ ] **Step 5: Implement the table**

- Markup: `div.move-summary` (the scroller, `tabIndex = 0`, `role="region"`, label "Move summary") around a `<table>`. Head: an empty cell, White's dot, an empty cell, Black's dot, using `.player-dot` with the player's name as visually hidden text. Rows: `<th scope="row">` name, White's count, `markTags(label)`, Black's count.
- Text for Heroic and Growth, on the player's side only: `–` when `!hasRatings`, or for Growth when `!hasPlayerRating`; `0` when there were no chances; otherwise `found/total`.
- Build the rows once and only change cell text in `show`, so the scroll position survives new ratings. Set `scrollTop = 0` when `review.game.id` changes.
- The scroller stops `keydown` for Home and End from reaching `listenForSteps`, so they scroll the table while it has the focus; left and right still step through the game.
- `gameView.ts` creates it, passes the element to `createCoachColumn` (the Moves page, between the better move and "Jump to next mistake"), and calls `show` in `showPlayer`.
- `coachCard.ts`: `createPages(summary, mistakes)` holds the two buttons (`aria-pressed`, in a `role="group"` labelled "Coach pages") and hides the closed page. `createMistakes` loses its card and heading.
- CSS: both pages `flex: 1 1 0; min-height: 150px; overflow-y: auto; scrollbar-width: thin`; sticky table head; rows 28px; counts bold with tabular numbers. Under 1290px wide: `flex: none; max-height: 300px`.

- [ ] **Step 6: Run Step 4's command, plus** `-g "step buttons need no scrolling|header fits a phone"`. Expected: PASS.

- [ ] **Step 7: Commit** `feat: Moves and Mistakes pages in the coach card`

---

### Task 3: Icons and colors

**Files:**

- Create: `src/ui/review/icons.ts`
- Modify: `src/ui/review/moveSummary.ts`, `src/ui/review/moveList.ts`, `src/ui/style.css`
- Test: `e2e/review.spec.ts`

**Interfaces:**

- Produces: `moveIcon(name: Label | Badge['kind']): HTMLElement`, a `span.move-icon` with `aria-hidden="true"`, holding the `MARKS` text or a 24 × 24 SVG in `currentColor`.

| Type | Background | Ink | Drawing |
| --- | --- | --- | --- |
| Brilliant, Great, Tricky, Inaccuracy, Mistake, Miss, Blunder | `MARK_COLORS` | `MARK_COLORS` | `MARKS` text |
| Book | `#8A6A4F` | `#FFFFFF` | open book: `M12 7C10 5.5 7 5 4 5V18C7 18 10 18.5 12 20C14 18.5 17 18 20 18V5C17 5 14 5.5 12 7ZM12 7V20` |
| Best | `#1C7F63` | `#FFFFFF` | filled star: `M12 3L14.7 8.9L21 9.6L16.3 13.9L17.6 20.2L12 17L6.4 20.2L7.7 13.9L3 9.6L9.3 8.9Z` |
| Excellent | `#3B8F74` | `#FFFFFF` | double check: `M2 12.5L7 17.5L16 7M12 16.5L13 17.5L22 7` |
| Good | `#5E7A6E` | `#FFFFFF` | check: `M5 12.5L10 17.5L19 7` |
| Growth | `#4E8A1F` | `#FFFFFF` | sprout: `M12 21V11M12 13C12 8 8 6 3.5 6C3.5 11 7 13 12 13ZM12 11C12 6.5 15.5 4 20.5 4C20.5 9 17 11 12 11Z` |
| Heroic | `#1D2321` | `#F2C14E` | crossed swords: `M4 4L15 15M20 4L9 15M12.5 17.5L17.5 12.5M11.5 17.5L6.5 12.5M15 15L19.5 19.5M9 15L4.5 19.5` |

Drawings are stroked (width 2.2, round ends) unless marked filled.

- [ ] **Step 1: Write the failing e2e checks.** In `the coach card counts every move type`: every row has one visible `.move-icon`, and Book, Best, Growth and Heroic hold an `svg`. In `badges follow the side`: replace the `🌱` text check with `[data-ply] .badge[title^="Growth"] svg`.
- [ ] **Step 2: Run** `npx playwright test e2e/review.spec.ts --project=chromium -g "counts every move type|badges follow"`. Expected: FAIL.
- [ ] **Step 3: Implement.** The table uses `moveIcon` for all rows. In the move list the 🌱 and ⚔ badges become `moveIcon('Growth')` and `moveIcon('Heroic')` inside the existing `.badge` symbol, which keeps its title and accessible name. Book, Best, Excellent and Good still get no mark in the move list or on the board, as the design says.
- [ ] **Step 4: Run Step 2 again.** Expected: PASS.
- [ ] **Step 5: Show the owner** a screenshot of the card at 1440 × 1008 with a side picked. Colors and drawings are theirs to change, all in `icons.ts`.
- [ ] **Step 6: Commit** `feat: icon and color for every move type`

---

### Task 4: Piece sounds

**Files:**

- Create: `public/sounds/move.mp3`, `capture.mp3`, `check.mp3`, `checkmate.mp3`; `src/ui/review/sounds.ts`; `tests/sounds.test.ts`
- Modify: `src/ui/review/gameView.ts`, `src/ui/review/controls.ts`, `src/ui/style.css`, `src/ui/app.ts` (footer), `README.md`
- Test: `e2e/review.spec.ts`

**Interfaces:**

- Produces in `sounds.ts`:
  - `type Sound = 'move' | 'capture' | 'check' | 'checkmate' | 'castle'`
  - `soundFor(moves: readonly ParsedMove[], from: number, to: number): Sound | null`
  - `playSound(sound: Sound): void`, `isSoundOn(): boolean`, `setSoundOn(on: boolean): void`

- [ ] **Step 1: Write the failing unit tests** on the two fixture games

```ts
test.each([
  [special, 0, 1, 'move'], [special, 4, 5, 'capture'],                 // en passant
  [special, 14, 15, 'castle'], [opera, 22, 23, 'castle'],              // O-O, O-O-O
  [opera, 20, 21, 'check'],                                            // Bxb5+: check wins over capture
  [opera, 32, 33, 'checkmate'], [opera, 0, 33, 'checkmate'],           // Last move
  [opera, 21, 20, 'move'], [opera, 1, 0, 'move'],                      // stepping back
  [opera, 5, 5, null],
] as const)('%#', (game, from, to, sound) => expect(soundFor(game.moves, from, to)).toBe(sound));
```

- [ ] **Step 2: Run** `npx vitest run tests/sounds.test.ts`. Expected: FAIL, module missing.

- [ ] **Step 3: Add the files.** From `https://raw.githubusercontent.com/lichess-org/lila/f4d2e47b97d2d8b5432941bf781ce82d9137a208/public/sound/sfx/`: `Move.mp3`, `Capture.mp3`, `Check.mp3`, and `Victory.mp3` saved as `checkmate.mp3`. Each must be over 5 KB (`Checkmate.mp3` there is only a 9-byte link).

- [ ] **Step 4: Implement `sounds.ts`** and run Step 2 again. Expected: PASS.

- One `Audio` per file, made on first use from `new URL('sounds/<name>.mp3', document.baseURI)`. Playing stops the current sound, clears the castling timer and starts from 0. Castling plays `move` now and again after 120 ms.
- A rejected `play()` (the browser blocks sound, or a newer sound stopped it) is ignored, with a comment saying why.
- On by default, saved as `bodurfish.sound` = `on` / `off`. Reading and writing survive a blocked `localStorage`, as in `profile.ts`.

- [ ] **Step 5: Write the failing e2e test** `each move plays its sound, and the Sound button turns them off`. Before the page loads, replace `HTMLMediaElement.prototype.play` with one that records the file name. Review `special-moves.pgn`: opening it plays nothing; ply 1 plays `move.mp3`; ply 5 plays `capture.mp3`; ply 15 plays `move.mp3` twice. Click the button "Sound": `aria-pressed` is `false` and another step plays nothing, also after a reload.

- [ ] **Step 6: Wire it up.** `select` in `gameView.ts` plays `soundFor(moves, old ply, new ply)`; opening a review does not go through `select`, so it stays silent. The "Sound" button is a sixth one in `controls.ts`: speaker `M4 9.5V14.5H8L13 19V5L8 9.5Z`, plus `M16.5 9Q18.5 12 16.5 15` when on, or `M17 9.5L21 14.5M21 9.5L17 14.5` when off. `.controls` gets six columns. Credit the sounds (Enigmahack, AGPL-3.0-or-later, link to lila) in the footer and the README.

- [ ] **Step 7: Run** `npx playwright test e2e/review.spec.ts --project=chromium -g "plays its sound|no request leaves|step buttons|header fits a phone"`. Expected: PASS.

- [ ] **Step 8: Full check.** `npm test`, `npx playwright test` (all four browsers) and `npm run check:engine`. Expected: tests pass; "agree on good or bad" stays near today's 91.7%. If Tricky lowers it by more than one point, report it before going on.

- [ ] **Step 9: Commit** `feat: sounds for moves, captures, checks, castling and mate`. The owner then listens once; swapping a sound means replacing its file.

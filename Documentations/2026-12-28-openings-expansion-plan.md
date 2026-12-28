# 20 Openings with 100 Variants: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Openings page grows from 1 opening with 4 lessons to 20 openings with 6 lessons each.

**Architecture:** Each opening is one JSON file in `src/data/lessons/`, which the page finds by itself. Task 1 completes the Italian Game and adds the checks that all later texts need. Tasks 2 to 10 only write lesson files and their test rows. Task 11 checks everything together and gives it to the owner. No code in `src/` changes.

**Tech Stack:** TypeScript 7, chess.js 1.4.0, vitest 5, Playwright 1.66, Stockfish 19 (lite, in Node). No new dependency.

**Spec:** [2026-12-28-openings-expansion-design.md](2026-12-28-openings-expansion-design.md), approved by the owner on 2026-12-28. Its section "The openings and their lines" has the moves of every lesson. The lesson format and text rules come from [the first design](2026-12-25-openings-design.md), sections 2 and 4.

This replaces tasks 8 to 11 of [the first plan](2026-12-25-openings-plan.md), which were not started.

## Global Constraints

- Theory decides what is taught, not the engine. A theory move is never dropped, changed or called a mistake because Stockfish likes another move more.
- Nothing may be untrue on the board. A text does not promise an advantage that is not there.
- A reason has one or two sentences, 160 characters at most, and starts with a capital letter. Intro, plan and warning have the same 160-character limit. Simple English; a chess word is explained the first time a lesson uses it.
- A lesson has 3 to 8 moves by the learner. A plan has two or three things to do next and one thing to watch out for.
- A move in neither the Lichess list nor Wikibooks gets `"own": true` and may cost 0.05 expected points at most.
- Nothing is taken from Chess.com or Lotus Chess. Every lesson lists the Wikibooks pages it is based on.
- `src/data/lessons/italian-game.json` as it is today is the model for style. Existing texts and lesson ids stay.
- No change in `src/` outside `src/data/lessons/`. If a lesson needs one, stop and ask the owner.
- Requests to Wikibooks use a generic client name and no personal details. Downloaded pages stay outside the repository.
- One commit per opening, on `main`. **Nothing is pushed before the owner's yes in Task 11.**
- Commit messages end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- Run everything from `C:\Users\mert_\source\BodurFish` with a capital `C:`.

## Review Focus

1. A link to a Wikibooks page that does not exist: every source of every lesson opens a real page. (Task 1, `checks/lessons.check.ts`)
2. A visitor who finished the four Italian lessons before: the card says "4 of 6 done" and the checks are still there. (Task 1)
3. A lesson that ends with the other side's move, which no lesson does today: the plan appears after that answer, not before. (Task 4)
4. A learner with Black in a variant that starts with White's move: the move plays by itself, Black is at the bottom, and Back does not leave the learner waiting. (Task 7)
5. Twenty cards and long lesson names on a 360 px phone: nothing is wider than the screen, in any opening. (Task 11)

## Files

| File | Responsibility |
| --- | --- |
| `src/data/lessons/*.json` | 19 new openings, and two more lessons in `italian-game.json` |
| `tests/courses.test.ts` | The position of every lesson; 6 lessons in every opening |
| `checks/lessonTexts.ts` | Pure: what stands on the squares a text names; the reading page for the owner |
| `checks/texts.check.ts` | Prints the first and writes the second |
| `checks/lessons.check.ts` | Also checks the Wikibooks links; can check chosen openings only |
| `e2e/support.ts`, `e2e/openings.spec.ts` | Finds cards by their exact name; the new browser tests |
| `README.md`, `package.json`, `.gitignore` | 20 openings; the script `lessons:texts`; the reading page is not committed |

---

### Task 1: The full Italian Game, and the checks for all texts

**Files:**

- Create: `checks/lessonTexts.ts`, `checks/texts.check.ts`, `tests/lessonTexts.test.ts`
- Modify: `src/data/lessons/italian-game.json`, `tests/courses.test.ts`, `checks/lessons.check.ts`, `e2e/support.ts`, `e2e/openings.spec.ts`, `package.json`, `.gitignore`

**Interfaces:**

- Consumes: `COURSES`, `Course`, `Lesson` as they are.
- Produces:
  - `squareFacts(fen: string, text: string): string[]` in `checks/lessonTexts.ts`
  - `textsPage(courses: readonly Course[]): string` in `checks/lessonTexts.ts`
  - `chosenCourses(): readonly Course[]` in `checks/lessonTexts.ts`: the openings named in the environment variable `LESSONS` (ids with commas), or all. An unknown id throws `No opening is called {id}`.
  - `npm run lessons:texts`, `npm run check:lessons`, both obeying `LESSONS`

- [ ] **Step 1: Write the failing tests**

```ts
// tests/lessonTexts.test.ts
const FEN = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
test('every named square says what stands there and who attacks it', () =>
  expect(squareFacts(FEN, 'The knight protects the pawn on e5 and looks at d4 too.')).toEqual([
    'e5: black pawn; White: f3; Black: c6', 'd4: empty; White: f3; Black: c6 e5']));
test('a square is named once, and a text without squares has no facts', () => {
  expect(squareFacts(FEN, 'From e5 to e5.')).toHaveLength(1);
  expect(squareFacts(FEN, 'White castles.')).toEqual([]);
});
test('the reading page has every text and shows signs as they are', () => {
  const page = textsPage([readCourse({ ...courseData, idea: 'A <b> & c' })]);
  expect(page).toContain('A &lt;b&gt; &amp; c');
  for (const text of ['Two Knights Defense', 'White has played the bishop to c4.', 'The reason for Be7.', 'The pawn on e4 needs care.'])
    expect(page).toContain(text);
});
```

  In `tests/courses.test.ts`, `POSITIONS['italian-game']` becomes, in this order: `main`, `two-knights`, `giuoco-piano`, `anti-fried-liver`: `e4 e5 Nf3 Nc6 Bc4 h6`, `knight-attack`: `e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5`, `evans-gambit`. Add:

```ts
test.each(COURSES.map(c => [c.id, c] as const))('%s has a main idea and five variants', (_, c) => {
  expect(c.lessons).toHaveLength(6);
  expect(c.lessons[0].name).toBe('The main idea');
});
```

- [ ] **Step 2: Run** `npx vitest run tests/lessonTexts.test.ts tests/courses.test.ts`. Expected: FAIL (no `checks/lessonTexts`, 4 lessons).

- [ ] **Step 3: Implement `checks/lessonTexts.ts`.** Attackers come from `chess.attackers(square, color)`, in alphabetical order; a side without attackers is written as `White: none`. `textsPage` returns a complete HTML document in the order of `COURSES`: per opening its name, share and idea; per lesson its name, intro, each move with its reason, the plan and the warning. All texts are escaped.

- [ ] **Step 4: Implement `checks/texts.check.ts`** and the script `"lessons:texts": "vitest run --config vitest.check.config.ts checks/texts.check.ts"`. For every chosen lesson it prints each move with its reason and the `squareFacts` of the position after it (for the intro: the start position; for plan and warning: the last position). It writes `textsPage(chosenCourses())` to `lesson-texts.html`, which goes into `.gitignore`.

- [ ] **Step 5: Extend `checks/lessons.check.ts`.** The engine test uses `chosenCourses()`. Add the test `every Wikibooks page exists`: it asks `https://en.wikibooks.org/w/api.php` (`action=query`, `format=json`, `formatversion=2`, at most 50 titles in one POST) for all different `sources` of the chosen openings and expects no page with `missing: true`. An answer that is not ok fails the test.

- [ ] **Step 6: Write the two lessons** with the content steps below (after/shows: `anti-fried-liver` 5/6, `knight-attack` 5/7) and put all six in the order of `POSITIONS`.

- [ ] **Step 7: Find cards and lessons by exact name.** In `e2e/support.ts` and in `card` and `choice` of `e2e/openings.spec.ts`, replace `hasText` by the exact text of `.opening-name` and `.lesson-name`. Otherwise "Queen's Gambit" also finds "Queen's Gambit Declined", and the test stops.

- [ ] **Step 8: Update `e2e/openings.spec.ts`:** `4 lessons` → `6 lessons`, `1 of 4 done` → `1 of 6 done`, `toHaveCount(4)` on `.lesson-choice` → `6`, and the lesson after the main idea is `Two Knights Defense`. Add:

```ts
test('lessons finished before there were more still count', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('bodurfish.lessons', JSON.stringify(
    ['main', 'giuoco-piano', 'two-knights', 'evans-gambit'].map(id => `italian-game/${id}`))));
  await openings(page);
  await expect(card(page, 'Italian Game')).toContainText('4 of 6 done');
  await card(page, 'Italian Game').click();
  await expect(page.getByRole('img', { name: 'finished' })).toHaveCount(4);
  await expect(choice(page, 'Anti-Fried Liver')).toHaveAttribute('aria-pressed', 'true');
});
```

- [ ] **Step 9: Run at the same time** `npm test` and `npx tsc --noEmit`; then `npm run check:lessons`; then `npx playwright test e2e/openings.spec.ts`. Expected: PASS in all four browsers.

- [ ] **Step 10: Commit** `test: checks for the texts and links of the lessons` (steps 1 to 5 and 7), then `feat: two more Italian Game lessons`.

---

## The content steps (Tasks 2 to 10)

Every task below has the same steps, for each of its openings. The table of a task gives the file name (its id), `share`, `group`, the card's `idea`, and for each lesson its `id`, `after`, and how many moves from the start `shows` has. **Names and moves** are in the design, in the same order as there: `main` first, then by "Played". The order in the task's table is not the lesson order.

**Interfaces:** consumes `npm run lessons:texts` and `npm run check:lessons` from Task 1. Produces data only.

- [ ] **C1: Add the opening to `POSITIONS`** in `tests/courses.test.ts`, in lesson order: the first `shows` moves of each lesson, counted from move 1. Run `npx vitest run tests/courses.test.ts`. Expected: FAIL.
- [ ] **C2: Read the Wikibooks pages** of all lines of the opening through the API, several titles in one request: the page of every position on the way, where it exists. A page often gives the main line further on, so read the whole text and not only the next move.
- [ ] **C3: Mark the moves.** A move is theory when `isBookPosition(fenAfter)` is true, or a page read in C2 names it in this line or has a page for it. All others get `"own": true`. A lesson gets `"partly": true` when at least two of its reasons have no basis in those pages.
- [ ] **C4: Write the file.** Each reason says why that side plays the move. A move that gives something up says what is given and what it gets. A variant's `intro` says how the position came about and what is different from the main idea. `sources` lists only pages that were used.
- [ ] **C5: Run** `npx vitest run tests/courses.test.ts`, and `npm run check:lessons` with `LESSONS` set to the opening. Expected: PASS. An own move that costs too much is replaced by a theory move or a sound one, never explained away; the variant stays. The commit message names every line that differs from the design.
- [ ] **C6: Compare every text with the board.** Run `npm run lessons:texts` with `LESSONS` set to the opening. For every sentence, check each named piece, square, attack, defense, pin and open line against the printed facts and the position. A claim such as "wins a pawn" is checked with the engine. Correct what is not true, and run C5 again after a change.
- [ ] **C7: Commit** `feat: lessons for the {opening}`.

---

### Task 2: London System and Queen's Gambit

| File, share, group | Card idea | Lessons: `id` after/shows |
| --- | --- | --- |
| `london-system.json`, 8.1, `white` | One calm setup against almost everything. | `main` 0/3, `against-2-nc6` 3/4, `against-2-nf6` 3/5, `against-2-bf5` 3/4, `against-1-nf6-and-g6` 1/4, `against-2-c5` 3/4 |
| `queens-gambit.json`, 3.5, `white` | Offer a side pawn to win the center. | `main` 0/3, `accepted` 3/4, `declined` 3/4, `slav` 3/4, `baltic-defense` 3/4, `chigorin-defense` 3/4 |

- [ ] Steps C1 to C7 for each. In the Queen's Gambit, the reason of 2. c4 says that White can usually get the pawn back.

### Task 3: Bishop's Opening and Scotch Game

| File, share, group | Card idea | Lessons: `id` after/shows |
| --- | --- | --- |
| `bishops-opening.json`, 3.2, `white` | Look at f7 first, and keep the f-pawn free. | `main` 0/3, `against-2-nc6` 3/4, `boi-variation` 3/4, `against-2-d6` 3/4, `philidor-counterattack` 3/4, `urusov-gambit` 4/7 |
| `scotch-game.json`, 2.23, `white` | Open the center at once. | `main` 0/5, `classical` 7/8, `against-3-d6` 5/6, `schmidt` 7/8, `scotch-gambit` 6/7, `goring-gambit` 6/7 |

- [ ] Steps C1 to C7 for each. The Urusov and the Göring say what White gets for the pawn: time and open lines.

### Task 4: English Opening and Ruy Lopez

| File, share, group | Card idea | Lessons: `id` after/shows |
| --- | --- | --- |
| `english-opening.json`, 2.6, `white` | Press on the center from the side. | `main` 0/1, `against-1-nf6` 1/2, `symmetrical` 1/2, `against-1-e6` 1/2, `against-1-d5` 1/2, `against-1-g6` 1/2 |
| `ruy-lopez.json`, 2.18, `white` | Press on the knight that protects e5. | `main` 0/5, `steinitz` 5/6, `berlin` 5/6, `morphy` 5/6, `exchange` 5/7, `cozio` 5/6 |

- [ ] Steps C1 to C7 for each.
- [ ] **Add the browser test** for a lesson that ends with the other side's move, and run it. Expected: PASS without a change in `src/`.

```ts
test('the plan waits for the last answer of the other side', async ({ page }) => {
  await lesson(page, 'English Opening', 'The main idea');
  await finish(page, 6);
  await expect(page.locator('.lesson-said').last()).toHaveText(/^Black: Nc6\. /);
  await expect(now(page)).toBeHidden();
});
```

### Task 5: Vienna Game and King's Gambit

| File, share, group | Card idea | Lessons: `id` after/shows |
| --- | --- | --- |
| `vienna-game.json`, 1.9, `white` | Protect e4 first, then often push f4. | `main` 0/3, `vienna-gambit` 3/5, `vienna-gambit-accepted` 3/6, `max-lange` 3/5, `stanley` 3/5, `against-2-d6` 3/4 |
| `kings-gambit.json`, 1.5, `white` | Give a pawn for open lines and a fast attack. | `main` 0/3, `queens-knight-defense` 3/6, `falkbeer` 3/4, `kieseritzky` 5/6, `fischer` 5/6, `schallopp` 5/6 |

- [ ] Steps C1 to C7 for each. In the Max Lange the move is `Ne2`, not `Nge2`. The King's Gambit says that f4 also weakens White's own king.

### Task 6: Four Knights Game and Petrov's Defense

| File, share, group | Card idea | Lessons: `id` after/shows |
| --- | --- | --- |
| `four-knights-game.json`, 1.3, `white` | Bring out both knights, then choose your plan. | `main` 0/6, `italian` 6/7, `italian-with-nxe4` 6/8, `scotch` 6/7, `rubinstein` 7/8, `glek` 6/7 |
| `petrovs-defense.json`, 1.8, `black-e4` | Attack e4 instead of protecting e5. | `main` 0/4, `three-knights` 4/5, `four-knights` 4/6, `italian` 4/5, `against-3-d3` 4/5, `modern-attack` 4/5 |

- [ ] Steps C1 to C7 for each. In the Petrov, the main idea warns against 3...Nxe4: after 4. Qe2 Black has problems on the e-file.

### Task 7: Sicilian Defense and French Defense

| File, share, group | Card idea | Lessons: `id` after/shows |
| --- | --- | --- |
| `sicilian-defense.json`, 8.9, `black-e4` | Fight for d4 from the side. | `main` 0/2, `najdorf` 9/10, `bowdler` 2/3, `closed` 2/3, `smith-morra-gambit` 2/3, `alapin` 2/3 |
| `french-defense.json`, 5.5, `black-e4` | A strong pawn wall, then hit back in the center. | `main` 0/2, `advance` 4/5, `exchange` 4/5, `classical` 4/6, `two-knights` 2/5, `against-2-bc4` 2/3 |

- [ ] Steps C1 to C7 for each.
- [ ] **Add the browser test** for a learner with Black, and run it. Expected: PASS without a change in `src/`.

```ts
test('with Black, the first move of White is played by itself', async ({ page }) => {
  await lesson(page, 'French Defense', 'Advance');
  await expect(now(page)).toHaveText('Now play c5.');
  await expect(page.locator('.lesson .cg-wrap')).toHaveClass(/orientation-black/);
  await move(page, 'c7c5');
  await expect(now(page)).toHaveText('Now play Nc6.');
  await button(page, 'Back').click();
  await expect(now(page)).toHaveText('Now play c5.');
  await finish(page, 3);
});
```

### Task 8: Scandinavian Defense and Caro-Kann Defense

| File, share, group | Card idea | Lessons: `id` after/shows |
| --- | --- | --- |
| `scandinavian-defense.json`, 6.6, `black-e4` | Attack the center on the first move. | `main` 0/2, `against-2-e5` 2/3, `modern` 3/4, `queen-back-to-d8` 4/6, `main-line` 4/6, `tennison-gambit` 2/3 |
| `caro-kann-defense.json`, 5.1, `black-e4` | Solid, with a free bishop on c8. | `main` 0/2, `exchange` 2/5, `advance` 2/6, `botvinnik-carls` 2/6, `against-2-bc4` 2/3, `classical` 2/8 |

- [ ] Steps C1 to C7 for each. "Queen back to d8" follows the main line of its Wikibooks page, and its warning is the one from there: after 7. Qxf3, taking on d4 loses to Qxb7.

### Task 9: Philidor Defense and Pirc Defense

| File, share, group | Card idea | Lessons: `id` after/shows |
| --- | --- | --- |
| `philidor-defense.json`, 2.8, `black-e4` | Protect e5 with a pawn and stay solid. | `main` 0/4, `exchange` 5/6, `against-3-nc3` 4/5, `against-3-bc4` 4/6, `bishop-trade` 4/6, `against-3-c3` 4/5 |
| `pirc-defense.json`, 2.5, `black-e4` | Castle first, then hit White's center. | `main` 0/2, `against-2-bc4` 2/3, `against-3-bd3` 4/5, `austrian-attack` 6/7, `byrne` 6/7, `150-attack` 6/7 |

- [ ] Steps C1 to C7 for each. Wikibooks is thin here, so expect `"partly": true` on several lessons.

### Task 10: Queen's Gambit Declined, Slav Defense and King's Indian Defense

| File, share, group | Card idea | Lessons: `id` after/shows |
| --- | --- | --- |
| `queens-gambit-declined.json`, 1.1, `black-d4` | Keep a pawn on d5 and stay solid. | `main` 0/4, `main-line-with-4-bg5` 6/7, `exchange` 6/8, `against-3-e3` 4/5, `ragozin` 7/8, `catalan` 4/7 |
| `slav-defense.json`, 0.9, `black-d4` | Protect d5 and keep the bishop on c8 free. | `main` 0/4, `exchange` 4/6, `against-3-e3` 4/6, `quiet` 4/7, `against-4-bg5` 6/7, `semi-slav` 7/8 |
| `kings-indian-defense.json`, 0.3, `black-d4` | Let White have the center, then attack it. | `main` 0/6, `classical` 8/9, `four-pawns-attack` 8/9, `samisch` 8/9, `fianchetto` 4/7, `against-an-early-bg5` 6/7 |

- [ ] Steps C1 to C7 for each. The King's Indian says what Black gives (the center) and gets (a target, and a safe king).

---

### Task 11: Everything together, and the owner reads

**Files:** Modify `e2e/openings.spec.ts`, `tests/courses.test.ts`, `README.md`

- [ ] **Step 1: Write the tests for the full page**

```ts
// tests/courses.test.ts
test('there are 10 openings for White, 7 against 1. e4 and 3 against 1. d4', () =>
  expect((['white', 'black-e4', 'black-d4'] as const).map(g => COURSES.filter(c => c.group === g).length)).toEqual([10, 7, 3]));

// e2e/openings.spec.ts
test('twenty openings in three groups', async ({ page }) => {
  await openings(page);
  await expect(page.locator('.opening-cards')).toHaveCount(3);
  await expect(page.locator('.opening-card')).toHaveCount(20);
  await expect(page.locator('.opening-count')).toHaveText(Array(20).fill('6 lessons'));
});
test('a lesson with Black can be played to its end', async ({ page }) => {
  await lesson(page, 'Caro-Kann Defense', 'The main idea');
  for (const uci of ['c7c6', 'd7d5', 'c8g4', 'g4f3', 'e7e6']) {
    await expect(arrow(page)).toHaveCount(1);
    await move(page, uci);
  }
  await expect(plan(page)).toBeVisible();
});
test('no opening is wider than a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  for (let i = 0; i < 20; i++) {
    await openings(page);
    await page.locator('.opening-card').nth(i).click();
    await expect(page.locator('.lesson-choice')).toHaveCount(6);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  }
});
```

- [ ] **Step 2: Update the README:** "Opening lessons" says 20 openings with 6 lessons each; "Test it" lists `npm run lessons:texts`, and says that `LESSONS` limits both lesson commands to some openings and that `check:lessons` needs the internet.
- [ ] **Step 3: Run everything.** At the same time: `npm test` and `npx tsc --noEmit`. Then `npm run check:lessons` for all openings, alone, because it uses four engines. Then `npx playwright test`, all four browsers. Expected: PASS. Report failures with their output.
- [ ] **Step 4: Look at the page** at 1440 and 390 px, with screenshots of the cards, one opening for White, one for Black, and one plan.
- [ ] **Step 5: Commit** `test: the full Openings page`.
- [ ] **Step 6: Give the owner** the address of the local site (`npm run dev`), `lesson-texts.html` from `npm run lessons:texts` for all openings, and a list of every line that differs from the design. **Stop.**
- [ ] **Step 7: Make the owner's changes**, and run C5 and C6 for every opening that changed and Step 3 again.
- [ ] **Step 8: After the owner's yes: push `main`.** The push also carries the earlier commit `3ac0468` (privacy text and licenses), which is not on GitHub yet; say so before pushing.

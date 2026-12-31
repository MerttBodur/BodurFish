# Ten More Openings: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Openings page grows from 3 openings to 13, each with a main idea and its 5 most popular variants: 60 new lessons.

**Architecture:** Each opening is one JSON file in `src/data/lessons/`, which the page finds by itself. Tasks 1 to 5 write two openings each, with their test rows. Task 6 checks everything together and gives it to the owner. No code in `src/` changes.

**Tech Stack:** TypeScript 7, chess.js 1.4.0, vitest 5, Playwright 1.66, Stockfish 19 (lite, in Node). No new dependency.

**Spec:** [2026-12-28-openings-expansion-design.md](2026-12-28-openings-expansion-design.md). Its section "The openings and their lines" has the names and moves of every lesson. The lesson format and text rules come from [the first design](2026-12-25-openings-design.md), sections 2 and 4.

## Which ten

The ten most played openings of the approved design that are not on the page yet:

| You play White | You play Black against 1. e4 |
| --- | --- |
| Bishop's Opening 3.2% | Sicilian Defense 8.9% |
| English Opening 2.6% | Scandinavian Defense 6.6% |
| Scotch Game 2.2% | French Defense 5.5% |
| Ruy Lopez 2.2% | Caro-Kann Defense 5.1% |
| | Philidor Defense 2.8% |
| | Pirc Defense 2.5% |

Left for later: Vienna, Petrov, King's Gambit, Four Knights, Queen's Gambit Declined, Slav, King's Indian. Until then the page has nothing for Black against 1. d4, and it hides that group.

This plan replaces tasks 3, 4, 7, 8, 9 and 11 of [the plan of 2026-12-28](2026-12-28-openings-expansion-plan.md). Tasks 5, 6 and 10 there stay for the remaining seven. All 60 lines were replayed with chess.js on 2026-12-31: they are legal, no two end in the same position, and each has 3 to 6 moves by the learner.

## Global Constraints

- Theory decides what is taught, not the engine. A theory move is never dropped, changed or called a mistake because Stockfish likes another move more.
- Nothing may be untrue on the board. A text does not promise an advantage that is not there.
- A reason has one or two sentences, 160 characters at most, and starts with a capital letter. Intro, plan and warning have the same 160-character limit. Simple English; a chess word is explained the first time each lesson uses it.
- A lesson has 3 to 8 moves by the learner. A plan has two or three things to do next and one thing to watch out for.
- A move in neither the Lichess list nor Wikibooks gets `"own": true` and may cost 0.05 expected points at most.
- Nothing is taken from Chess.com or Lotus Chess. No sentence is copied from Wikibooks. Every lesson lists the Wikibooks pages it is based on.
- `src/data/lessons/italian-game.json` is the model for style. Existing texts and lesson ids stay, except the three texts named in Task 6.
- No change in `src/` outside `src/data/lessons/`. If a lesson needs one, stop and ask the owner.
- Requests to Wikibooks use the client name `opening-research/1.0` and no personal details. Downloaded pages stay out of git.
- **Commit on the branch `openings`. Never commit to `dev`, `puzzles` or `main`, merge or push: `main` is production, and only the owner asks for a merge or a release.**
- Commit messages end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- Run vitest from PowerShell in `C:\Users\mert_\source\BodurFish`, with a capital `C:`. From Git Bash or `c:` every test fails with "failed to find the current suite".

## Review Focus

1. Lessons in the wrong order: the list goes from the main idea to the rarest variant, as in the design. No test covers this today. (Task 1)
2. A learner with Black in a variant that starts with White's move: that move plays by itself, Black is at the bottom, and Back does not leave the learner waiting. (Task 2)
3. The same lesson name in several openings (Exchange, Advance, Classical): finishing one does not mark the other. (Task 3)
4. A lesson that ends with the other side's move: the plan appears after that answer, not before. (Task 5)
5. Thirteen cards and long lesson names on a 360 px phone: nothing is wider than the screen in any opening. (Task 6)

## Files

| File | Responsibility |
| --- | --- |
| `src/data/lessons/*.json` | The 10 new openings |
| `tests/courses.test.ts` | The position and order of every lesson |
| `e2e/openings.spec.ts` | The new browser tests |
| `README.md` | 13 openings; the lesson commands |

Working files on this computer only, in `.superpowers/sdd/2026-12-28-openings-expansion-plan/`: `wikibooks/*.json` (369 saved pages and more, title to wikitext), `implementer-rules.md` and `reviewer-rules.md`. Those two hold the slips found in earlier reviews. Where they say `main`, this plan's branch `openings` applies.

---

## The content steps (Tasks 1 to 5)

Each task gives two openings. The table has the file (its name is the opening's `id`), `share`, `group` and the card's `idea`. The code block has the rows for `POSITIONS` in `tests/courses.test.ts`: the lesson ids in their order, and what `shows` holds. The number behind each row is the lesson's `after`. Lesson names and full moves are in the design.

**Interfaces:** consumes `npm run lessons:texts` and `npm run check:lessons`, both limited by the environment variable `LESSONS` (opening ids with commas). Produces data only.

- [ ] **C1: Add the rows** to `POSITIONS`. Run `npx vitest run tests/courses.test.ts`. Expected: FAIL, the openings are missing.
- [ ] **C2: Read the Wikibooks pages** of every position on the way, first in the saved files, then through the API with several titles in one request. Read each page in full, with its tables, history and notes. Save new pages beside the others.
- [ ] **C3: Mark the moves.** A move is theory when `isBookPosition(fenAfter)` is true, or a page names it in this line or has a page for it; the same position by another move order counts. All others get `"own": true`. A lesson gets `"partly": true` when at least two of its reasons have no basis in those pages.
- [ ] **C4: Write the files.** Each reason says why that side plays the move. A move that gives something up says what is given and what it gets, and answers "why not just take it?". A variant's `intro` says how the position came about and what is different from the main idea. `sources` lists only pages that were used.
- [ ] **C5: Run** `npx vitest run tests/courses.test.ts`, then `npm run check:lessons -- --silent=false` with `LESSONS` set to both openings. Expected: PASS. An own move that costs too much is replaced by a theory move or a sound one, never explained away; the variant stays.
- [ ] **C6: Compare every text with the board.** Run `npm run lessons:texts` with the same `LESSONS`. For every sentence, check each named piece, square, attack, defense, pin and open line against the printed facts and the position. Play out each warning with the engine: the danger and the advice, from the last position and after the plan's next moves. Correct what is not true, and run C5 again after a change.
- [ ] **C7: Commit** each opening with its rows: `feat: lessons for the {opening}`. The message names every line that differs from the design.

---

### Task 1: Bishop's Opening and Scotch Game

| File, share, group | Card idea |
| --- | --- |
| `bishops-opening.json`, 3.2, `white` | Look at f7 first, and keep the f-pawn free. |
| `scotch-game.json`, 2.23, `white` | Open the center at once. |

The rows are already in `tests/courses.test.ts`, not committed. `after`, in the order of those rows: Bishop's Opening 0, 3, 3, 3, 3, 4; Scotch Game 0, 6, 5, 7, 7, 6.

- [ ] **Add the test for the order.** It passes for the three finished openings and guards the new ones.

```ts
test.each(COURSES.map(c => [c.id, c] as const))('%s lists its lessons in the order of the design', (_, c) =>
  expect(c.lessons.map(l => l.id.split('/')[1])).toEqual(Object.keys(POSITIONS[c.id])));
```

- [ ] Steps C2 to C7, with one commit for both openings, because their rows are in one change already. The Urusov and the Göring say what White gets for the pawn: time and open lines.

### Task 2: Sicilian Defense and French Defense

| File, share, group | Card idea |
| --- | --- |
| `sicilian-defense.json`, 8.9, `black-e4` | Fight for d4 from the side. |
| `french-defense.json`, 5.5, `black-e4` | A strong pawn wall, then hit back in the center. |

```ts
'sicilian-defense': {
  main: 'e4 c5', // 0
  bowdler: 'e4 c5 Bc4', // 2
  closed: 'e4 c5 Nc3', // 2
  'smith-morra-gambit': 'e4 c5 d4', // 2
  alapin: 'e4 c5 c3', // 2
  najdorf: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', // 9
},
'french-defense': {
  main: 'e4 e6', // 0
  advance: 'e4 e6 d4 d5 e5', // 4
  exchange: 'e4 e6 d4 d5 exd5', // 4
  'against-2-bc4': 'e4 e6 Bc4', // 2
  classical: 'e4 e6 d4 d5 Nc3 Nf6', // 4
  'two-knights': 'e4 e6 Nf3 d5 Nc3', // 2
},
```

The numbers are for the JSON; leave them out of the test file. This holds for every block below.

- [ ] Steps C1 to C7. The French says that e6 shuts in the bishop on c8, and what Black gets for it.
- [ ] **Add the browser test** for a learner with Black. Run `npx playwright test e2e/openings.spec.ts --project=chromium`. Expected: PASS without a change in `src/`. Commit it with the French.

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

### Task 3: Scandinavian Defense and Caro-Kann Defense

| File, share, group | Card idea |
| --- | --- |
| `scandinavian-defense.json`, 6.6, `black-e4` | Attack the center on the first move. |
| `caro-kann-defense.json`, 5.1, `black-e4` | Solid, with a free bishop on c8. |

```ts
'scandinavian-defense': {
  main: 'e4 d5', // 0
  'against-2-e5': 'e4 d5 e5', // 2
  modern: 'e4 d5 exd5 Nf6', // 3
  'queen-back-to-d8': 'e4 d5 exd5 Qxd5 Nc3 Qd8', // 4
  'main-line': 'e4 d5 exd5 Qxd5 Nc3 Qa5', // 4
  'tennison-gambit': 'e4 d5 Nf3', // 2
},
'caro-kann-defense': {
  main: 'e4 c6', // 0
  exchange: 'e4 c6 d4 d5 exd5', // 2
  advance: 'e4 c6 d4 d5 e5 Bf5', // 2
  'against-2-bc4': 'e4 c6 Bc4', // 2
  'botvinnik-carls': 'e4 c6 d4 d5 e5 c5', // 2
  classical: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5', // 2
},
```

- [ ] Steps C1 to C7. "Queen back to d8" follows the main line of its Wikibooks page and has the warning from there: after 7. Qxf3, taking on d4 loses to Qxb7. The Modern says that Black gives the pawn for a while and how it comes back.
- [ ] **Add the browser test** for equal lesson names, and run it in Chromium. Expected: PASS without a change in `src/`. Commit it with the Caro-Kann.

```ts
test('a finished lesson does not mark the lesson of the same name in another opening', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('bodurfish.lessons', JSON.stringify(['french-defense/exchange'])));
  await openings(page);
  await expect(card(page, 'French Defense')).toContainText('1 of 6 done');
  await expect(card(page, 'Caro-Kann Defense')).toContainText('6 lessons');
});
```

### Task 4: Philidor Defense and Pirc Defense

| File, share, group | Card idea |
| --- | --- |
| `philidor-defense.json`, 2.8, `black-e4` | Protect e5 with a pawn and stay solid. |
| `pirc-defense.json`, 2.5, `black-e4` | Castle first, then hit White's center. |

```ts
'philidor-defense': {
  main: 'e4 e5 Nf3 d6', // 0
  'against-3-nc3': 'e4 e5 Nf3 d6 Nc3', // 4
  exchange: 'e4 e5 Nf3 d6 d4 exd4', // 5
  'against-3-bc4': 'e4 e5 Nf3 d6 Bc4 Be7', // 4
  'bishop-trade': 'e4 e5 Nf3 d6 Bc4 Be6', // 4
  'against-3-c3': 'e4 e5 Nf3 d6 c3', // 4
},
'pirc-defense': {
  main: 'e4 d6', // 0
  'against-2-bc4': 'e4 d6 Bc4', // 2
  'against-3-bd3': 'e4 d6 d4 Nf6 Bd3', // 4
  byrne: 'e4 d6 d4 Nf6 Nc3 g6 Bg5', // 6
  'austrian-attack': 'e4 d6 d4 Nf6 Nc3 g6 f4', // 6
  '150-attack': 'e4 d6 d4 Nf6 Nc3 g6 Be3', // 6
},
```

- [ ] Steps C1 to C7. Wikibooks is thin here, so expect `"partly": true` on several lessons, and take the most care in C6. The Pirc says that Black lets White have the center, and what Black gets for it.

### Task 5: English Opening and Ruy Lopez

| File, share, group | Card idea |
| --- | --- |
| `english-opening.json`, 2.6, `white` | Press on the center from the side. |
| `ruy-lopez.json`, 2.18, `white` | Press on the knight that protects e5. |

```ts
'english-opening': {
  main: 'c4', // 0
  'against-1-nf6': 'c4 Nf6', // 1
  symmetrical: 'c4 c5', // 1
  'against-1-e6': 'c4 e6', // 1
  'against-1-d5': 'c4 d5', // 1
  'against-1-g6': 'c4 g6', // 1
},
'ruy-lopez': {
  main: 'e4 e5 Nf3 Nc6 Bb5', // 0
  steinitz: 'e4 e5 Nf3 Nc6 Bb5 d6', // 5
  berlin: 'e4 e5 Nf3 Nc6 Bb5 Nf6', // 5
  morphy: 'e4 e5 Nf3 Nc6 Bb5 a6', // 5
  exchange: 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6', // 5
  cozio: 'e4 e5 Nf3 Nc6 Bb5 Nge7', // 5
},
```

- [ ] Steps C1 to C7. The Berlin says that White lets Black take e4 and how the pawn comes back.
- [ ] **Add the browser test** for a lesson that ends with the other side's move, and run it in Chromium. Expected: PASS without a change in `src/`. Commit it with the English.

```ts
test('the plan waits for the last answer of the other side', async ({ page }) => {
  await lesson(page, 'English Opening', 'The main idea');
  await finish(page, 6);
  await expect(page.locator('.lesson-said').last()).toHaveText(/^Black: Nc6\. /);
  await expect(now(page)).toBeHidden();
});
```

---

### Task 6: Everything together, and the owner reads

**Files:** Modify `tests/courses.test.ts`, `e2e/openings.spec.ts`, `README.md`, `src/data/lessons/queens-gambit.json`, `src/data/lessons/london-system.json`

- [ ] **Step 1: Correct three places left over from the last review**, then run C5 and C6 for both openings:
  - Queen's Gambit, main idea, `Nf6`: "The knight comes out and protects d5, so that it can take back there instead of the queen. It also looks at e4."
  - Queen's Gambit, Slav: add the page of `5. a4/5...Bf5` to `sources`, between `5. a4` and `5...Bf5/6. e3`.
  - London, Against 2...c5, `watch`: "Black's queen attacks b2, and only your queen protects that pawn. Before your queen leaves it unguarded, check what you get for it."
- [ ] **Step 2: Write the tests for the full page.**

```ts
// tests/courses.test.ts
test('there are 7 openings for White and 6 for Black against 1. e4', () =>
  expect((['white', 'black-e4', 'black-d4'] as const).map(g => COURSES.filter(c => c.group === g).length)).toEqual([7, 6, 0]));

// e2e/openings.spec.ts
test('thirteen openings in two groups', async ({ page }) => {
  await openings(page);
  await expect(page.locator('.opening-cards')).toHaveCount(2);
  await expect(page.locator('.opening-count')).toHaveText(Array(13).fill('6 lessons'));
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
  for (let i = 0; i < 13; i++) {
    await openings(page);
    await page.locator('.opening-card').nth(i).click();
    await expect(page.locator('.lesson-choice')).toHaveCount(6);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  }
});
```

- [ ] **Step 3: Update the README.** "Opening lessons" says 13 openings with 6 lessons each. "Test it" lists `npm run lessons:texts`, and says that `LESSONS` limits both lesson commands to some openings and that `check:lessons` needs the internet.
- [ ] **Step 4: Run** `npm test` and `npx tsc --noEmit`; then `npm run check:lessons` for all openings, alone, because it uses four engines; then `npx playwright test e2e/openings.spec.ts` in all four browsers. The other browser tests are left out: nothing they cover changes. Expected: PASS. Report failures with their output.
- [ ] **Step 5: Look at the page** at 1440 and 390 px, with screenshots of the cards, one opening for White, one for Black, and one plan.
- [ ] **Step 6: Commit** `fix: three opening texts after review` (step 1) and `test: the page with 13 openings` (steps 2 and 3).
- [ ] **Step 7: Give the owner** the local site (`npm run dev`), `lesson-texts.html` with the texts of the ten new openings, and a list of every line that differs from the design. **Stop.** The owner's changes are made, with C5 and C6 for every opening that changed and step 4 again. The release to `main` waits for the owner's word.

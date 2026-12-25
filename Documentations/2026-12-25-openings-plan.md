# Openings Page: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An Openings button at the top of every page leads to 12 openings, taught in 45 guided lessons that are played on the board, with the reason of every move.

**Architecture:** Each opening is one JSON file in `src/data/lessons/`. Pure code in `src/core/` reads and checks it, says whose turn it is, and comments on a move that is not the lesson's. The Openings page has three views (cards, one opening, one lesson) in `src/ui/openings/`. It reuses the board, the coach rules, the sounds and the engine, with a line analyst of its own so that a review is never disturbed.

**Tech Stack:** TypeScript 7, Vite 8, chess.js 1.4.0, chessground 9.2.1, vitest 5, Playwright 1.66. No new dependency.

**Spec:** [2026-12-25-openings-design.md](2026-12-25-openings-design.md), approved by the owner on 2026-12-25. "The lines" and the positions table in its section 3 are the content to build.

## Global Constraints

- Theory decides what is taught, not the engine. A theory move is never dropped, changed or called a mistake because Stockfish likes another move more. Theory is a move in the Lichess opening list or on the Wikibooks page of its opening.
- Nothing on screen may be untrue on the board. A text does not promise an advantage that is not there.
- A reason has one or two sentences, 160 characters at most. It names squares and pieces, and explains a chess word the first time a lesson uses it. Simple English.
- A lesson has 3 to 8 moves by the learner. A variant has at least 3 of them after it leaves the main idea.
- Nothing is taken from Chess.com or Lotus Chess. Wikibooks text needs a link, a note that it was changed, and CC BY-SA 4.0.
- Static site, all in the browser. No new outside service, no new dependency. No site is asked for anything while a visitor uses the lessons.
- The lesson never waits for the engine. An engine that cannot start shows no error in a lesson.
- Reviews already saved must survive: `src/storage/store.ts` and its database version are not touched.
- `src/core/` never imports from `src/ui/`. Files under 400 lines, functions under 50. New objects instead of changed ones.
- Work goes directly to `main`. Commit after every task. **Push only after the owner has played and read the lessons of that part** (tasks 7, 9 and 11).
- Commit messages end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
- Run everything from `C:\Users\mert_\source\BodurFish` with a capital `C:`.

## Review Focus

1. The learner goes on, back, or to another page while the other side's answer or a returning piece is still on its way: nothing is played later on the wrong board. (Task 5)
2. The verdict on a different move arrives after the learner has gone on: it is not shown. (Tasks 3 and 5)
3. The engine cannot start: the first comment stays, there is no error, and the lesson can be finished. (Task 5)
4. The browser blocks storage, or the saved value is damaged: lessons work, and checks last until the page is closed. (Task 4)
5. A phone, or a visitor with only a keyboard: no sideways scrolling, and a lesson can be finished with "Play it for me". (Tasks 5 and 6)

## Files

| File | Responsibility |
| --- | --- |
| `src/data/lessons/*.json` | One opening each: its lessons, moves, reasons, plans, sources |
| `src/data/lessons/LICENSE.md` | Says that the lesson texts are CC BY-SA 4.0 and where they come from |
| `src/core/lessons.ts` | The types; reads one opening and refuses a broken one |
| `src/core/courses.ts` | Loads all files and puts them in order |
| `src/core/lessonPlay.ts` | Whose turn it is, going back, "Move 2 of 5" |
| `src/core/otherMove.ts` | What is said about a move that is not the lesson's |
| `src/storage/lessonProgress.ts` | The finished lessons, in localStorage |
| `src/ui/review/plainBoard.ts` | The board without evaluation bar, players and marks, taken out of `board.ts` |
| `src/ui/openings/moveCheck.ts` | Asks the engine about a different move |
| `src/ui/openings/lessonPanel.ts` | The texts and buttons beside the board |
| `src/ui/openings/lessonView.ts` | One lesson: the board, the timers and the panel together |
| `src/ui/openings/openingCards.ts`, `openingView.ts`, `miniBoard.ts` | The cards, one opening with its lessons, a small still board |
| `src/ui/openings/openingsPage.ts` | Switches between the three views |
| `src/ui/openings.css` | The look of all of it |

Progress goes to localStorage, like the sound setting, and not to the database: raising the database version could make saved reviews unreadable.

---

### Task 1: Reading a lesson file

**Files:**

- Create: `src/core/lessons.ts`, `src/core/courses.ts`, `src/core/lessonPlay.ts`, `tests/support/course.ts`
- Test: `tests/lessons.test.ts`, `tests/lessonPlay.test.ts`

**Interfaces:**

- Consumes: `ParsedMove`, `Color` from `src/core/types.ts`.
- Produces:

```ts
// src/core/lessons.ts
export type CourseGroup = 'white' | 'black-e4' | 'black-d4';
export interface MoveData { san: string; why: string; own?: true }   // own: in neither the Lichess list nor Wikibooks
export interface LessonPlan { next: string[]; watch: string }
export interface LessonData {
  id: string; name: string;
  after: number;            // how many moves of the main idea come first; 0 for the main idea itself
  intro?: string;           // how the position came about; a variant must have it
  shows: string;            // the position in the lesson list, as SAN moves from the start: "e4 e5 Nf3"
  moves: MoveData[];
  plan: LessonPlan;
  sources: string[];        // Wikibooks page titles; not empty
  partly?: true;            // BodurFish wrote some of the reasons itself
}
export interface CourseData { id: string; name: string; group: CourseGroup; share: number; idea: string; lessons: LessonData[] }

export interface LessonMove extends ParsedMove { why: string; isOwn: boolean }
export interface Lesson {
  id: string;               // "italian-game/main"
  name: string; side: Color; intro: string | null;
  before: readonly ParsedMove[]; startFen: string; moves: readonly LessonMove[];
  shows: readonly ParsedMove[]; plan: LessonPlan; sources: readonly string[]; isPartly: boolean;
}
export interface Course { id: string; name: string; group: CourseGroup; share: number; idea: string; side: Color; lessons: readonly Lesson[] }
export function readCourse(data: CourseData): Course;      // throws an Error naming the lesson and the move

// src/core/courses.ts
export function inOrder(courses: readonly Course[]): Course[];   // white, black-e4, black-d4; in a group the highest share first
export const COURSES: readonly Course[];

// src/core/lessonPlay.ts   (`played`: how many of lesson.moves are on the board)
export const isLearnersTurn: (lesson: Lesson, played: number) => boolean;   // false at the end
export const isFinished: (lesson: Lesson, played: number) => boolean;
export function stepBack(lesson: Lesson, played: number): number | null;    // null when no move of the learner is on the board
export function moveCount(lesson: Lesson, played: number): { move: number; total: number };
export const lessonFen: (lesson: Lesson, played: number) => string;
```

- [ ] **Step 1: Check the starting point.** Run `npx tsc --noEmit` and `npm test`. The last commit with code (`dab8bea`) was only type-checked, so note any failure before changing anything. Expected: both pass. If a test fails, fix that first in a commit of its own.

- [ ] **Step 2: Write `tests/support/course.ts`**: `export const courseData: CourseData`, a small Italian Game with `id: 'italian-game'`, `group: 'white'`, `share: 5`, and two lessons with short true reasons:
  - `main`, `after: 0`, `shows: 'e4 e5 Nf3 Nc6 Bc4'`, moves `e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3`
  - `two-knights`, `after: 5`, with an intro, `shows: 'e4 e5 Nf3 Nc6 Bc4 Nf6'`, moves `Nf6 d3 Be7 O-O O-O Re1`

  Also `export const blackData: CourseData`, a Caro-Kann with `id: 'caro-kann-defense'`, `group: 'black-e4'`, `share: 5.8` and one lesson `main`, `shows: 'e4 c6'`, moves `e4 c6 Nc3 d5 Nf3 Bg4 h3 Bxf3 Qxf3 e6`.

- [ ] **Step 3: Write the failing tests**

```ts
// tests/lessons.test.ts
const change = (i: number, news: Partial<LessonData>): CourseData =>
  ({ ...courseData, lessons: courseData.lessons.map((l, at) => (at === i ? { ...l, ...news } : l)) });

test('a variant starts after the moves it shares with the main idea', () => {
  const [main, knights] = readCourse(courseData).lessons;
  expect(main).toMatchObject({ id: 'italian-game/main', side: 'w', intro: null, before: [], startFen: DEFAULT_POSITION });
  expect(knights.before.map(m => m.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4']);
  expect(knights.moves[0]).toMatchObject({ san: 'Nf6', uci: 'g8f6', ply: 6, color: 'b', isOwn: false });
  expect(knights.startFen).toBe(knights.before[4].fenAfter);
  expect(knights.shows.at(-1)!.san).toBe('Nf6');
});
test('the learner has the side of the group', () => expect(readCourse(blackData).side).toBe('b'));
test.each([
  ['an illegal move', change(0, { moves: [{ san: 'e5', why: 'No.' }] }), /italian-game\/main.*e5/],
  ['a move without a reason', change(0, { moves: [{ san: 'e4', why: ' ' }] }), /italian-game\/main.*e4/],
  ['a reason that is too long', change(0, { moves: [{ san: 'e4', why: 'x'.repeat(161) }] }), /160/],
  ['a variant without an intro', change(1, { intro: undefined }), /intro/],
  ['a variant that repeats the main idea', change(1, { moves: [{ san: 'Bc5', why: 'It looks at f2.' }], shows: 'e4 e5' }), /two-knights.*repeats/],
  ['a shown position that is not on the way', change(1, { shows: 'd4 d5' }), /shows/],
  ['no source', change(0, { sources: [] }), /source/],
])('refuses %s', (_, data, message) => expect(() => readCourse(data)).toThrow(message));
test('the most played opening of a group comes first', () => {
  const less = readCourse({ ...courseData, id: 'less', share: 1 });
  expect(inOrder([readCourse(blackData), less, readCourse(courseData)]).map(c => c.id)).toEqual(['italian-game', 'less', 'caro-kann-defense']);
});
```

```ts
// tests/lessonPlay.test.ts
const [main, knights] = readCourse(courseData).lessons;
const caro = readCourse(blackData).lessons[0];
test('the learner moves on their own turns only', () => {
  expect([0, 1, 2, 8, 9].map(n => isLearnersTurn(main, n))).toEqual([true, false, true, true, false]);
  expect([0, 1].map(n => isLearnersTurn(caro, n))).toEqual([false, true]);
  expect(isFinished(main, 9)).toBe(true);
});
test('back takes the last move of each side', () => {
  expect([0, 1, 2, 4, 9].map(n => stepBack(main, n))).toEqual([null, 0, 0, 2, 8]);
  expect([0, 1, 3, 10].map(n => stepBack(caro, n))).toEqual([null, null, 1, 9]);
  expect(stepBack(knights, 1)).toBeNull();
});
test('the count is of the learner\'s moves', () => {
  expect([0, 1, 2, 9].map(n => moveCount(main, n).move)).toEqual([1, 1, 2, 5]);
  expect(moveCount(main, 0).total).toBe(5);
  expect(moveCount(caro, 0)).toEqual({ move: 1, total: 5 });
});
```

- [ ] **Step 4: Run** `npx vitest run tests/lessons.test.ts tests/lessonPlay.test.ts`. Expected: FAIL, the modules do not exist.

- [ ] **Step 5: Implement the three files** as in Interfaces. A variant whose first move is the main idea's move at that place is refused ("repeats the main idea"). `shows` must be the first moves of `before` + `moves`. Reason, intro, plan and watch texts all have the 160-character limit. `COURSES` uses `import.meta.glob('../data/lessons/*.json', { eager: true, import: 'default' })`; it is empty until Task 2.

- [ ] **Step 6: Run** the same tests and `npx tsc --noEmit`. Expected: PASS.

- [ ] **Step 7: Commit** `feat: read opening lessons from data files`.

---

### Task 2: The Italian Game lessons and the checks for all lessons

**Files:**

- Create: `src/data/lessons/italian-game.json`, `src/data/lessons/LICENSE.md`, `checks/lessons.check.ts`
- Modify: `package.json` (script `check:lessons`), `README.md` (Test it, Licenses)
- Test: `tests/courses.test.ts`

**Interfaces:**

- Consumes: `COURSES`, `Lesson` (Task 1); `isBookPosition` from `src/core/openings.ts`; `EngineClient`, `nodePort`; `scoreFrom`, `finishedScore` from `src/core/review.ts`; `moveLoss` from `src/core/score.ts`.
- Produces: lesson ids `italian-game/main`, `/giuoco-piano`, `/two-knights`, `/evans-gambit`.

- [ ] **Step 1: Write the failing test**

```ts
// tests/courses.test.ts: later content tasks add their rows here
const POSITIONS: Record<string, Record<string, string>> = {
  'italian-game': {
    main: 'e4 e5 Nf3 Nc6 Bc4', 'giuoco-piano': 'e4 e5 Nf3 Nc6 Bc4 Bc5',
    'two-knights': 'e4 e5 Nf3 Nc6 Bc4 Nf6', 'evans-gambit': 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4',
  },
};
const lessons = COURSES.flatMap(c => c.lessons);
const learnerMoves = (l: Lesson) => l.moves.filter(m => m.color === l.side).length;

test('every opening shows the positions of the design', () => {
  expect(Object.fromEntries(COURSES.map(c => [c.id, Object.fromEntries(
    c.lessons.map(l => [l.id.split('/')[1], l.shows.map(m => m.san).join(' ')]))]))).toEqual(POSITIONS);
});
test.each(lessons.map(l => [l.id, l] as const))('%s keeps the rules for lessons', (_, l) => {
  expect(learnerMoves(l)).toBeGreaterThanOrEqual(3);
  expect(learnerMoves(l)).toBeLessThanOrEqual(8);
  expect(l.plan.next.length).toBeGreaterThanOrEqual(2);
  expect(l.plan.next.length).toBeLessThanOrEqual(3);
  expect(l.sources.every(s => s.startsWith('Chess Opening Theory/'))).toBe(true);
  for (const m of l.moves) {
    expect(m.why, m.san).toMatch(/^[A-Z].*\.$/);
    expect(m.why.split(/[.!?](?:\s|$)/).filter(Boolean).length, m.san).toBeLessThanOrEqual(2);
    if (m.isOwn) expect(isBookPosition(m.fenAfter), `${m.san} is theory`).toBe(false);
  }
});
```

- [ ] **Step 2: Run** `npx vitest run tests/courses.test.ts`. Expected: FAIL, no courses.

- [ ] **Step 3: Read the Wikibooks pages** of the four lines through the Wikibooks API, several titles in one request, with a generic client name and no personal details. Keep them outside the repository. For each move that is not in the Lichess list, look whether its own page exists or the page before it names the move. If neither, mark the move `"own": true`.

- [ ] **Step 4: Write `italian-game.json`** with these lines from the design. Idea: "Bring your pieces out fast and look at f7." Share: 5.0.
  - `main`: `e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3`
  - `giuoco-piano`, after 8: `d4 exd4 cxd4 Bb4+ Bd2 Bxd2+ Nbxd2`. The position it shows (3...Bc5) lies before its start, so its intro names it.
  - `two-knights`, after 5: `Nf6 d3 Be7 O-O O-O Re1`
  - `evans-gambit`, after 6: `b4 Bxb4 c3 Ba5 d4 exd4 O-O`. The text says that a pawn is given, and that White gets time and the center for it.

  Each reason says why the side plays the move. A move that gives something up says what is given and what it gets. The plan has two or three things to do next and one to watch out for.

- [ ] **Step 5: Write `LICENSE.md`**: the texts in this folder are based on "Chess Opening Theory" on Wikibooks, were shortened and changed, and are under CC BY-SA 4.0; each file lists its pages in `sources`; lessons with `partly` have reasons written by BodurFish.

- [ ] **Step 6: Run** `npx vitest run tests/courses.test.ts`. Expected: PASS.

- [ ] **Step 7: Write `checks/lessons.check.ts`** and the script `"check:lessons": "vitest run --config vitest.check.config.ts checks/lessons.check.ts"`. For every `isOwn` move it evaluates the position before and after and expects `moveLoss(...) <= 0.05`; theory moves are not judged. It also prints the evaluation at the end of every lesson, from the learner's side, for the text check. Different lessons run at the same time on up to 4 engines.

- [ ] **Step 8: Run** `npm run check:lessons`. Expected: PASS. An own move that costs more is replaced by a theory move, not explained away.

- [ ] **Step 9: Compare every text with the board.** For each move, print the position and what `moveReasons` finds, and check every named square, piece, attack and defense against it. Check claims such as "wins a pawn" with the engine. Correct what is not true.

- [ ] **Step 10: Update the README**: the `check:lessons` line in "Test it", and Wikibooks (CC BY-SA 4.0) in "Licenses".

- [ ] **Step 11: Commit** `feat: the four Italian Game lessons`.

---

### Task 3: What the coach says about a different move

**Files:**

- Create: `src/core/otherMove.ts`, `src/ui/openings/moveCheck.ts`
- Modify: `src/core/explain.ts` (export `explainMove`), `src/core/coach.ts` (add `problemText`)
- Test: `tests/otherMove.test.ts`, `tests/moveCheck.test.ts`

**Interfaces:**

- Consumes: `Lesson`, `lessonFen` (Task 1); `judgeMove`, `Scored`, `scoreFrom`, `finishedScore`; `findFact`; `moveReasons`, `reasonText`; `openingAt`, `isBookPosition`; `LineAnalyst`.
- Produces:

```ts
// src/core/coach.ts: the first wording of what is wrong with a move; null when that would name a better move, or nothing is known
export function problemText(move: ReviewedMove, explanation: Explanation, you: Color): string | null;

// src/core/otherMove.ts
export interface OtherMove { move: ParsedMove; prev: ParsedMove | undefined; visited: ReadonlySet<Square>; text: string; isTheory: boolean }
export function playOther(lesson: Lesson, played: number, uci: string): OtherMove | null;    // null when illegal
export function verdictOn(other: OtherMove, before: Scored, after: Scored): string;

// src/ui/openings/moveCheck.ts
export interface MoveCheck { check(other: OtherMove): void; stop(): void }
export function createMoveCheck(analyst: LineAnalyst, onVerdict: (text: string) => void): MoveCheck;
```

- [ ] **Step 1: Write the failing tests**

```ts
// tests/otherMove.test.ts: `main` is the Italian main idea; `cp(value, move, pv)` builds a Scored for the side to move
test('another theory move is named and gets no verdict', () => {
  const other = playOther(main, 0, 'd2d4')!;
  expect(other.isTheory).toBe(true);
  expect(other.text).toMatch(/^d4 .+\. That is theory too: Queen's Pawn Game\.$/);
});
test('any other move says what it does', () => {
  const other = playOther(main, 2, 'f1a6')!;
  expect(other.isTheory).toBe(false);
  expect(other.text).toMatch(/^Ba6 .+\.$/);
});
test('an illegal move is refused', () => expect(playOther(main, 0, 'e2e5')).toBeNull());
test.each([[0.05, 'It is a good move too.'], [0.0501, 'It is a little worse.'], [0.10, 'It is a little worse.']])(
  'a cost of %f', (loss, text) => expect(verdictAt(loss)).toBe(text));
test('a mistake says what is wrong and names no better move', () => {
  const text = verdictOn(playOther(main, 2, 'f1a6')!, cp(30, 'g1f3', ['g1f3']), cp(320, 'b8a6', ['b8a6', 'g1f3', 'g8f6']));
  expect(text).toBe('It is a mistake. This loses a bishop after Nxa6.');
});
test('a missed win of material is only called a mistake', () => { /* a position where the best move wins a piece: 'It is a mistake.' */ });
```

  `verdictAt(loss)` is a test helper: `before.points = 0.5`, `after.points = 0.5 + loss`, with a quiet move. For the last test use a `Lesson` built by `readCourse` from a line that leaves a piece hanging, such as `e4 e5 Nf3 Nc6 Bc4 Nd4`, and a quiet reply (`h2h3`) while the best line starts with `f3d4`.

```ts
// tests/moveCheck.test.ts: a fake analyst as in tests/lineEngine.test.ts
test('the verdict comes once both positions are known', ...);      // want([fenBefore, fenAfter]); one onVerdict call after the second onDone
test('nothing is said after stop', ...);                            // check, stop, both onDone: no call; the last want is []
test('a newer move replaces the one being checked', ...);           // check A, check B, A's fenAfter arrives, then B's two: one call, about B
test('a theory move is not sent to the engine', ...);               // want is never called with a position
test('an engine that stops says nothing', ...);                     // onError(new EngineError()): no call and no throw; the next check asks again
```

- [ ] **Step 2: Run** `npx vitest run tests/otherMove.test.ts tests/moveCheck.test.ts`. Expected: FAIL, the modules do not exist.

- [ ] **Step 3: Implement.**
  - `playOther` text: `{san} {reason 1} and {reason 2}.` from `moveReasons` (empty `lineAfter`, at most 2) and `reasonText`; without a reason `{san} is a possible move.` When `isBookPosition(fenAfter)`: add `That is theory too: {name}.`, or `That is theory too.` when the position has no name.
  - `verdictOn`: the loss comes from `judgeMove`. Up to 0.05 "It is a good move too.", up to 0.10 "It is a little worse.", above that "It is a mistake." and `problemText` when there is one. For the explanation the label is set to `Mistake`, whatever `judgeMove` said.
  - `problemText` returns null for the facts `mateMissed` and `materialMissed`.
  - `moveCheck` keeps the evaluations it has, so a second try of the same move answers at once.

- [ ] **Step 4: Run** the two test files plus `npx vitest run tests/coach.test.ts tests/explain.test.ts` and `npx tsc --noEmit`. Expected: PASS.

- [ ] **Step 5: Commit** `feat: the coach answers a different move in a lesson`.

---

### Task 4: Remembering finished lessons, and the board without its extras

**Files:**

- Create: `src/storage/lessonProgress.ts`, `src/ui/review/plainBoard.ts`
- Modify: `src/ui/review/board.ts`
- Test: `tests/lessonProgress.test.ts`; the existing `e2e/lines.spec.ts` and `e2e/analyze.spec.ts` guard the board

**Interfaces:**

- Produces:

```ts
// src/storage/lessonProgress.ts, key 'bodurfish.lessons', value: a JSON array of lesson ids
export interface LessonProgress { finished(): ReadonlySet<string>; finish(id: string): void }
export function createLessonProgress(storage?: Storage | null): LessonProgress;    // default: defaultStorage()

// src/ui/review/plainBoard.ts
export interface PlainBoard {
  readonly element: HTMLElement;           // the .board-frame, with the promotion choice
  show(fen: string, lastMove: [Key, Key] | undefined, check: Color | false): void;
  setMovable(moves: Map<Square, Square[]>, color: Color): void;
  setArrow(uci: string | null): void;
  setOrientation(color: Color): void;
  orientation(): Color;
}
export function createPlainBoard(handlers: BoardHandlers): PlainBoard;
export function stylePieces(): void;
```

- [ ] **Step 1: Write the failing test**

```ts
test('finished lessons are kept for the next visit', ...);           // finish('a/b'); a new progress on the same storage has it
test('a lesson finished in another tab is kept too', ...);           // two progresses on one storage finish one lesson each; a third has both
test.each(['{', '5', '[1,null]', '"x"'])('a damaged value %s counts as nothing', ...);
test('without storage a check lasts until the page is closed', ...); // null, and a storage whose getItem and setItem throw
```

- [ ] **Step 2: Run** `npx vitest run tests/lessonProgress.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement `lessonProgress.ts`.** `finish` reads the saved value again before writing. Only strings are kept.

- [ ] **Step 4: Run** the test. Expected: PASS.

- [ ] **Step 5: Move the board's core** (`stylePieces`, `startChessground`, promotion, show, movable, arrow, orientation) from `board.ts` to `plainBoard.ts`. `createBoard` builds on `createPlainBoard` and appends its sticker to that element. `BoardView` and its behavior do not change.

- [ ] **Step 6: Run at the same time** `npx tsc --noEmit` and `npx playwright test e2e/lines.spec.ts e2e/analyze.spec.ts --project=chromium --project=phone`. Expected: PASS, with no change in these tests.

- [ ] **Step 7: Commit** `refactor: a plain board for lessons, and saved lesson progress`.

---

### Task 5: The lesson screen

**Files:**

- Create: `src/ui/openings/lessonPanel.ts`, `src/ui/openings/lessonView.ts`, `src/ui/openings/openingsPage.ts`, `src/ui/openings.css`
- Modify: `src/ui/header.ts`, `src/ui/app.ts`, `src/ui/analyze.css`, `e2e/support.ts`
- Test: `e2e/openings.spec.ts`

**Interfaces:**

- Consumes: Tasks 1 to 4; `playSound`, `soundOf`; `legalMoves`, `isCheck`; `showAnalysis(startFen)` in `app.ts`.
- Produces:

```ts
// header.ts
export type Page = 'home' | 'review' | 'analyze' | 'openings';
export interface HeaderHandlers { onHome(): void; onAnalyze(): void; onOpenings(): void }

// lessonView.ts
export const REPLY_MS = 700;      // before the other side answers
export const RETURN_MS = 1200;    // before a different move goes back
export interface LessonHandlers { onFinish(id: string): void; onNext(): void; onAnalyze(fen: string): void; onAll(): void }
export interface LessonView { readonly element: HTMLElement; show(course: Course, lesson: Lesson, hasNext: boolean): void; stop(): void }
export function createLessonView(handlers: LessonHandlers, analyst: LineAnalyst): LessonView;

// openingsPage.ts
export interface OpeningsPage { readonly element: HTMLElement; show(): void; stop(): void }   // show: always the cards
export function createOpeningsPage(deps: { courses: readonly Course[]; progress: LessonProgress; analyst: LineAnalyst; onAnalyze(fen: string): void }): OpeningsPage;
```

Until Task 6 the page shows a plain list: one button per lesson, named `{opening}: {lesson}`. Task 6 replaces it.

**The panel**, from top to bottom:

| Part | Text |
| --- | --- |
| Heading (`h2`) | `Italian Game · The main idea` |
| Count and bar | `Move 2 of 5`; the bar shows `played / moves.length` |
| Intro | Until the learner has played a move |
| The last two moves | `You: e4. {why}` and `Black: e5. {why}` (`White:` when the learner has Black) |
| The next move | `Now play Nf3.` and `{why}`; while the other side is to move: `Black answers…` or `White plays…` for the first move |
| A different move | `playOther`'s text, then `In this lesson the move is Nf3.`, and the verdict when it comes; it stays until the next move |
| At the end | Heading `The plan`, the list of `next`, and `Watch out: {watch}` |
| Buttons | `Play it for me`, `Back`, `Start again`; at the end `Next lesson`, `Open on the Analyze board`, `All openings`, `Back`, `Start again` |
| Credit | `Based on Wikibooks: {links} (changed), CC BY-SA 4.0`, or `Partly based on Wikibooks: …`. Each page is linked by the last part of its title, and the license is linked too |

- [ ] **Step 1: Make `e2e/support.ts` ready for more than one board**: `pointOf` uses `cg-board:visible` and `.cg-wrap.orientation-black:visible`. Add `lesson(page, name)`, which opens Openings and then the lesson.

- [ ] **Step 2: Write the failing tests** in `e2e/openings.spec.ts`:

```ts
test('the main idea can be played to its end', ...);
  // Openings, "Italian Game: The main idea"; one arrow; "Now play e4."; play e2 e4; "Black: e5." appears by itself and "Now play Nf3.";
  // both reasons stay; ... after d3: "The plan", no arrow, no "Play it for me"
test('a different move goes back and the arrow stays', ...);
  // engine held: play a2 a3; a comment starting "a3" at once; the pawn is on a2 again; one arrow; "Now play e4."
test('a mistake gets its verdict later, without a better move', ...);
  // after e4 e5: play f1 a6; then "It is a mistake." appears; the panel never contains "was better" or "best move"
test('another theory move is named', ...);                 // d2 d4: "That is theory too: Queen's Pawn Game."
test('the verdict is dropped when the learner goes on', ...);
  // engine held: f1 a6, wait for the return, play g1 f3, release; after Black's answer the panel has no "It is a"
test('a lesson works without the engine', ...);            // route **/engine/* aborted: a different move, then the whole lesson, no .error, no "Something went wrong"
test('leaving while an answer is on its way changes nothing', ...);
  // play e2 e4, click Analyze at once, wait 1 s: the FEN is the starting position; Openings again: the list
test('Back and Start again work at any moment', ...);
  // play e2 e4 and click Back before the answer: "Now play e4.", and after 1 s still so; at the end Back leads to "Now play d3."
test('a lesson can be finished with the keyboard only', ...);   // focus "Play it for me", press Enter until "The plan" shows; the focus is never lost to the page
test('the last position opens on the Analyze board', ...);      // the FEN field has the FEN after d3
test('the credit links to Wikibooks and the license', ...);
test('Openings is marked and leads back to the list', ...);     // aria-current on Openings only; a review is stopped when Openings is opened
```

- [ ] **Step 3: Run** `npx playwright test e2e/openings.spec.ts --project=chromium`. Expected: FAIL, there is no Openings button.

- [ ] **Step 4: Implement.**
  - `lessonView` keeps one state object (`lesson`, `played`, `other`, `isWaiting`) and one timer. Every change of state clears the timer first; `stop()` clears it and stops the check.
  - While waiting, no piece can be moved and "Play it for me" does nothing (`aria-disabled`, not `disabled`, so a keyboard keeps its place). "Back" and "Start again" always work.
  - The texts of the moves, the different move and the plan are in an `aria-live="polite"` region. Unchanged text is not written again.
  - The learner's side is at the bottom. Sounds: `soundOf(move)` for each move played, none for a piece that goes back.
  - On finish: `onFinish(lesson.id)` once per run.
  - `app.ts`: a second `createLineAnalyst` with the same evaluator, `goTo('openings')`, `leave()` also stops the openings page, and the header's `head` shows only on `review` and `analyze`. The page's boards are made when it is first shown.
  - The Analyze and Openings buttons share one class, `nav-button`, in place of `analyze`.

- [ ] **Step 5: Run** the same tests, then `npx tsc --noEmit`. Expected: PASS.

- [ ] **Step 6: Commit** `feat: play an opening lesson on the board`.

---

### Task 6: The cards and the opening view

**Files:**

- Create: `src/ui/openings/openingCards.ts`, `src/ui/openings/openingView.ts`, `src/ui/openings/miniBoard.ts`
- Modify: `src/ui/openings/openingsPage.ts`, `src/ui/openings.css`, `src/ui/app.ts` (footer), `e2e/support.ts` (`lesson`), `README.md`
- Test: `e2e/openings.spec.ts`

**Interfaces:**

- Consumes: `COURSES`, `LessonProgress`, `stylePieces`, `movesText` from `src/ui/review/format.ts`.
- Produces:

```ts
export function createMiniBoard(moves: readonly ParsedMove[], side: Color): HTMLElement;     // a still board, hidden from screen readers
export function openingCards(courses: readonly Course[], finished: ReadonlySet<string>, onOpen: (course: Course) => void): HTMLElement;
export function openingView(course: Course, finished: ReadonlySet<string>, on: { start(lesson: Lesson): void; all(): void }): HTMLElement;
```

- [ ] **Step 1: Write the failing tests** (add to `e2e/openings.spec.ts`):

```ts
test('the cards are grouped, and only groups with an opening show', ...);  // h2 "Openings", h3 "You play White", a card "Italian Game" with its idea and "4 lessons"
test('an opening shows its lessons with their moves', ...);
  // heading, idea, 4 lessons; "The main idea" is chosen (aria-pressed) with "1. e4 e5 2. Nf3 Nc6 3. Bc4"; choosing Evans Gambit changes the board; "All openings" goes back
test('a finished lesson is checked, counted and skipped', ...);
  // finish the main idea; "Next lesson" starts Giuoco Piano; Openings: "1 of 4 done"; the opening: a check with the name "finished" and Giuoco Piano is chosen; the same after a reload
test('the last lesson has no Next lesson', ...);
test('lessons work when the browser blocks storage', ...);                 // localStorage getter throws: finish a lesson, "1 of 4 done"
test('nothing is wider than the screen', ...);                             // cards, opening and lesson: scrollWidth <= clientWidth, at 360 px too
test('a new view starts at the top with its heading focused', ...);
```

- [ ] **Step 2: Run** `npx playwright test e2e/openings.spec.ts --project=chromium`. Expected: the new tests FAIL.

- [ ] **Step 3: Implement.** Groups: `You play White`, `You play Black against 1. e4`, `You play Black against 1. d4`. A card says `4 lessons`, or `1 of 4 done` once one is finished. Each view replaces the one before it. The look follows the mockup the owner approved: cards at least 150px wide in a grid, two on a phone; the opening view has the board left and the lessons right, below each other on a phone.

- [ ] **Step 4: Add the credit** to the page footer: `Opening lessons are based on Wikibooks (CC BY-SA 4.0), changed.` with links to `https://en.wikibooks.org/wiki/Chess_Opening_Theory` and `https://creativecommons.org/licenses/by-sa/4.0/`. Add an "Opening lessons" section to the README: what a lesson is, that theory decides, and how to add an opening (one file in `src/data/lessons/`, then `npm test` and `npm run check:lessons`).

- [ ] **Step 5: Run** the same tests and `npx tsc --noEmit`. Expected: PASS.

- [ ] **Step 6: Commit** `feat: the Openings page with its cards`.

---

### Task 7: Part 1 goes to the owner

- [ ] **Step 1: Run everything, the parts at the same time**: `npm test`, `npx tsc --noEmit`, `npm run check:lessons`; then `npx playwright test` in Chromium, Firefox, WebKit and phone. Expected: all pass.
- [ ] **Step 2: Look at the page** at 1440, 1024 and 390 px width, with screenshots of the cards, the opening, a lesson, a different move and the plan. Fix what looks wrong.
- [ ] **Step 3: Start the local site** (`npm run dev`) and give the owner the address and one list with all texts of the four lessons.
- [ ] **Step 4: Stop.** The owner plays and reads. Their changes are made, and the style they settle on holds for tasks 8 to 11.
- [ ] **Step 5: After the owner's yes: push to `main`.**

---

### Tasks 8 to 11: The other openings

The four tasks have the same steps. The lines, positions and shares are in section 3 of the design; the ideas are below. Theory moves stay as they are; a line may be shortened.

| Task | Files in `src/data/lessons/` | Lessons |
| --- | --- | --- |
| 8 | `queens-gambit.json` (Offer a side pawn to win the center.), `london-system.json` (One calm setup against almost everything.) | 4 + 3 |
| 9 | `scotch-game.json` (Open the center at once.), `ruy-lopez.json` (Press on the knight that protects e5.), `vienna-game.json` (Protect e4 first, then often push f4.) | 4 + 4 + 3 |
| 10 | `sicilian-defense.json` (Fight for d4 from the side.), `caro-kann-defense.json` (Solid, with a free bishop on c8.), `french-defense.json` (A strong pawn wall, then hit back in the center.) | 5 + 4 + 4 |
| 11 | `scandinavian-defense.json` (Attack the center on the first move.), `queens-gambit-declined.json` (Keep a pawn on d5 and stay solid.), `kings-indian-defense.json` (Let White have the center, then attack it.) | 3 + 3 + 4 |

Lesson ids are the names in the design in small letters with hyphens, such as `against-the-alapin`.

**Interfaces:** consumes the file format of Task 1, and the test table and checks of Task 2. Produces data only. If a lesson needs a change in code, that is a finding for the owner.

For each of the tasks 8, 9, 10 and 11:

- [ ] **Step 1: Add the openings to `POSITIONS`** in `tests/courses.test.ts`, with the positions of the design's first table. Run `npx vitest run tests/courses.test.ts`. Expected: FAIL.
- [ ] **Step 2: Read the Wikibooks pages** as in Task 2, step 3, and mark the moves that are in neither source.
- [ ] **Step 3: Write the files** in the style the owner settled on in Task 7. Four lessons get `"partly": true`: the Scotch Schmidt, the London against ...g6, 4. Bg5 in the Queen's Gambit Declined, and the King's Indian Fianchetto. An opening that gives something up says what, and what it gets: the center in the King's Indian, time in the Scandinavian, a pawn in the gambits.
- [ ] **Step 4: Run** `npx vitest run tests/courses.test.ts` and `npm run check:lessons`. Expected: PASS.
- [ ] **Step 5: Compare every text with the board**, as in Task 2, step 9.
- [ ] **Step 6: Commit** `feat: lessons for {openings}`.

After Task 9 (part 2, White) and again after Task 11 (part 3, Black):

- [ ] **Run everything** as in Task 7, step 1. After Task 11, `e2e/openings.spec.ts` also plays one lesson as Black to its end (Caro-Kann, the main idea: White's 1. e4 comes by itself, and Black is at the bottom) and expects 12 cards in three groups.
- [ ] **Give the owner** the local site and the list of the new texts, and stop.
- [ ] **After the owner's yes: push to `main`.**

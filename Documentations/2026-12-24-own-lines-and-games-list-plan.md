# Own Lines, Games List, Ratings by Type and Flip: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Players can flip the board easily, play their own lines with the engine and the coach following, pick a found game by its type, and be compared with the right rating for that type.

**Architecture:** Lines are an immutable list of moves with parents in `src/core/lines.ts`; the screen keeps one `Place` (a game ply, or a move in a line). A line is judged by the same `judgeMove` that `reviewGame` uses, so own moves and game moves share one standard. Game types come from the site and the TimeControl tag, and drive both the list and the rating conversion.

**Tech Stack:** TypeScript 7, chess.js 1.4.0, chessground 9.2.1, vitest 5, Playwright 1.66. No new dependency.

**Spec:** [2026-12-24-own-lines-and-games-list-design.md](2026-12-24-own-lines-and-games-list-design.md), approved by the owner on 2026-12-24.

## Global Constraints

- `src/core/` never imports from `src/ui/` and never uses `window` or `document`.
- Files under 400 lines, functions under 50. No mutation of shared data: return new arrays, maps and objects.
- English only. Static site, all analysis in the browser, no new outside services.
- `REVIEW_VERSION` stays 3. Saved reviews open without a new analysis.
- Trying a move never changes the game's marks, accuracy, move counts, mistakes list, graph points or PGN field.
- The coach never says something untrue. A converted rating is never shown as the player's rating.
- Text is added as text nodes through `el()`; never `innerHTML`.
- TDD: write the test, see it fail, then write the code.
- Unit tests run from PowerShell with an uppercase drive: `Set-Location C:\Users\mert_\source\BodurFish; npx vitest run tests/<file>.test.ts`. The whole suite, as two commands at the same time: `npx vitest run --exclude tests/review.test.ts` and `npx vitest run tests/review.test.ts`.
- Type check: `npx tsc --noEmit`.
- End-to-end: `npx playwright test e2e/review.spec.ts --project=chromium -g "<title>"`. It builds the site and uses port 4173, so only one run at a time. During a task run the files the task touches in Chromium; all four browsers run after the last task.
- Commits: conventional prefix, ending with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`. Never push.

## Review Focus

1. **Fast play:** three own moves in a second. The board never waits, the evaluation shown always belongs to the position on the board, and the skipped moves still get their marks. Tasks 7 and 9.
2. **Ratings arriving while the player is in a line:** the line's comment, arrow and position stay. Task 9.
3. **Leaving the review, or opening another one, during a line's analysis:** nothing from the old line shows up, and the search stops. Task 9.
4. **Files without a usable time control or player name:** no crash; the game is under "Other", and the rating conversion is today's. Tasks 2, 3 and 4.
5. **Lines at the edges:** from the starting position, after the last move, after a checkmate, promotion, castling and en passant. Tasks 5, 8 and 9.

---

### Task 1: Flip where players look for it

**Files:**
- Modify: `src/ui/review/board.ts`, `src/ui/review/controls.ts`, `src/ui/review/gameView.ts`, `src/ui/style.css`
- Test: `e2e/review.spec.ts`

**Interfaces:**
- Produces: `BoardView.setOrientation(color: 'white' | 'black'): void`, used instead of `flip()` by callers. `BoardView.orientation()` stays. `iconButton(name, path, onClick, text?)` exported from `controls.ts`; `text` is shown beside the icon. `createControls(onStep)` has no `onFlip` any more.

- [ ] **Step 1: Write the failing tests** in `e2e/review.spec.ts`

```ts
test('Flip is in the name row above the board', async ({ page }) => {
  await review(page, SHORT);
  await expect(moves(page)).toHaveCount(4);
  const flip = page.getByRole('region', { name: 'Board' }).getByRole('button', { name: 'Flip board' });
  await expect(flip).toHaveText('Flip');
  await expect(page.locator('.controls').getByRole('button', { name: 'Flip board' })).toHaveCount(0);
  const [button, frame] = [(await flip.boundingBox())!, (await page.locator('.board-frame').boundingBox())!];
  expect(button.y + button.height).toBeLessThanOrEqual(frame.y);
});

test('the board starts from the side of the player and follows Change side', async ({ page }) => {
  await review(page, SHORT);
  await expect(moves(page)).toHaveCount(4);
  await expect(playerNames(page)).toHaveText(['Bob', 'Ann']);          // side not known yet: White at the bottom
  await answerSide(page, 'Bob');
  await expect(playerNames(page)).toHaveText(['Ann', 'Bob (You)']);
  await changeSide(page).click();
  await answerSide(page, 'Neither');
  await expect(playerNames(page)).toHaveText(['Bob', 'Ann']);
});

test('a flip by hand stays while stepping, and a reopened review starts from the side of the player', async ({ page }) => {
  await review(page, SHORT);
  await expect(moves(page)).toHaveCount(4);
  await answerSide(page, 'Bob');
  await page.getByRole('button', { name: 'Flip board' }).click();
  await page.keyboard.press('ArrowRight');
  await expect(playerNames(page)).toHaveText(['Bob (You)', 'Ann']);
  await page.getByRole('button', { name: 'New game' }).click();
  await page.locator('.reviews li').first().getByRole('button', { name: 'Open' }).click();
  await expect(playerNames(page)).toHaveText(['Ann', 'Bob (You)']);
});
```

- [ ] **Step 2: Run them in Chromium.** Expected: all three FAIL (no button in the Board region; names not turned).
- [ ] **Step 3: Implement.** The button sits at the right end of the row above the board and stays there when the names swap. `setOrientation` does nothing when the board is already turned that way. A review opens with Black at the bottom only when `you === 'b'`; answering the side question turns the board to that side, and Neither turns it to White. New badges or ratings must not turn it. `.controls` becomes a grid of 5.
- [ ] **Step 4: Run the whole `e2e/review.spec.ts` in Chromium and the phone project.** Expected: PASS, including "the review header is one row, and the step buttons need no scrolling" and "Flip board swaps the players and turns the evaluation bar over". Correct an older test only where it expects White at the bottom for a player who had Black.
- [ ] **Step 5: Commit** `feat: flip sits above the board, and the board starts from your side`

### Task 2: Game types and the right conversion

**Files:**
- Create: `src/core/gameTypes.ts`, `tests/gameTypes.test.ts`
- Modify: `src/core/ratingScale.ts`, `src/core/playerRating.ts`, `src/core/types.ts`, `src/core/pgn.ts`, `src/core/gameSources.ts` (only where `Site` is declared), `src/ui/ratingForm.ts`
- Test: `tests/ratingScale.test.ts`, `tests/playerRating.test.ts`, `tests/pgn.test.ts`

**Interfaces:**
- Produces, in `gameTypes.ts`:

```ts
export type Site = 'lichess' | 'chesscom';            // moved here; gameSources re-exports it
export type GameType = 'ultraBullet' | 'bullet' | 'blitz' | 'rapid' | 'classical' | 'correspondence' | 'daily';
export const TYPE_NAMES: Record<GameType, string>;    // UltraBullet, Bullet, Blitz, Rapid, Classical, Correspondence, Daily
export const SITE_TYPES: Record<Site, readonly GameType[]>;   // in the order of the list, fastest first
export function siteOf(siteTag: string | undefined): Site | null;
export function gameType(site: Site, timeControl: string | undefined): GameType | null;
export function timeText(timeControl: string | undefined): string | null;
```

- `ParsedGame` and `GameSummary` gain `timeControl?: string`; `GameSummary` also gains `site?: string`, `whiteElo?: number`, `blackElo?: number`. Each is present only when the tag has a usable value; a `TimeControl` of `?` or an empty one is left out, and `-` is kept.
- In `ratingScale.ts`: `export type Scale = 'fide' | 'lichessBullet' | 'lichessBlitz' | 'lichessRapid' | 'lichessClassical' | 'chesscomBullet' | 'chesscomBlitz' | 'chesscomRapid'`, `toLichessBlitz(scale: Scale, rating: number): number`, `scaleOf(site: Site, type: GameType | null): Scale`. The old scale name `'chesscom'` becomes `'chesscomBlitz'`.

- [ ] **Step 1: Write the failing tests**

```ts
// tests/gameTypes.test.ts
test.each([
  ['lichess', '15+0', 'ultraBullet'], ['lichess', '60+0', 'bullet'], ['lichess', '120+1', 'bullet'],
  ['lichess', '180+0', 'blitz'], ['lichess', '300+3', 'blitz'], ['lichess', '480+0', 'rapid'],
  ['lichess', '900+10', 'rapid'], ['lichess', '1500+0', 'classical'], ['lichess', '-', 'correspondence'],
  ['chesscom', '60', 'bullet'], ['chesscom', '120+1', 'bullet'], ['chesscom', '180', 'blitz'], ['chesscom', '300+5', 'blitz'],
  ['chesscom', '600', 'rapid'], ['chesscom', '900+10', 'rapid'], ['chesscom', '3600', 'rapid'], ['chesscom', '1/86400', 'daily'],
  ['lichess', undefined, null], ['chesscom', '?', null], ['chesscom', '-', null], ['lichess', '40/7200:3600', null],
] as const)('%s %s is %s', (site, tc, type) => expect(gameType(site, tc)).toBe(type));

test.each([
  ['180+0', '3+0'], ['180', '3+0'], ['900+10', '15+10'], ['90+1', '1½+1'], ['30+0', '½+0'], ['15+0', '¼+0'], ['45+0', '¾+0'],
  ['20+0', '20s+0'], ['1/86400', '1 day'], ['1/259200', '3 days'], ['-', null], [undefined, null], ['40/7200:3600', null],
] as const)('%s is written %s', (tc, text) => expect(timeText(tc)).toBe(text));

test.each([['https://lichess.org/abc', 'lichess'], ['Chess.com', 'chesscom'], ['Some club', null], [undefined, null]] as const)(
  'the Site tag %s is %s', (tag, site) => expect(siteOf(tag)).toBe(site));
```

```ts
// tests/ratingScale.test.ts, beside the FIDE and Chess.com blitz cases (with the new scale name)
test.each([
  ['chesscomRapid', 1085, 1290], ['chesscomRapid', 1995, 2080], ['chesscomBullet', 1900, 2080],
  ['lichessBullet', 2135, 2080], ['lichessRapid', 1740, 1555], ['lichessClassical', 1770, 1555], ['lichessBlitz', 1777, 1777],
] as const)('%s %i converts to %i', (scale, rating, expected) => expect(toLichessBlitz(scale, rating)).toBe(expected));
test.each([
  ['lichess', 'ultraBullet', 'lichessBullet'], ['lichess', 'correspondence', 'lichessClassical'], ['chesscom', 'daily', 'chesscomRapid'],
  ['lichess', null, 'lichessBlitz'], ['chesscom', null, 'chesscomBlitz'],
] as const)('%s %s uses %s', (site, type, scale) => expect(scaleOf(site, type)).toBe(scale));

// tests/playerRating.test.ts: the older cases keep their numbers, because a game without a time control counts as blitz
test('the game type decides the conversion', () => {
  const g = { ...game('Chess.com'), whiteElo: 1085, timeControl: '600' };
  expect(playerRating(g, 'w', null)).toBe(1290);
  expect(playerRating({ ...game('https://lichess.org/x'), whiteElo: 1740, timeControl: '900+10' }, 'w', null)).toBe(1555);
});

// tests/pgn.test.ts
test('the time control is kept, and an unknown one is left out', () => {
  expect(parseGame('[TimeControl "180+2"]\n\n1. e4 *').timeControl).toBe('180+2');
  expect('timeControl' in parseGame('[TimeControl "?"]\n\n1. e4 *')).toBe(false);
  expect(listGames('[Site "Chess.com"]\n[WhiteElo "1200"]\n[BlackElo "?"]\n[TimeControl "600"]\n\n1. e4 *')[0])
    .toMatchObject({ site: 'Chess.com', whiteElo: 1200, timeControl: '600' });
});
```

- [ ] **Step 2: Run them.** Expected: FAIL (module and names missing).
- [ ] **Step 3: Implement.**
  - Limits, on starting seconds plus 40 times the increment. Lichess: under 30 UltraBullet, under 180 Bullet, under 480 Blitz, under 1500 Rapid, then Classical; `-` Correspondence. Chess.com: under 180 Bullet, under 600 Blitz, then Rapid; `1/seconds` Daily.
  - One table in `ratingScale.ts` replaces the Chess.com blitz pairs; the FIDE pairs stay. Source: [ChessGoals](https://chessgoals.com/rating-comparison/), read 2026-12-24. Each row, in this column order: Chess.com blitz, Chess.com bullet, Chess.com rapid, Lichess blitz, Lichess bullet, Lichess rapid, Lichess classical.

```
500 550 815 1090 1060 1290 1505      | 1600 1485 1730 1820 1815 1960 1945
600 615 905 1160 1120 1360 1540      | 1650 1540 1765 1850 1855 1990 1970
700 685 995 1225 1180 1425 1575      | 1700 1590 1800 1885 1890 2015 1990
800 760 1085 1290 1240 1490 1610     | 1750 1640 1835 1915 1930 2040 2015
900 840 1170 1360 1305 1555 1650     | 1800 1690 1870 1950 1970 2065 2035
1000 920 1255 1425 1375 1615 1690    | 1850 1745 1900 1980 2010 2090 2055
1100 1010 1340 1490 1445 1680 1730   | 1900 1795 1935 2015 2050 2115 2080
1150 1055 1380 1525 1480 1710 1750   | 1950 1850 1965 2045 2095 2140 2100
1200 1100 1420 1555 1515 1740 1770   | 2000 1900 1995 2080 2135 2165 2120
1250 1145 1460 1590 1550 1765 1795   | 2100 2005 2055 2145 2215 2215 2165
1300 1195 1500 1620 1585 1795 1815   | 2200 2110 2110 2210 2300 2260 2205
1350 1240 1540 1655 1625 1825 1835   | 2300 2215 2165 2275 2380 2310 2245
1400 1290 1580 1685 1660 1850 1860   | 2400 2320 2215 2340 2465 2355 2280
1450 1340 1620 1720 1700 1880 1880   | 2500 2425 2260 2410 2550 2400 2320
1500 1385 1655 1755 1735 1905 1900   | 2600 2530 2300 2475 2635 2445 2350
1550 1435 1690 1785 1775 1935 1925   | 2700 2630 2340 2540 2715 2490 2385
2800 2725 2375 2610 2800 2530 2415   | 2900 2825 2405 2675 2885 2575 2440
3000 2915 2430 2745 2970 2615 2465
```

  - The interpolation and the rule outside the anchors stay. `lichessBlitz` returns the rating itself, inside the allowed range.
  - `playerRating`: a Lichess rating must itself be valid before it is converted (100 still falls back to the saved one); a Chess.com rating is converted first, as today.
- [ ] **Step 4: Run the unit suite and the type check.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: convert a rating by its site and game type`

### Task 3: The last 50 games, the ratings and the groups

**Files:**
- Create: `src/core/gameGroups.ts`, `tests/gameGroups.test.ts`
- Modify: `src/core/gameSources.ts`
- Test: `tests/gameSources.test.ts`

**Interfaces:**
- Consumes: Task 2's `Site`, `GameType`, `SITE_TYPES`, `gameType`, `timeText`, and the new `GameSummary` fields.
- Produces:

```ts
// gameSources.ts
export type PlayerRatings = Partial<Record<GameType, number>>;
export function playerRatings(site: Site, player: string, fetchFn?: typeof fetch): Promise<PlayerRatings>;
// recentGames: same signature, now up to 50 games and 12 Chess.com months

// gameGroups.ts
export interface FoundGame {
  summary: GameSummary;
  color: Color | null;                          // the player's side; null when neither name matches
  opponent: string;                             // "White vs Black" when color is null
  opponentElo: number | null;
  outcome: 'Won' | 'Lost' | 'Draw' | null;      // null when unfinished or color is null
  time: string | null;
}
export interface GameGroup { type: GameType | null; games: FoundGame[] }    // newest first, as downloaded
export function groupGames(games: readonly GameSummary[], site: Site, player: string): GameGroup[];
export function nextCount(shown: number, total: number): number;            // 0 → 10 → 25 → 50, never above total
export function dayText(date: string, today: Date): string;                 // "Dec 23"; "Dec 23, 2025" in another year; '' when unknown
```

- [ ] **Step 1: Write the failing tests**

```ts
// tests/gameGroups.test.ts
const g = (white: string, black: string, result: string, timeControl?: string, extra = {}): GameSummary =>
  ({ white, black, result, date: '2026.12.23', pgn: '', ...(timeControl && { timeControl }), ...extra });

test('games are grouped by type, fastest first, and keep their order', () => {
  const groups = groupGames([g('Me', 'A', '1-0', '900+10'), g('B', 'me', '1-0', '60+0'), g('ME', 'C', '1/2-1/2', '120+1')], 'lichess', ' me ');
  expect(groups.map(x => x.type)).toEqual(['bullet', 'rapid']);
  expect(groups[0].games.map(x => [x.opponent, x.color, x.outcome, x.time])).toEqual([['B', 'b', 'Lost', '1+0'], ['C', 'w', 'Draw', '2+1']]);
});
test('a game without a time control goes last, as its own group', () => {
  expect(groupGames([g('me', 'A', '*'), g('me', 'B', '0-1', '60')], 'chesscom', 'me').map(x => x.type)).toEqual(['bullet', null]);
});
test('the opponent rating is the other side, and an unfinished game has no outcome', () => {
  const [group] = groupGames([g('A', 'me', '*', '60', { whiteElo: 1500, blackElo: 1400 })], 'chesscom', 'me');
  expect(group.games[0]).toMatchObject({ opponentElo: 1500, outcome: null });
});
test('a game where neither name matches shows both names', () => {
  expect(groupGames([g('A', 'B', '1-0', '60')], 'lichess', 'old name')[0].games[0])
    .toMatchObject({ color: null, opponent: 'A vs B', opponentElo: null, outcome: null });
});
test.each([[0, 60, 10], [10, 60, 25], [25, 60, 50], [0, 7, 7], [10, 18, 18], [25, 30, 30]])(
  'after %i of %i, %i are shown', (shown, total, next) => expect(nextCount(shown, total)).toBe(next));
test.each([['2026.12.23', 'Dec 23'], ['2025.01.02', 'Jan 2, 2025'], ['1858.??.??', ''], ['', '']])(
  '%s is written "%s"', (date, text) => expect(dayText(date, new Date(2026, 11, 24))).toBe(text));
```

  In `tests/gameSources.test.ts`: change the older limits (URL `max=50`; Chess.com stops once 50 games are found; 14 monthly files read only the newest 12), and add:

```ts
test('playerRatings reads every type with games on lichess', async () => {
  const fetchFn = fakeFetch({ [LICHESS_USER]: () => json({ perfs: {
    bullet: { rating: 2000, games: 40 }, rapid: { rating: 1200, games: 3 }, classical: { rating: 1500, games: 0 }, atomic: { rating: 1900, games: 9 } } }) });
  expect(await playerRatings('lichess', ' DrNykterstein ', fetchFn as typeof fetch)).toEqual({ bullet: 2000, rapid: 1200 });
});
test('playerRatings reads every type on chess.com', async () => {
  const fetchFn = fakeFetch({ [CHESSCOM_STATS]: () => json({ chess_bullet: { last: { rating: 2000 } }, chess_daily: { last: { rating: 1310 } },
    chess_rapid: {}, chess960_daily: { last: { rating: 900 } }, fide: 0 }) });
  expect(await playerRatings('chesscom', 'Erik', fetchFn as typeof fetch)).toEqual({ bullet: 2000, daily: 1310 });
});
```

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** `blitzRating` keeps its behavior and messages but reads its number through `playerRatings`. Requests to one site stay one after another. The Chess.com base name is `chess_<type>`, the value `last.rating`; Lichess is `perfs.<type>`, only with `games > 0`.
- [ ] **Step 4: Run the unit suite and the type check.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: find the last 50 games and group them by type`

### Task 4: The games list on screen

**Files:**
- Create: `src/ui/gameGroupList.ts`, `e2e/games.spec.ts`
- Modify: `src/ui/loadScreen.ts`, `src/ui/app.ts`, `src/ui/ratingForm.ts` (its explaining sentence), `src/ui/style.css`, `README.md`
- Test: `e2e/games.spec.ts`, `e2e/rating.spec.ts`, `e2e/review.spec.ts`

**Interfaces:**
- Consumes: `groupGames`, `nextCount`, `dayText`, `playerRatings`, `TYPE_NAMES`.
- Produces: `createGameGroupList(onPick: (game: GameSummary) => void)` with `element`, `show(groups: readonly GameGroup[]): void`, `setRatings(ratings: PlayerRatings): void`. `LoadScreen` gains `showFound(groups)` and `showFoundRatings(ratings)`; `showGames` stays for PGN files with several games.

- [ ] **Step 1: Write the failing tests** in `e2e/games.spec.ts`. Mock both sites with `page.route`, as `e2e/rating.spec.ts` does. The Lichess mock returns 27 bullet, 12 blitz and 1 rapid game for `magnus`, and ratings bullet 2000 and blitz 1740.

  - `found games are bars by type with the rating of that type`: bars, in order, contain `Bullet` `2000` `27 games`, `Blitz` `1740` `12 games`, `Rapid` `1 game`, all with `aria-expanded="false"`; no game is visible.
  - `a bar opens to 10 games, then 25, then all`: click Bullet, 10 rows; `Load more` 25; `Load more` 27, and the button is gone. Click the bar again: closed. Blitz can be open at the same time.
  - `a game shows its time control, opponent, color, result and day`: the first bullet row contains `1+0`, the opponent's name and rating, `White`, `Won` and the day.
  - `picking a found game reviews it from the side of the player`.
  - `ratings that cannot be loaded leave the bars`: the ratings request answers 500; the bars show, without a number and without an error message.
  - `chess.com games show Daily`: one `1/86400` game under `Daily`, with `1 day`.
  - `a second search replaces the first`: other games, other ratings, all bars closed.

- [ ] **Step 2: Run them in Chromium.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Each bar is a `button` with `aria-expanded` and `aria-controls`, inside a list. The group without a type is called `Other` and has no rating.
  - A game is a `button` whose accessible name says the time control, opponent, color, result and day in words. Won, Lost and Draw are words, not only colors.
  - Closing a bar and opening it again shows 10 games. Focus moves to the first new game after `Load more`.
  - The bars show as soon as the games arrive; the ratings are asked for next and filled in. A failed ratings request is silent.
  - The line on the start page reads `Rating for other games: 1700 · Change`, or `not set · Set`. The sentence in the form says the rating is used for games from other sites and for games without a rating in the file.
  - Colors and shapes as the current screens; the list fits a 390px phone without sideways scrolling.
- [ ] **Step 4: Update the older tests** that read `Your rating:` or click `/magnus vs Bob/` and `/Cat vs magnus/`, without weakening what they check. Then run all three e2e files in Chromium and the phone project, the unit suite and the type check. Expected: PASS.
- [ ] **Step 5: Update `README.md`** where it describes finding games and the rating.
- [ ] **Step 6: Commit** `feat: found games are grouped by type with your rating`

### Task 5: Lines in memory

**Files:**
- Create: `src/core/lines.ts`, `tests/lines.test.ts`

**Interfaces:**
- Produces:

```ts
export interface LineMove {
  id: number;                 // 1, 2, 3 … in the order played
  from: number;               // game moves played before the line starts
  parent: number | null;      // the line move before it; null when it follows the game
  move: ParsedMove;           // ply counts on from the game
}
export type Lines = readonly LineMove[];
/** What is on the board: the game after `ply` moves, or the line move `line`, whose `from` is `ply`. */
export interface Place { readonly ply: number; readonly line: number | null }
export type Step = 'first' | 'previous' | 'next' | 'last';
export interface LineBlock { depth: number; ids: number[] }

export function fenAt(game: ParsedGame, lines: Lines, place: Place): string;
export function playAt(game: ParsedGame, lines: Lines, place: Place, uci: string): { lines: Lines; place: Place } | null;
export function stepFrom(game: ParsedGame, lines: Lines, place: Place, step: Step): Place;
export function pathTo(lines: Lines, id: number): LineMove[];          // from the start of the line to `id`
export function lineBlocks(lines: Lines, from: number): LineBlock[];
export function legalMoves(fen: string): Map<Square, Square[]>;        // empty when the game is over there
export function isPromotion(fen: string, from: Square, to: Square): boolean;
```

- [ ] **Step 1: Write the failing tests**, on `parseGame('1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. d3 Bc5 *')`:

  - Playing the game's own next move steps to it, with the same `lines` object: `playAt(game, [], {ply: 6, line: null}, 'd2d3')` gives `{ lines: [], place: { ply: 7, line: null } }`.
  - `f3g5` from ply 6 gives one line move: id 1, from 6, parent null, `move.san` `Ng5`, `move.ply` 7, and place `{ ply: 6, line: 1 }`. The old `lines` array is unchanged.
  - Then `d7d5` gives id 2, parent 1, ply 8. Playing `f3g5` again from ply 6 gives no new move and place line 1.
  - An illegal move and a move of the wrong side give null.
  - From the start position (`ply: 0`), and after the last move (`ply: 8`), a move starts a line.
  - Steps in the line Ng5 d5 exd5 (ids 1, 2, 3): `previous` from 1 is `{ply: 6, line: null}`; `next` from 1 is 2; `last` from 1 is 3; `next` from 3 stays; `first` is `{ply: 0, line: null}`. In the game the steps stop at 0 and 8.
  - `next` and `last` follow the first move played at a branch.
  - `lineBlocks` for Ng5 d5 exd5 Na5 (1–4), then Nxd5 (5) after exd5, then O-O (6) and Nxe4 (7) from ply 6: `[{depth: 0, ids: [1,2,3,4]}, {depth: 1, ids: [5]}, {depth: 0, ids: [6,7]}]`. Another `from` gives `[]`.
  - `legalMoves` has 20 moves from the start; is empty after checkmate, after stalemate and with two bare kings. Castling is listed as the king's move `e1` to `g1`.
  - `isPromotion('8/P6k/8/8/8/8/8/K7 w - - 0 1', 'a7', 'a8')` is true, and a king move to the last rank is false. Playing `a7a8q` works through `playAt`'s rules for promotion, and castling and en passant give the right `fenAfter` and `captured`.

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement**, with chess.js through `tryMove` from `src/core/board.ts`.
- [ ] **Step 4: Run them and the type check.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: keep your own lines beside the game`

### Task 6: Judging a line like the game

**Files:**
- Create: `src/core/lineReview.ts`, `tests/lineReview.test.ts`
- Modify: `src/core/review.ts`, `src/core/explain.ts`, `src/core/coach.ts`
- Test: `tests/review.test.ts` (unchanged and still passing), `tests/explain.test.ts`, `tests/coach.test.ts`

**Interfaces:**
- Consumes: Task 5's `Lines`, `Place`, `fenAt`, `pathTo`.
- Produces:

```ts
// review.ts (Scored is now exported)
export function scoreFrom(fen: string, ev: PositionEval): Scored;
export function finishedScore(fen: string): Scored | null;             // checkmate or no legal move; else null
export function judgeMove(move: ParsedMove, prev: ReviewedMove | undefined, before: Scored, after: Scored, inBook: boolean): ReviewedMove;

// explain.ts: explainGame is built on it
export function explainAt(review: GameReview, index: number): Explanation;

// coach.ts
export function coachMoveAt(review: GameReview, index: number, explanation: Explanation, you: Color | null): Coach;   // no badge

// lineReview.ts
export type Judged = ReadonlyMap<number, ReviewedMove>;                // by line move id
export type Positions = ReadonlyMap<string, Scored>;                   // by FEN
export function resultAt(fen: string): string;                         // 1-0, 0-1, 1/2-1/2, or * while it goes on
export function scoredAt(fen: string, positions: Positions): Scored | null;    // finished positions need no engine
export function neededFens(review: GameReview, lines: Lines, place: Place, positions: Positions): string[];
export function judgeLines(review: GameReview, lines: Lines, positions: Positions, judged: Judged): Judged;
export function lineReview(review: GameReview, lines: Lines, judged: Judged, id: number): GameReview | null;
```

- [ ] **Step 1: Write the failing tests.** Use made-up `PositionEval`s; no engine.

  - `judgeMove` gives what `reviewGame` gives: review a short game with a fake evaluator, then rebuild each move with `judgeMove` and compare with `toEqual`.
  - `explainAt(review, i)` equals `explainGame(review)[i]` for every move of `tests/fixtures/opera.pgn`, reviewed with a fake evaluator.
  - `neededFens`: with the board on line move 3 of a line of 3 and nothing known, the first is the position after move 3, then the others back to the position the line starts from, no FEN twice. Known and finished positions are left out. On a game position only the positions that unjudged line moves still need are listed. Without lines it is `[]`.
  - `judgeLines` judges a move once the positions before and after it are known and the move before it is judged; adds nothing otherwise; returns the same map when nothing is new; a move that mates is judged without an engine result for the position after it.
  - A recapture that starts a line right after a capture in the game is seen as a recapture. A line that leaves the book is not Book again later, even on a book position.
  - `lineReview(…, id)` has the game's moves before `from` as they are, then the judged line moves up to `id`; its `game.id` differs from the game's and between lines; its result is `resultAt` the last position; it is null while a move on the path is not judged. The review passed in is not changed.
  - `coachMoveAt` gives the same words each time it is asked, and its tag looks like `4. Ng5: best`.

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** `reviewGame` and `judgeLines` both call `judgeMove`; no second copy of the rules. `inBook` for a line move: every position after a move from the start of the game up to it is a book position. `beforeOpponentMove` is `1 - prev.before`.
- [ ] **Step 4: Run the whole unit suite, both parts, and the type check.** Expected: PASS, with `tests/review.test.ts` unchanged.
- [ ] **Step 5: Commit** `feat: judge your own moves by the rules of the game review`

### Task 7: The engine follows

**Files:**
- Create: `src/engine/lineAnalyst.ts`, `tests/lineAnalyst.test.ts`
- Modify: `src/engine/engineClient.ts`, `src/core/review.ts` (`Evaluator`, `evaluateCached`)
- Test: `tests/engineClient.test.ts`

**Interfaces:**
- Produces:

```ts
// Evaluator.evaluate and EngineClient.evaluate, and evaluateCached, take one more optional argument at the end:
//   onProgress?: (ev: PositionEval) => void    called for each complete info line of the best move while searching; not for a cached result

// lineAnalyst.ts
export type Evaluate = (fen: string, signal: AbortSignal, onProgress: (ev: PositionEval) => void) => Promise<PositionEval>;
export interface AnalystEvents {
  onProgress(fen: string, ev: PositionEval): void;
  onDone(fen: string, ev: PositionEval): void;
  onError(e: unknown): void;
}
export interface LineAnalyst {
  /** Analyzes these positions, the first one first. Replaces the earlier list; an empty list stops. */
  want(fens: readonly string[]): void;
  /** Resolves once nothing is wanted. */
  idle(): Promise<void>;
  listen(events: AnalystEvents): void;
}
export function createLineAnalyst(evaluate: Evaluate): LineAnalyst;
```

- [ ] **Step 1: Write the failing tests** with a fake `evaluate` whose promises the test resolves.

  - Positions are analyzed one at a time, in order; `onDone` comes for each.
  - `want` with another first position aborts the running search at once and starts the new one; the aborted one gives no `onDone`, no `onProgress` and no `onError`, and runs later when it is still in the list.
  - `want` with the running position still first does not restart it.
  - `want([])` aborts, and nothing is reported afterwards, even when the search answers late.
  - `idle()` resolves at once when nothing is wanted, and otherwise only after the last one is done or the list is emptied.
  - A failed search calls `onError` once, clears the list and resolves `idle()`; the next `want` tries again.
  - `want` called from inside `onDone` works.
  - `EngineClient`: with the fake port, `onProgress` gets the two info lines' evaluations in order before the promise resolves, and lines marked lowerbound or upperbound give none. `evaluateCached` with a cached position does not call `onProgress`.

- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.** `ENGINE_NODES` and the UCI commands stay as they are, so results stay comparable and cached ones stay valid.
- [ ] **Step 4: Run the unit suite and the type check.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: analyze the position on the board first`

### Task 8: Playing moves on the board

**Files:**
- Create: `src/ui/review/promotion.ts`, `e2e/lines.spec.ts`
- Modify: `src/ui/review/board.ts`, `src/ui/review/controls.ts`, `src/ui/review/gameView.ts`, `src/ui/review/moveList.ts`, `src/ui/review/engineCard.ts`, `src/ui/review/sounds.ts`, `src/ui/style.css`
- Test: `e2e/lines.spec.ts`, `tests/sounds.test.ts`

**Interfaces:**
- Consumes: everything in Task 5.
- Produces:
  - `gameView` keeps `place: Place` and `lines: Lines` in place of `ply`; new lines and places are new objects. `controls.ts` uses `Step` from `src/core/lines.ts`; `createControls(...).update(isStart: boolean, isEnd: boolean)`.
  - `BoardView.setMovable(moves: Map<Square, Square[]>, color: 'white' | 'black'): void`, and `createBoard({ onMove })` with `onMove(uci: string)`, called after a promotion choice when there is one.
  - `EngineCard.show(view: EvalView)` with `interface EvalView { fen: string; score: Score | null; line: readonly string[]; result: string; you: Color | null; isWaiting: boolean }`. `isWaiting` shows `…`, `Thinking…` and an empty line. Task 9 fills it for lines.
  - `MoveList.setLines(lines: Lines, judged: ReadonlyMap<number, ReviewedMove>): void`, and `select(place: Place)`; `createMoveList({ onPick, onPickLine })`. Line moves are buttons with `data-line`, never `data-ply`.
  - `soundOf(move: ParsedMove): Sound`; `soundFor` uses it.

- [ ] **Step 1: Write the failing tests** in `e2e/lines.spec.ts`. Helper: `play(page, 'g1', 'f3')` clicks the two squares, computed from the box of `cg-board` and the side at the bottom. Game: `1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. d3 Bc5`.

  - `a move of your own starts a line`: at ply 6, Ng5 puts the knight on g5, shows `4. Ng5` in the move list below `d3` and above `Bc5`, selects it, and `Back to game` shows.
  - `a piece can be dragged`: the same with the mouse.
  - `playing the move of the game follows the game`: at ply 6, d3 selects ply 7 and adds no line.
  - `lines can branch`: Ng5 d5 exd5 Na5, back twice, Nxd5: the second is indented under the first; both stay after stepping through the game.
  - `the step buttons and keys follow the line`: previous goes back through the line to ply 6; next from the game's ply 6 goes to the game's ply 7; End in a line goes to its last move; Home to the start.
  - `Back to game returns to the move the line started from`.
  - `a promotion asks for the piece`: choosing Knight gives a knight; Escape, or a click outside, puts the pawn back and adds nothing. The first choice has the focus, and the four are buttons named Queen, Rook, Bishop and Knight.
  - `you can play on after the last move, but not after checkmate`.
  - `you can play from the starting position, and for Black with the board flipped`.
  - `the game stays the same`: after a line, `[data-ply]` count, the summary counts, the accuracy texts, the graph's shape and the PGN field equal those from before; the FEN field shows the line's position.
  - `lines are gone after opening the review again`.
  - `lines do not move the step buttons`: at 1440 × 1008, with three lines of six moves.

- [ ] **Step 2: Run them in Chromium.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - First the changes that alter no behavior (`Step`, `EvalView`, `Place`), with `e2e/review.spec.ts` still green; then the new behavior.
  - The board is movable for the side to move, legal moves only, with dots on the squares a chosen piece can go to. No premoves, and no drawing by the player.
  - The move list puts the blocks of `lineBlocks(lines, from)` right after game move `from + 1`, or at the end when the game has no such move. Below a White move, the row is split and Black's move follows in its own row as `4 … Bc5`. The first move of a block shows its number (`4. Ng5`, `5… Nxd5`), and so does each later White move.
  - `Back to game` is at the right of the "Moves" heading, whose row keeps one height with and without it.
  - In a line, the graph and the coach show the game move where the line starts, and the evaluation shows `isWaiting`. Task 9 replaces that.
  - Playing a move makes its sound.
  - On a phone, a swipe that starts on an empty square still scrolls the page.
- [ ] **Step 4: Run `e2e/lines.spec.ts` and `e2e/review.spec.ts` in Chromium and the phone project, the unit suite and the type check.** Expected: PASS.
- [ ] **Step 5: Commit** `feat: play your own moves in a review`

### Task 9: Engine and coach on your own moves

**Files:**
- Create: `src/ui/review/lineEngine.ts`
- Modify: `src/ui/review/gameView.ts`, `src/ui/review/coachCard.ts`, `src/ui/review/moveList.ts`, `src/ui/reviewScreen.ts`, `src/ui/app.ts`, `src/ui/style.css`, `README.md`
- Test: `e2e/lines.spec.ts`

**Interfaces:**
- Consumes: Tasks 5 to 8.
- Produces:
  - `lineEngine.ts` holds what is known about the lines of the review on screen: the positions, the live evaluation, `judged`, and the last error. It calls `neededFens`, `judgeLines` and `LineAnalyst.want`, and tells `gameView` when something for the screen changed.
  - `createReviewScreen(onNewGame, analyst: LineAnalyst)`; `ReviewScreen.stop(): void` empties the wanted list, called when the player leaves or another review starts.
  - `CoachColumn.showLine(comment: Coach, move: ReviewedMove | null): void`; `refresh()` and `setGame()` keep it until the next `select`.
  - In `app.ts`: one `LineAnalyst` on the shared engine and evaluation cache. The rating pass waits for `analyst.idle()` before each of its engine searches.

- [ ] **Step 1: Write the failing tests** in `e2e/lines.spec.ts`

  - `the engine follows your move`: the evaluation shows a number, the best line starts with a legal move for the side to move, and the bar's name changes from the game's.
  - `your move gets its mark and a comment`: a queen given away (`1. e4 e5`, then your `Qg4`, `d5`, `Qxc8`, or a clearer one that the real engine marks) gets `??` in the list and the sticker on the board, the coach's tag reads like `4. Qxf7+: blunder`, and `Better was` shows without `Hide arrow`.
  - `the arrow shows the best next move in a line`: exactly one arrow; back in the game the arrow is the game's again.
  - `quick moves all get their marks`: four moves without waiting; the last position is evaluated, and every line move gets a `data-label`.
  - `checkmate in a line needs no engine`: `f2f3 e7e5 g2g4 d8h4`: the engine card says `Black won`.
  - `ratings that arrive in a line leave it alone`: start a line while `Finding Growth moves…` shows; the ratings finish later, the line's comment and position are unchanged, and the badges are there after `Back to game`.
  - `the Engine switch hides the evaluation and the arrow in a line`.
  - `an engine that fails leaves the board playable`: block the engine file after the review is open from the saved reviews; moves can be played, and a message says there is no evaluation for them.
  - `leaving the review during the analysis of a line`: New game, then open another review: nothing of the line shows.
  - `the coach speaks once per own move`, with the counting of "the coach speaks once per action": the waiting text and the comment, nothing in between.

- [ ] **Step 2: Run them in Chromium.** Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The position on the board comes first; the evaluation shown always belongs to it. Results for other positions only fill in marks.
  - While waiting, the coach's tag is the move (`4. Ng5`), the title `Looking at your move`, the text empty. Then `coachMoveAt(lineReview(…), last, explainAt(…), you)`.
  - In a line, the arrow is the first move of the best line known for the position on the board; none when the game is over or the switch is off. "Better was" is text only, for the labels that show it in the game.
  - `Jump to next mistake` goes on from the game move where the line starts. Choosing another side writes the line's comment again.
  - Message when the engine fails: `The engine stopped, so your moves have no evaluation.` in the status line under the move list. The next own move tries again.
- [ ] **Step 4: Run `e2e/lines.spec.ts`, `e2e/review.spec.ts` and `e2e/rating.spec.ts` in Chromium and the phone project, the whole unit suite and the type check.** Expected: PASS.
- [ ] **Step 5: Update `README.md`** with a short part on trying your own moves.
- [ ] **Step 6: Commit** `feat: the engine and the coach follow your own moves`

---

After Task 9 the controller runs the full end-to-end suite in all four browsers once, then the whole-branch review.

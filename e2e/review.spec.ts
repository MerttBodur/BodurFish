import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { pastePgn as review } from './support';

const fixture = (name: string) => readFileSync(new URL(`../tests/fixtures/${name}`, import.meta.url), 'utf8');
const game = (white: string, black: string, moves: string, result = '*') =>
  `[White "${white}"]\n[Black "${black}"]\n[Date "2024.01.02"]\n[Result "${result}"]\n\n${moves} ${result}\n`;
const SHORT = game('Ann', 'Bob', '1. e4 e5 2. Nf3 Nc6');

// Only the visible ones: the rows of an earlier review stay in the page, hidden, until the next one is ready.
const moves = (page: Page) => page.locator('[data-ply]:visible');
const selected = (page: Page) => page.locator('.coach-tag');
const coachText = (page: Page) => page.locator('.coach-text');
const coachCard = (page: Page) => page.getByRole('region', { name: 'Coach' });
const answerSide = (page: Page, name: string) => coachCard(page).getByRole('button', { name, exact: true }).click();
const sideQuestion = (page: Page) => page.getByRole('heading', { name: 'Which side were you?' });
const changeSide = (page: Page) => page.getByRole('button', { name: 'Change side' });
const movesPage = (page: Page) => page.getByRole('button', { name: 'Moves', exact: true });
const mistakesPage = (page: Page) => page.getByRole('button', { name: /^Mistakes \(\d+\)$/ });
const summary = (page: Page) => page.getByRole('region', { name: 'Move summary' });
// The two counts of a move type in the coach card, White's first.
const summaryCounts = (page: Page, name: string) => page.locator('.move-summary tbody tr')
  .filter({ has: page.getByRole('rowheader', { name, exact: true, includeHidden: true }) }).locator('.count').allTextContents();
const mistakes = (page: Page) => page.locator('.mistake');
// The label above the better move; the coach's own sentence can say "Better was" too.
const betterLabel = (page: Page) => page.locator('.better-label');
const jump = (page: Page) => page.getByRole('button', { name: 'Jump to next mistake' });
const arrow = (page: Page) => page.locator('.cg-shapes line');
const playerNames = (page: Page) => page.locator('.player-name');
const evalBar = (page: Page) => page.getByRole('img', { name: /^Evaluation:/ });

// Square to piece ("white queen"), read from chessground's own piece elements.
const board = (page: Page) => page.evaluate(() => Object.fromEntries(
  [...document.querySelectorAll('cg-board piece')]
    .filter(p => !p.classList.contains('fading'))
    .map(p => [(p as HTMLElement & { cgKey: string }).cgKey, p.className.replace(/\b(anim|dragging)\b/g, '').trim()]),
)) as Promise<Record<string, string | undefined>>;

const currentMove = (page: Page) => page.locator('[data-ply][aria-current="step"]');
const engineSwitch = (page: Page) => page.getByRole('switch', { name: 'Engine' });
const graph = (page: Page) => page.getByRole('img', { name: /^White's winning chance/ });
const ratingProgress = (page: Page) => page.getByText(/^Finding Growth moves… \d+ of \d+$/);
// A move rating: a level such as 1400, or one of the open-ended bands. Accuracy percentages are fine.
const RATING_NUMBER = /≤\s*600|2600\+|2900\+|\b\d{3,4}\b(?!%)/;

type SavedReview = { game: { white: string }; ratings?: unknown[]; you?: string | null; version?: number };

// Reads the saved reviews straight from the site's IndexedDB.
const savedReviews = (page: Page) => page.evaluate(() => new Promise<SavedReview[]>((resolve, reject) => {
  const open = indexedDB.open('bodurfish');
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const request = open.result.transaction('reviews').objectStore('reviews').getAll();
    request.onerror = () => reject(request.error);
    request.onsuccess = () => { open.result.close(); resolve(request.result); };
  };
}));

// Ratings are never shown, so the saved review tells when the rating pass is done.
const ratingsSaved = (page: Page, white: string, count: number, timeout = 60_000) =>
  expect.poll(async () => (await savedReviews(page)).find(r => r.game.white === white)?.ratings?.length, { timeout }).toBe(count);

const removeSavedRatings = (page: Page) => page.evaluate(() => new Promise<void>((resolve, reject) => {
  const open = indexedDB.open('bodurfish');
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const tx = open.result.transaction('reviews', 'readwrite');
    const cursor = tx.objectStore('reviews').openCursor();
    cursor.onsuccess = () => {
      const c = cursor.result;
      if (!c) return;
      const { ratings: _, ...rest } = c.value;
      c.update(rest);
      c.continue();
    };
    tx.oncomplete = () => { open.result.close(); resolve(); };
    tx.onerror = () => reject(tx.error);
  };
}));

// Makes the saved review look like one from before versions: no version, and the side set.
const makeOld = (page: Page, you: string) => page.evaluate(y => new Promise<void>((resolve, reject) => {
  const open = indexedDB.open('bodurfish');
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const tx = open.result.transaction('reviews', 'readwrite');
    const cursor = tx.objectStore('reviews').openCursor();
    cursor.onsuccess = () => {
      const c = cursor.result;
      if (!c) return;
      const { version: _, ...rest } = c.value;
      c.update({ ...rest, you: y });
      c.continue();
    };
    tx.oncomplete = () => { open.result.close(); resolve(); };
    tx.onerror = () => reject(tx.error);
  };
}), you);

// Plies (1 = White's first move) whose move shows a badge, with the badge's name.
const badges = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-ply]')]
  .filter(b => b.querySelector('.badge'))
  .map(b => ({ ply: Number(b.dataset.ply), text: b.querySelector('.badge')!.getAttribute('aria-label') ?? '' })));

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

test('reviews a pasted game', async ({ page }) => {
  test.setTimeout(180_000);
  await review(page, fixture('opera.pgn'));
  await expect(page.getByRole('progressbar')).toBeVisible();
  await expect(page.getByText('C41 Philidor Defense')).toBeVisible({ timeout: 170_000 });
  await expect(moves(page)).toHaveCount(33);
  const nxb5 = page.locator('[data-ply="19"]');
  await expect(nxb5).toContainText('Nxb5');
  await expect(nxb5).toHaveAttribute('data-label', 'Brilliant');
  await expect(nxb5).toContainText('!!');
});

test('shows castling, en passant and promotion on the board', async ({ page }) => {
  await review(page, fixture('special-moves.pgn'));
  await expect(moves(page)).toHaveCount(15);

  await page.locator('[data-ply="5"]').click();               // 3. exd6
  await expect(selected(page)).toContainText('3. exd6');
  await expect.poll(async () => { const b = await board(page); return [b.d5 ?? 'empty', b.d6]; })
    .toEqual(['empty', 'white pawn']);

  await page.locator('[data-ply="9"]').click();               // 5. cxb8=Q
  await expect.poll(async () => (await board(page)).b8).toBe('white queen');

  await page.locator('[data-ply="15"]').click();              // 8. O-O
  await expect.poll(async () => { const b = await board(page); return [b.g1, b.f1, b.e1 ?? 'empty', b.h1 ?? 'empty']; })
    .toEqual(['white king', 'white rook', 'empty', 'empty']);
});

test('the board shows the label sticker and the evaluation bar', async ({ page }) => {
  await review(page, fixture('special-moves.pgn'));
  await page.locator('[data-ply="9"]').click();               // 5. cxb8=Q
  await expect(page.locator('.sticker')).toBeVisible();
  await expect(evalBar(page)).toHaveAttribute('aria-label', /^Evaluation: /);
});

test('an arrow shows the better move after a mistake', async ({ page }) => {
  await review(page, game('Ann', 'Bob', '1. e4 e5 2. Ba6'));   // ends on the mistake, so no reply can explain an arrow
  await expect(moves(page)).toHaveCount(3);
  await expect(arrow(page)).toHaveCount(0);                   // the start position
  await page.locator('[data-ply="3"]').click();               // 2. Ba6 hangs the bishop
  await expect(betterLabel(page)).toBeVisible();
  await expect(arrow(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'First move' }).click();
  await expect(arrow(page)).toHaveCount(0);
  await expect(betterLabel(page)).toBeHidden();
});

test('Hide arrow lasts until the next step', async ({ page }) => {
  await review(page, game('Ann', 'Bob', '1. e4 e5 2. Ba6'));
  await expect(moves(page)).toHaveCount(3);
  await page.keyboard.press('End');
  await expect(arrow(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Hide arrow' }).click();
  await expect(arrow(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Show on board' }).click();
  await expect(arrow(page)).toHaveCount(1);

  await page.getByRole('button', { name: 'Hide arrow' }).click();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowRight');
  await expect(arrow(page)).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Hide arrow' })).toBeVisible();
});

test('a hidden arrow stays hidden when the ratings arrive', async ({ page }) => {
  await review(page, game('Ann', 'Bob', '1. e4 e5 2. Ba6'));
  await expect(moves(page)).toHaveCount(3);
  await page.keyboard.press('End');
  await page.getByRole('button', { name: 'Hide arrow' }).click();
  await expect(ratingProgress(page)).toBeVisible();           // the ratings are still to come
  await expect(ratingProgress(page)).toBeHidden();
  await expect(arrow(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Show on board' })).toBeVisible();
});

test('the coach explains a hung bishop and lists it as a mistake', async ({ page }) => {
  await review(page, game('Ann', 'Bob', '1. e4 e5 2. Ba6 bxa6'));
  await expect(sideQuestion(page)).toBeVisible();
  await expect(mistakesPage(page)).toBeHidden();
  await expect(jump(page)).toBeHidden();
  await answerSide(page, 'Ann');
  await expect(sideQuestion(page)).toHaveCount(0);
  await expect(coachText(page)).toContainText('You had White');

  await expect(mistakesPage(page)).toHaveText('Mistakes (1)');
  await mistakesPage(page).click();
  await expect(mistakes(page)).toHaveCount(1);
  await expect(mistakes(page)).toContainText('Move 2, Ba6');
  await mistakes(page).click();
  await expect(currentMove(page)).toHaveAttribute('data-ply', '3');
  await expect(mistakes(page)).toHaveAttribute('aria-current', 'true');
  await expect(selected(page)).toContainText('2. Ba6');
  await expect(coachText(page)).toContainText('a bishop');
  await expect(coachText(page)).toContainText('bishop on a6');
  await page.keyboard.press('ArrowLeft');
  await expect(mistakes(page)).not.toHaveAttribute('aria-current');
});

test('the coach says what a move does', async ({ page }) => {
  await review(page, SHORT);
  await expect(moves(page)).toHaveCount(4);
  await answerSide(page, 'Ann');
  await page.keyboard.press('End');
  await expect(selected(page)).toContainText('2… Nc6');
  await expect(coachText(page)).toContainText('defends the pawn on e5 and develops a knight');
});

test('Jump to next mistake goes through the list and wraps to the first', async ({ page }) => {
  await review(page, game('Ann', 'Bob', '1. e4 e5 2. Ba6 bxa6 3. Nf3 Qg5 4. Nc3 Qxg2'));   // 4. Nc3 leaves the queen on g5
  await expect(moves(page)).toHaveCount(8);
  await answerSide(page, 'Ann');
  await mistakesPage(page).click();
  const count = await mistakes(page).count();
  expect(count).toBeGreaterThan(1);
  const listed = page.locator('.mistake[aria-current="true"]');
  for (const i of [...Array(count).keys(), 0]) {               // every mistake, then the first again
    await jump(page).click();
    await expect(listed).toHaveText((await mistakes(page).nth(i).textContent())!);
  }
  await expect(currentMove(page)).toHaveAttribute('data-ply', '3');
});

test('a long mistakes list scrolls inside its card and the step buttons stay in place', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1440, height: 1008 });    // three columns
  await review(page, fixture('amateur/lichess-7rzcutsf.pgn'));
  await expect(moves(page)).toHaveCount(73, { timeout: 200_000 });
  await answerSide(page, 'manos68');
  await mistakesPage(page).click();
  const count = await mistakes(page).count();
  expect(count).toBeGreaterThan(4);
  const top = () => page.getByRole('button', { name: 'Next move' })
    .evaluate(b => b.getBoundingClientRect().top + window.scrollY);
  const start = await top();
  for (let i = 0; i < count; i++) {
    await jump(page).click();
    const outside = await page.evaluate(() => {
      const list = document.querySelector('.mistake-list')!.getBoundingClientRect();
      const row = document.querySelector('.mistake[aria-current="true"]')!.getBoundingClientRect();
      return Math.max(0, list.top - row.top, row.bottom - list.bottom);
    });
    expect(outside).toBeLessThanOrEqual(1);
    const [list, card] = [(await page.locator('.mistake-list').boundingBox())!, (await page.locator('.coach-card').boundingBox())!];
    expect(list.height).toBeGreaterThanOrEqual(150);
    expect(list.y + list.height).toBeLessThan(card.y + card.height);
    expect(Math.abs(await top() - start)).toBeLessThanOrEqual(1);
  }
  const scrolled = () => page.locator('.mistake-list').evaluate(list => list.scrollTop);
  expect(await scrolled()).toBeGreaterThan(0);
  await page.keyboard.press('Home');
  expect(await scrolled()).toBe(0);                           // the start position shows the list from its top
});

// The longest comment of four real games, with the longest badge sentence.
const LONG_COMMENT = {
  '.coach-tag': '26. Bf1: blunder · Growth chance',
  '.coach-title': 'This loses a rook',
  '.coach-text': "This attacks Black's queen on g2, but it gives up a rook after Qxh1. Your rook on h1 was left undefended. " +
    "Nd5 was stronger: it attacks Black's knight on f6 and gets the knight out of danger. " +
    'Nd5 was the move that held. It is above your level today, and worth learning.',
};

test('a long comment leaves the step buttons in place on a laptop screen', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });     // three columns
  await review(page, game('Ann', 'Bob', '1. e4 e5 2. Ba6 bxa6'));
  await expect(moves(page)).toHaveCount(4);
  await answerSide(page, 'Ann');
  await mistakesPage(page).click();
  const nextTop = () => page.getByRole('button', { name: 'Next move' }).evaluate(b => b.getBoundingClientRect().top + window.scrollY);
  const start = await nextTop();
  await mistakes(page).click();
  await expect(betterLabel(page)).toBeVisible();
  // Read in one go, so that ratings that arrive cannot put the real comment back in between.
  const top = await page.getByRole('button', { name: 'Next move' }).evaluate((button, texts) => {
    for (const [selector, text] of Object.entries(texts)) document.querySelector(selector)!.textContent = text;
    return button.getBoundingClientRect().top + window.scrollY;
  }, LONG_COMMENT);
  expect(Math.abs(top - start)).toBeLessThanOrEqual(1);
});

const LABELS = ['Brilliant', 'Great', 'Tricky', 'Book', 'Best', 'Excellent', 'Good', 'Inaccuracy', 'Mistake', 'Miss', 'Blunder'];

test('the coach card counts every move type', async ({ page }) => {
  await review(page, game('Ann', 'Bob', '1. e4 e5 2. Ba6 bxa6'));
  await expect(moves(page)).toHaveCount(4);
  await expect(summary(page).getByRole('rowheader')).toHaveText(['Heroic', 'Growth', ...LABELS]);
  await expect(page.locator('.move-summary .move-icon')).toHaveCount(13);
  const drawn = page.locator('.move-summary tbody tr').filter({ has: page.locator('.move-icon svg') }).getByRole('rowheader');
  await expect(drawn).toHaveText(['Heroic', 'Growth', 'Book', 'Best', 'Excellent', 'Good']);
  const labels = await moves(page).evaluateAll(nodes => nodes.map(n => (n as HTMLElement).dataset.label));
  for (const label of LABELS) {
    const count = (first: number) => String(labels.filter((l, i) => i % 2 === first && l === label).length);
    expect(await summaryCounts(page, label), label).toEqual([count(0), count(1)]);
  }
  // Heroic and Growth are the player's own, so they need a side and the move ratings; Growth needs a rating too.
  for (const kind of ['Heroic', 'Growth']) expect(await summaryCounts(page, kind)).toEqual(['–', '–']);
  await ratingsSaved(page, 'Ann', 4);
  await answerSide(page, 'Ann');
  await expect.poll(() => summaryCounts(page, 'Heroic')).toEqual([expect.stringMatching(/^\d/), '–']);
  expect(await summaryCounts(page, 'Growth')).toEqual(['–', '–']);
});

test('the summary scrolls', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  await review(page, game('Ann', 'Bob', '1. e4 e5 2. Ba6 bxa6'));
  await expect(moves(page)).toHaveCount(4);
  await answerSide(page, 'Ann');
  await moves(page).nth(2).click();
  const scrolled = () => summary(page).evaluate(s => s.scrollTop);
  expect(await summary(page).evaluate(s => s.scrollHeight - s.clientHeight)).toBeGreaterThan(0);
  await summary(page).focus();
  await page.keyboard.press('End');
  await expect.poll(scrolled).toBeGreaterThan(0);
  await expect(currentMove(page)).toHaveAttribute('data-ply', '3');
  await page.keyboard.press('ArrowRight');                    // the step keys still work from here
  await expect(currentMove(page)).toHaveAttribute('data-ply', '4');
});

test('Moves and Mistakes are two pages of the coach card', async ({ page }) => {
  await review(page, game('Ann', 'Bob', '1. e4 e5 2. Ba6 bxa6'));
  await expect(moves(page)).toHaveCount(4);
  await expect(movesPage(page)).toBeHidden();                  // no side yet, so no mistakes to list
  await expect(summary(page)).toBeVisible();

  await answerSide(page, 'Ann');
  await expect(movesPage(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(mistakesPage(page)).toHaveAttribute('aria-pressed', 'false');
  await expect(mistakes(page)).toBeHidden();

  await mistakesPage(page).click();
  await expect(mistakesPage(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(mistakes(page)).toBeVisible();
  await expect(summary(page)).toBeHidden();
  await page.keyboard.press('ArrowRight');
  await expect(mistakes(page)).toBeVisible();
  await movesPage(page).click();
  await expect(summary(page)).toBeVisible();
  await expect(mistakes(page)).toBeHidden();

  await mistakesPage(page).click();
  await page.keyboard.press('Home');
  await changeSide(page).click();
  await answerSide(page, 'Neither');
  await expect(movesPage(page)).toBeHidden();
  await expect(summary(page)).toBeVisible();

  // Another review starts on Moves.
  await changeSide(page).click();
  await answerSide(page, 'Ann');
  await mistakesPage(page).click();
  await page.getByRole('button', { name: 'New game' }).click();
  await review(page, game('Ann', 'Bob', '1. e4 e5 2. Ba6 bxa6'));
  await expect(movesPage(page)).toHaveAttribute('aria-pressed', 'true');
  await expect(summary(page)).toBeVisible();
});

test('Neither has no mistakes page, and a side without mistakes says so', async ({ page }) => {
  await review(page, game('Ann', 'Bob', '1. e4 e5 2. Ba6'));
  await expect(moves(page)).toHaveCount(3);
  await answerSide(page, 'Neither');
  await expect(sideQuestion(page)).toHaveCount(0);
  await expect(mistakesPage(page)).toBeHidden();
  await expect(page.getByText('No mistakes this game.')).toBeHidden();
  await expect(jump(page)).toBeHidden();

  await changeSide(page).click();
  await answerSide(page, 'Bob');
  await expect(mistakesPage(page)).toHaveText('Mistakes (0)');
  await mistakesPage(page).click();
  await expect(page.getByText('No mistakes this game.')).toBeVisible();
  await expect(jump(page)).toBeHidden();

  await changeSide(page).click();
  await answerSide(page, 'Ann');
  await expect(page.getByText('No mistakes this game.')).toBeHidden();
  await expect(jump(page)).toBeVisible();
});

test('answering the side question keeps the keyboard focus in the coach card', async ({ page }) => {
  await review(page, SHORT);
  await coachCard(page).getByRole('button', { name: 'Ann', exact: true }).press('Enter');
  await expect(changeSide(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(sideQuestion(page)).toBeVisible();
  await expect(coachCard(page).getByRole('button', { name: 'Ann', exact: true })).toBeFocused();

  // Stepping away without an answer keeps the side.
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  await expect(sideQuestion(page)).toHaveCount(0);
  await expect(playerNames(page)).toHaveText(['Bob', 'Ann (You)']);
});

test('two players with the same name are told apart by color', async ({ page }) => {
  await review(page, game('Anonymous', 'Anonymous', '1. e4 e5'));
  await expect(sideQuestion(page)).toBeVisible();
  await expect(page.locator('.side-answers button')).toHaveText(['Anonymous (White)', 'Anonymous (Black)', 'Neither']);
  await answerSide(page, 'Anonymous (Black)');
  await expect(coachText(page)).toContainText('You had Black');
});

test('reviewing the same game again keeps the chosen side', async ({ page }) => {
  const again = async () => {
    await page.getByRole('button', { name: 'New game' }).click();
    await review(page, SHORT);
    await expect(moves(page)).toHaveCount(4);
  };
  await review(page, SHORT);
  await expect(sideQuestion(page)).toBeVisible();
  await again();
  await expect(sideQuestion(page)).toBeVisible();              // not answered yet, so it asks again

  await answerSide(page, 'Bob');
  await again();
  await expect(coachText(page)).toContainText('You had Black');
  await expect(sideQuestion(page)).toHaveCount(0);

  await changeSide(page).click();
  await answerSide(page, 'Neither');
  await again();
  await expect(coachText(page)).toContainText('Ann vs Bob');
  await expect(sideQuestion(page)).toHaveCount(0);
});

test('a side guessed from the searched player is saved with the review', async ({ page }) => {
  await page.route('https://lichess.org/api/games/user/*', route => route.fulfill({
    status: 200, contentType: 'application/x-chess-pgn', headers: { 'access-control-allow-origin': '*' },
    body: game('Cat', 'magnus', '1. d4 d5', '0-1'),
  }));
  await page.route('https://lichess.org/api/user/*', route => route.fulfill({
    status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{}',
  }));
  await page.getByLabel('Player name').fill('magnus');
  await page.getByRole('button', { name: 'Find games' }).click();
  await page.getByRole('button', { name: /^Other 1 game/ }).click();
  await page.getByRole('button', { name: /against Cat, as Black/ }).click();
  await expect(coachText(page)).toContainText('You had Black');
  await ratingsSaved(page, 'Cat', 2);
  expect((await savedReviews(page))[0]?.you).toBe('b');

  await page.reload();
  await page.locator('.reviews li', { hasText: 'Cat vs magnus' }).getByRole('button', { name: 'Open' }).click();
  await expect(coachText(page)).toContainText('You had Black');
  await expect(sideQuestion(page)).toHaveCount(0);
});

test('the review header is one row, and the step buttons need no scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1008 });
  const tagline = page.locator('.tagline');
  await expect(tagline).toBeVisible();
  await review(page, game('Ann', 'Bob', '1. e4 e5 2. Ba6 bxa6'));
  await expect(moves(page)).toHaveCount(4);
  await answerSide(page, 'Ann');
  await expect(tagline).toBeHidden();
  const box = async (selector: string) => (await page.locator(selector).boundingBox())!;
  const [title, opening, columns] = [await box('h1'), await box('.opening'), await box('.review-columns')];
  expect(Math.abs(title.y + title.height / 2 - (opening.y + opening.height / 2))).toBeLessThan(8);
  const analyze = (await page.getByRole('button', { name: 'Analyze' }).boundingBox())!;
  expect(analyze.x).toBeGreaterThan(title.x + title.width);
  expect(analyze.x + analyze.width).toBeLessThan(opening.x);
  expect(Math.abs(columns.y - 72)).toBeLessThanOrEqual(8);     // as in the handoff's screenshot
  for (let ply = 0; ply <= 4; ply++) {
    for (const button of await page.locator('.controls button').all()) await expect(button).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('ArrowRight');
  }
  expect(await page.evaluate(() => window.scrollY)).toBe(0);

  await page.getByRole('button', { name: 'New game' }).click();
  await expect(tagline).toBeVisible();
  await expect(page.locator('.opening')).toBeHidden();
  await expect(page.getByRole('button', { name: 'New game' })).toBeHidden();
});

test('the review header fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 900 });
  await review(page, SHORT);
  await expect(moves(page)).toHaveCount(4);
  const overlaps = await page.evaluate(() => {
    const boxes = [...document.querySelectorAll('h1, header button, .opening, .review-columns')]
      .map(node => node.getBoundingClientRect());
    return boxes.flatMap((a, i) => boxes.slice(i + 1).filter(b =>
      a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)).length;
  });
  expect(overlaps).toBe(0);
  const middle = async (part: Locator) => { const box = (await part.boundingBox())!; return box.y + box.height / 2; };
  const [title, analyze] = [page.locator('h1'), page.getByRole('button', { name: 'Analyze' })];
  const [opening, newGame] = [page.locator('.opening'), page.getByRole('button', { name: 'New game' })];
  expect(Math.abs(await middle(title) - await middle(analyze))).toBeLessThan(8);
  expect(Math.abs(await middle(opening) - await middle(newGame))).toBeLessThan(8);
  expect(await middle(opening)).toBeGreaterThan(await middle(title) + 20);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test('the coach speaks once per action', async ({ page }) => {
  await page.locator('.coach-title').waitFor({ state: 'attached' });
  // Everything written to the live region since the last call, as [class of the node, text].
  await page.evaluate(() => {
    const w = window as unknown as { said: [string, string][] };
    w.said = [];
    const region = document.querySelector('.coach-title')!.closest('[aria-live="polite"]');
    if (!region) throw new Error('the coach is not a live region');
    new MutationObserver(records => w.said.push(...records
      .filter(r => r.type === 'characterData' || r.addedNodes.length > 0)
      .map((r): [string, string] => {
        const node = r.target instanceof Element ? r.target : r.target.parentElement!;
        return [node.className, node.textContent ?? ''];
      })))
      .observe(region, { childList: true, characterData: true, subtree: true });
  });
  const said = async () => {
    const written = await page.evaluate(() => (window as unknown as { said: [string, string][] }).said.splice(0));
    const nodes = written.map(([node]) => node);
    expect(nodes, 'a node was written twice').toEqual([...new Set(nodes)]);
    return Object.fromEntries(written);
  };
  await review(page, SHORT);
  await expect(moves(page)).toHaveCount(4);
  expect(await said()).toMatchObject({ 'coach-tag': 'Game start', 'coach-title': 'Which side were you?' });
  await answerSide(page, 'Ann');
  expect(await said()).toMatchObject({ 'coach-title': 'Ready to look back?', 'coach-text': expect.stringMatching(/^You had White/) });
  await page.keyboard.press('ArrowRight');
  expect(await said()).toHaveProperty('coach-title');
  await expect(ratingProgress(page)).toBeHidden();
  await ratingsSaved(page, 'Ann', 4);
  expect(await said()).toEqual({});                           // new ratings do not repeat the comment
});

test('the finished review has headings', async ({ page }) => {
  await review(page, SHORT);
  await expect(moves(page)).toHaveCount(4);
  await answerSide(page, 'Ann');
  await expect(page.locator('.review-screen').getByRole('heading', { level: 2 }))
    .toHaveText(['Ready to look back?', 'Moves', 'Who was winning']);
});

test('Flip board swaps the players and turns the evaluation bar over', async ({ page }) => {
  await review(page, SHORT);
  await expect(moves(page)).toHaveCount(4);
  // White's part of the bar, its middle above (negative) or below (positive) the middle of the bar.
  const whiteOffset = async () => {
    const bar = (await evalBar(page).boundingBox())!;
    const white = (await evalBar(page).locator('div').boundingBox())!;
    return white.y + white.height / 2 - (bar.y + bar.height / 2);
  };
  await expect(playerNames(page)).toHaveText(['Bob', 'Ann']);
  expect(await whiteOffset()).toBeGreaterThan(0);

  await page.getByRole('button', { name: 'Flip board' }).click();
  await expect(playerNames(page)).toHaveText(['Ann', 'Bob']);
  expect(await whiteOffset()).toBeLessThan(0);
});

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

test('arrow keys move through the game', async ({ page }) => {
  await review(page, SHORT);
  await expect(moves(page)).toHaveCount(4);
  await page.keyboard.press('End');
  await expect(selected(page)).toContainText('2… Nc6');
  await page.keyboard.press('Home');
  await expect(selected(page)).toContainText('Game start');
  await page.keyboard.press('ArrowRight');
  await expect(selected(page)).toContainText('1. e4');
  await page.keyboard.press('ArrowRight');
  await expect(selected(page)).toContainText('1… e5');
  await page.keyboard.press('ArrowLeft');
  await expect(selected(page)).toContainText('1. e4');
});

test('the step buttons move through the game and stop at both ends', async ({ page }) => {
  await review(page, SHORT);
  await expect(moves(page)).toHaveCount(4);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(button('First move')).toBeDisabled();
  await expect(button('Previous move')).toBeDisabled();
  await button('Next move').click();
  await expect(currentMove(page)).toHaveAttribute('data-ply', '1');
  await button('Last move').click();
  await expect(currentMove(page)).toHaveAttribute('data-ply', '4');
  await expect(button('Next move')).toBeDisabled();
  await expect(button('Last move')).toBeDisabled();
  await button('Previous move').click();
  await expect(currentMove(page)).toHaveAttribute('data-ply', '3');
  await button('First move').click();
  await expect(currentMove(page)).toHaveCount(0);
});

test('each move plays its sound, and the Sound button turns them off', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { played: string[] };
    w.played = [];
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      w.played.push(this.src.split('/').pop()!);
      return Promise.resolve();
    };
  });
  await page.reload();
  const played = () => page.evaluate(() => (window as unknown as { played: string[] }).played.splice(0));
  const sound = page.getByRole('button', { name: 'Sound', exact: true });
  const goTo = (ply: number) => page.locator(`[data-ply="${ply}"]`).click();
  await review(page, fixture('special-moves.pgn'));
  await expect(moves(page)).toHaveCount(15);
  expect(await played()).toEqual([]);                         // opening a review is silent

  await goTo(1);
  expect(await played()).toEqual(['move.mp3']);
  await goTo(5);
  expect(await played()).toEqual(['capture.mp3']);
  await goTo(15);                                             // O-O: the king, then the rook
  await page.waitForTimeout(300);
  expect(await played()).toEqual(['move.mp3', 'move.mp3']);
  await page.evaluate(() => {                                 // castling again, left before the rook lands
    for (const key of ['ArrowLeft', 'ArrowRight', 'Home']) document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
  await page.waitForTimeout(300);
  expect(await played()).toEqual(['move.mp3', 'move.mp3', 'move.mp3']);

  await expect(sound).toHaveAttribute('aria-pressed', 'true');
  await sound.click();
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  await goTo(5);
  expect(await played()).toEqual([]);

  await page.reload();
  await page.locator('.reviews li').first().getByRole('button', { name: 'Open' }).click();
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  await goTo(5);
  expect(await played()).toEqual([]);
});

test('the engine card shows the evaluation and the best line', async ({ page }) => {
  await review(page, game('Ann', 'Bob', '1. f3 e5 2. g4 Qh4#', '0-1'));
  await expect(moves(page)).toHaveCount(4);
  await expect(page.locator('.engine-line')).toHaveText(/^Best line: \S+( \S+){5}$/);   // six moves from the start position
  await page.locator('[data-ply="3"]').click();               // 2. g4 allows mate
  await expect(page.locator('.engine-number')).toHaveText('−M1');
  await expect(page.locator('.engine-words')).toHaveText('Black mates next move');
  await expect(page.locator('.engine-line')).toHaveText('Best line: Qh4#');
  await page.locator('[data-ply="4"]').click();
  await expect(page.locator('.engine-number')).toHaveText('0–1');
  await expect(page.locator('.engine-words')).toHaveText('Black won');
  await expect(page.locator('.engine-line')).toHaveText('The game is over.');
});

test('the Engine switch hides the evaluation until it is on again', async ({ page }) => {
  await review(page, game('Ann', 'Bob', '1. e4 e5 2. Ba6'));
  await expect(moves(page)).toHaveCount(3);
  await page.locator('[data-ply="3"]').click();
  await expect(engineSwitch(page)).toHaveAttribute('aria-checked', 'true');
  const number = page.locator('.engine-number');
  await expect(number).toHaveText(/^−\d+\.\d$/);

  const expectOff = async () => {
    await expect(number).toHaveText('Off');
    await expect(page.getByText('Engine is paused')).toBeVisible();
    await expect(page.getByText('Switch the engine on to see its best line.')).toBeVisible();
    await expect(evalBar(page)).toHaveAttribute('aria-label', 'Evaluation: off');
    await expect(evalBar(page).locator('div')).toHaveAttribute('style', /height: 50%/);
  };
  await engineSwitch(page).click();
  await expect(engineSwitch(page)).toHaveAttribute('aria-checked', 'false');
  await expectOff();
  await expect(arrow(page)).toHaveCount(1);  // the arrow stays
  await page.keyboard.press('Home');
  await expectOff();
  await answerSide(page, 'Ann');
  await expectOff();

  await page.keyboard.press('End');
  await page.locator('[data-ply="3"]').click();
  await engineSwitch(page).click();
  await expect(number).toHaveText(/^−\d+\.\d$/);
  await expect(evalBar(page)).toHaveAttribute('aria-label', /^Evaluation: −\d/);
});

test('clicking the graph goes to the nearest move', async ({ page }) => {
  await review(page, SHORT);
  await expect(moves(page)).toHaveCount(4);
  const box = (await graph(page).boundingBox())!;
  await graph(page).click({ position: { x: box.width / 2, y: 20 } });
  await expect(currentMove(page)).toHaveAttribute('data-ply', '2');
  await expect(selected(page)).toContainText('1… e5');
  await expect(page.locator('.graph-now')).toHaveAttribute('d', 'M146.0 0V150');
  await graph(page).click({ position: { x: box.width - 2, y: 20 } });
  await expect(currentMove(page)).toHaveAttribute('data-ply', '4');
});

test('the graph marks only the mistakes of the chosen side', async ({ page }) => {
  await review(page, game('Ann', 'Bob', '1. e4 e5 2. Ba6'));
  await expect(moves(page)).toHaveCount(3);
  const dots = page.locator('.graph-dots');
  await expect(dots).toHaveAttribute('d', '');                 // the side is not known
  await answerSide(page, 'Ann');
  await expect(dots).toHaveAttribute('d', /^M279\.0 [^M]+$/);   // one dot, at the last move
  await changeSide(page).click();
  await answerSide(page, 'Bob');
  await expect(dots).toHaveAttribute('d', '');
});

test('the current move stays visible in a long move list', async ({ page }) => {
  test.setTimeout(180_000);
  await review(page, fixture('opera.pgn'));
  await expect(moves(page)).toHaveCount(33, { timeout: 170_000 });
  // How far the current move sticks out of the list's own scroll area, in pixels.
  const outside = () => page.evaluate(() => {
    const list = document.querySelector('.move-list')!.getBoundingClientRect();
    const move = document.querySelector('[data-ply][aria-current="step"]')!.getBoundingClientRect();
    return Math.max(0, list.top - move.top, move.bottom - list.bottom);
  });
  expect(await page.locator('.move-list').evaluate(l => l.scrollHeight - l.clientHeight)).toBeGreaterThan(100);
  await page.keyboard.press('End');
  await expect(currentMove(page)).toHaveAttribute('data-ply', '33');
  expect(await outside()).toBeLessThanOrEqual(1);
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  await expect(currentMove(page)).toHaveAttribute('data-ply', '1');
  expect(await outside()).toBeLessThanOrEqual(1);
});

test('a file with two games asks which one to review', async ({ page }) => {
  const text = game('Ann', 'Bob', '1. e4 e5', '1-0') + '\n' + game('Cat', 'Dan', '1. d4 d5', '0-1');
  await page.getByLabel('Choose a PGN file').setInputFiles({ name: 'two.pgn', mimeType: 'text/plain', buffer: Buffer.from(text) });
  await expect(page.getByRole('button', { name: /Ann vs Bob/ })).toBeVisible();
  await page.getByRole('button', { name: /Cat vs Dan/ }).click();
  await expect(moves(page)).toHaveCount(2);
  await expect(playerNames(page)).toContainText(['Cat']);
  await expect(page.locator('[data-ply="1"]')).toContainText('d4');
});

test('a bad PGN shows its message and keeps the pasted text', async ({ page }) => {
  const bad = '1. e4 e5 2. Ke3 *';
  await review(page, bad);
  await expect(page.getByRole('alert')).toHaveText('This game could not be read. Check that it is a complete PGN.');
  await expect(page.getByLabel('Paste a PGN')).toHaveValue(bad);
});

test('New game during analysis stops it', async ({ page }) => {
  await review(page, fixture('opera.pgn'));
  await expect(page.getByRole('progressbar')).toBeVisible();
  await page.getByRole('button', { name: 'New game' }).click();
  await review(page, SHORT);
  await expect(moves(page)).toHaveCount(4);
  await expect(playerNames(page)).toContainText(['Ann']);

  // Longer than a full Opera review takes (19-29 s), so a review that was not stopped would come back.
  await page.waitForTimeout(40_000);
  await expect(playerNames(page)).toContainText(['Ann']);
  await expect(moves(page)).toHaveCount(4);

  await page.getByRole('button', { name: 'New game' }).click();
  await expect(page.locator('.reviews li')).toHaveCount(1);
  await expect(page.locator('.reviews li')).toContainText('Ann vs Bob');
});

test('a finished review reopens after a page reload without running the engine', async ({ page }) => {
  let engineRequests = 0;
  page.on('request', r => { if (/stockfish|maia/.test(r.url())) engineRequests++; });   // Stockfish or Maia-3
  await review(page, SHORT);
  await ratingsSaved(page, 'Ann', 4);                        // finished: labels and ratings
  expect(engineRequests).toBeGreaterThan(0);                 // proves the counter sees the engine

  engineRequests = 0;
  await page.reload();
  const saved = page.locator('.reviews li', { hasText: 'Ann vs Bob' });
  await saved.getByRole('button', { name: 'Open' }).click();
  await expect(moves(page)).toHaveCount(4);
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  await expect(ratingProgress(page)).toBeHidden();
  await page.keyboard.press('End');
  await expect(selected(page)).toContainText('2… Nc6');
  expect(engineRequests).toBe(0);
});

test('a review saved before this version is reviewed again and keeps its side', async ({ page }) => {
  test.setTimeout(240_000);
  await review(page, SHORT);
  await ratingsSaved(page, 'Ann', 4);
  await makeOld(page, 'b');

  await page.reload();
  await page.locator('.reviews li', { hasText: 'Ann vs Bob' }).getByRole('button', { name: 'Open' }).click();
  await expect(page.getByRole('progressbar')).toBeVisible();
  await expect(moves(page)).toHaveCount(4);
  await expect.poll(async () => (await savedReviews(page))[0]?.version).toBe(3);
  expect((await savedReviews(page))[0]?.you).toBe('b');
});

test('ratings appear after the labels', async ({ page }) => {
  test.setTimeout(360_000);
  await review(page, fixture('opera.pgn'));
  await expect(page.getByText('C41 Philidor Defense')).toBeVisible({ timeout: 170_000 });
  await expect(page.locator('[data-ply="19"]')).toHaveAttribute('data-label', 'Brilliant');
  await expect(ratingProgress(page)).toBeVisible();
  await expect(ratingProgress(page)).toBeHidden({ timeout: 300_000 });
  await ratingsSaved(page, 'Morphy', 33);

  // Ratings are background work: no rating number shows, whichever move is selected.
  await answerSide(page, 'Morphy');
  const hiddenText = () => page.locator('.review-screen').evaluate(screen =>
    [...screen.querySelectorAll('[title], [aria-label]')]
      .flatMap(node => [node.getAttribute('title') ?? '', node.getAttribute('aria-label') ?? '']).join('\n'));
  expect(await hiddenText()).toContain('Brilliant');           // proves that the attributes are read
  for (const ply of [1, 19, 33]) {
    await page.locator(`[data-ply="${ply}"]`).click();
    expect(await page.locator('.review-screen').innerText()).not.toMatch(RATING_NUMBER);
    expect(await hiddenText()).not.toMatch(RATING_NUMBER);
  }
});

test('badges follow the side', async ({ page }) => {
  test.setTimeout(360_000);
  await page.getByRole('button', { name: 'Set', exact: true }).click();   // Growth badges need a rating
  await page.getByLabel('Rating (Lichess blitz)', { exact: true }).fill('800');
  await page.getByRole('button', { name: 'Save' }).click();
  await review(page, fixture('opera.pgn'));
  await ratingsSaved(page, 'Morphy', 33, 340_000);
  await expect(sideQuestion(page)).toBeVisible();
  expect(await badges(page)).toEqual([]);

  await answerSide(page, 'Morphy');
  await expect(sideQuestion(page)).toHaveCount(0);
  await expect.poll(async () => (await badges(page)).length).toBeGreaterThan(0);
  const shown = await badges(page);
  expect(shown.filter(b => b.ply % 2 === 0)).toEqual([]);
  expect(shown.some(b => /^Growth/.test(b.text))).toBe(true);
  const growth = shown.filter(b => /^Growth/.test(b.text));
  expect(await summaryCounts(page, 'Growth')).toEqual([`${growth.filter(b => b.text === 'Growth').length}/${growth.length}`, '–']);
  await expect(page.locator('[data-ply] .badge[title^="Growth"] svg').first()).toBeVisible();
  await page.locator(`[data-ply="${shown[0].ply}"]`).click();
  await expect(selected(page)).toContainText(` · ${shown[0].text}`);

  // The choice is saved with the review.
  await expect.poll(async () => (await savedReviews(page))[0]?.you).toBe('w');
  await page.reload();
  await page.locator('.reviews li', { hasText: 'Morphy vs Duke and Count' }).getByRole('button', { name: 'Open' }).click();
  await expect(coachText(page)).toContainText('You had White');
  expect((await badges(page)).length).toBeGreaterThan(0);

  await changeSide(page).click();
  await answerSide(page, 'Neither');
  await expect(mistakesPage(page)).toBeHidden();
  expect(await badges(page)).toEqual([]);
  expect(await summaryCounts(page, 'Growth')).toEqual(['–', '–']);
});

test('a side picked by hand uses the rating in the game file', async ({ page }) => {
  test.setTimeout(360_000);
  const tags = '[Site "https://lichess.org/abcd1234"]\n[WhiteElo "800"]\n[BlackElo "800"]\n';
  await review(page, tags + fixture('opera.pgn'));
  await ratingsSaved(page, 'Morphy', 33, 340_000);
  await answerSide(page, 'Morphy');
  await expect.poll(async () => (await badges(page)).some(b => /^Growth/.test(b.text))).toBe(true);
});

test('New game during the rating pass stops it', async ({ page }) => {
  test.setTimeout(360_000);
  await review(page, fixture('opera.pgn'));
  await expect(moves(page)).toHaveCount(33, { timeout: 170_000 });
  await page.getByRole('button', { name: 'New game' }).click();
  await review(page, fixture('special-moves.pgn'));
  await ratingsSaved(page, 'Test White', 15, 170_000);
  await expect(playerNames(page)).toContainText(['Test White']);

  // Longer than the rest of an Opera rating pass would take, so a pass that was not stopped would save.
  await page.waitForTimeout(60_000);
  await expect(playerNames(page)).toContainText(['Test White']);
  await expect(moves(page)).toHaveCount(15);
  const opera = (await savedReviews(page)).find(r => r.game.white === 'Morphy');
  expect(opera).toBeDefined();
  expect(opera?.ratings).toBeUndefined();
});

test('a saved review without ratings gets them when opened', async ({ page }) => {
  test.setTimeout(240_000);
  await review(page, fixture('special-moves.pgn'));
  await ratingsSaved(page, 'Test White', 15, 170_000);
  await removeSavedRatings(page);
  expect((await savedReviews(page))[0]?.ratings).toBeUndefined();

  await page.reload();
  await page.locator('.reviews li', { hasText: 'Test White vs Test Black' }).getByRole('button', { name: 'Open' }).click();
  await expect(moves(page)).toHaveCount(15);
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  await expect(ratingProgress(page)).toBeVisible();
  await ratingsSaved(page, 'Test White', 15, 170_000);
});

test('ratings that cannot start leave the labels', async ({ page }) => {
  await page.route('**/maia/**', route => route.abort());
  await review(page, fixture('special-moves.pgn'));
  await expect(moves(page)).toHaveCount(15);
  await expect(page.locator('.accuracy')).toHaveCount(2);
  await expect(page.getByText('Move ratings could not start in this browser. Labels and accuracy are still correct.'))
    .toBeVisible();
  await expect(ratingProgress(page)).toBeHidden();
  await answerSide(page, 'Test White');                        // the coach and the mistakes list still work
  await expect(mistakesPage(page)).toBeVisible();
  await expect(playerNames(page)).toHaveText(['Test Black', 'Test White (You)']);
  expect(await badges(page)).toEqual([]);
  await expect(page.locator('[data-ply="9"]')).toContainText('cxb8=Q');
});

test('the footer credits Maia-3 and ONNX Runtime', async ({ page }) => {
  await expect(page.getByRole('link', { name: 'Maia-3' })).toHaveAttribute('href', 'https://github.com/CSSLab/maia3');
  await expect(page.getByRole('link', { name: 'ONNX Runtime' }))
    .toHaveAttribute('href', 'https://github.com/microsoft/onnxruntime');
});

test('the footer credits lichess-puzzler and Rubik', async ({ page }) => {
  await expect(page.getByRole('link', { name: 'lichess-puzzler' }))
    .toHaveAttribute('href', 'https://github.com/ornicar/lichess-puzzler');
  await expect(page.getByRole('link', { name: 'Rubik' })).toHaveAttribute('href', 'https://github.com/googlefonts/rubik');
});

test('no request leaves the site origin', async ({ page }) => {
  const origin = new URL(page.url()).origin;
  const foreign: string[] = [];
  page.on('request', r => {
    if (!r.url().startsWith('data:') && !r.url().startsWith('blob:') && new URL(r.url()).origin !== origin) foreign.push(r.url());
  });
  await page.reload();
  await review(page, SHORT);
  await ratingsSaved(page, 'Ann', 4);
  expect(foreign).toEqual([]);
});

test('player names are shown as plain text', async ({ page }) => {
  const name = '<img src=x onerror=alert(1)>';
  let dialogs = 0;
  page.on('dialog', d => { dialogs++; void d.dismiss(); });
  await review(page, game(name, 'Bob', '1. e4 e5'));
  await expect(moves(page)).toHaveCount(2);
  await expect(playerNames(page)).toContainText([name]);
  await answerSide(page, name);
  await page.getByRole('button', { name: 'New game' }).click();
  await expect(page.locator('.reviews li')).toContainText(`${name} vs Bob`);
  await expect(page.locator('img')).toHaveCount(0);
  expect(dialogs).toBe(0);
});

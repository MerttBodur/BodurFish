import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const fixture = (name: string) => readFileSync(new URL(`../tests/fixtures/${name}`, import.meta.url), 'utf8');
const game = (white: string, black: string, moves: string, result = '*') =>
  `[White "${white}"]\n[Black "${black}"]\n[Date "2024.01.02"]\n[Result "${result}"]\n\n${moves} ${result}\n`;
const SHORT = game('Ann', 'Bob', '1. e4 e5 2. Nf3 Nc6');

async function review(page: Page, pgn: string) {
  await page.getByLabel('Paste a PGN').fill(pgn);
  await page.getByRole('button', { name: 'Review game' }).click();
}

const moves = (page: Page) => page.locator('[data-ply]');
const selected = (page: Page) => page.locator('.selected');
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
  const arrow = page.locator('.cg-shapes line');
  await expect(arrow).toHaveCount(0);                         // the start position
  await page.locator('[data-ply="3"]').click();               // 2. Ba6 hangs the bishop
  await expect(selected(page)).toContainText('Best was');
  await expect(arrow).toHaveCount(1);
  await page.getByRole('button', { name: 'First move' }).click();
  await expect(arrow).toHaveCount(0);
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

test('arrow keys move through the game', async ({ page }) => {
  await review(page, SHORT);
  await expect(moves(page)).toHaveCount(4);
  await page.keyboard.press('End');
  await expect(selected(page)).toContainText('2... Nc6');
  await page.keyboard.press('Home');
  await expect(selected(page)).toContainText('Starting position');
  await page.keyboard.press('ArrowRight');
  await expect(selected(page)).toContainText('1. e4');
  await page.keyboard.press('ArrowRight');
  await expect(selected(page)).toContainText('1... e5');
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
  await expect(page.locator('.cg-shapes line')).toHaveCount(1);  // the arrow stays
  await page.keyboard.press('ArrowLeft');
  await expectOff();
  await page.getByRole('radio', { name: 'Ann' }).check();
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
  await expect(selected(page)).toContainText('1... e5');
  await expect(page.locator('.graph-now')).toHaveAttribute('d', 'M146.0 0V150');
  await graph(page).click({ position: { x: box.width - 2, y: 20 } });
  await expect(currentMove(page)).toHaveAttribute('data-ply', '4');
});

test('the graph marks only the mistakes of the chosen side', async ({ page }) => {
  await review(page, game('Ann', 'Bob', '1. e4 e5 2. Ba6'));
  await expect(moves(page)).toHaveCount(3);
  const dots = page.locator('.graph-dots');
  await expect(dots).toHaveAttribute('d', '');                 // the side is not known
  await page.getByRole('radio', { name: 'Ann' }).check();
  await expect(dots).toHaveAttribute('d', /^M279\.0 [^M]+$/);   // one dot, at the last move
  await page.getByRole('radio', { name: 'Bob' }).check();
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
  await expect(selected(page)).toContainText('2... Nc6');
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
  await expect.poll(async () => (await savedReviews(page))[0]?.version).toBe(2);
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
  await page.getByRole('radio', { name: 'Morphy' }).check();
  for (const ply of [1, 19, 33]) {
    await page.locator(`[data-ply="${ply}"]`).click();
    expect(await page.locator('.review-screen').innerText()).not.toMatch(RATING_NUMBER);
  }
});

test('badges follow the side', async ({ page }) => {
  test.setTimeout(360_000);
  await page.getByRole('button', { name: 'Set', exact: true }).click();   // Growth badges need a rating
  await page.getByLabel('Rating (Lichess blitz)', { exact: true }).fill('800');
  await page.getByRole('button', { name: 'Save' }).click();
  await review(page, fixture('opera.pgn'));
  await ratingsSaved(page, 'Morphy', 33, 340_000);
  const hint = page.getByText('Choose your side to see badges.');
  await expect(page.getByRole('radio', { name: 'Neither' })).toBeChecked();
  await expect(hint).toBeVisible();
  expect(await badges(page)).toEqual([]);

  await page.getByRole('radio', { name: 'Morphy' }).check();
  await expect(hint).toBeHidden();
  await expect.poll(async () => (await badges(page)).length).toBeGreaterThan(0);
  const shown = await badges(page);
  expect(shown.filter(b => b.ply % 2 === 0)).toEqual([]);
  expect(shown.some(b => /^Growth/.test(b.text))).toBe(true);
  await expect(page.locator('[data-ply] .badge', { hasText: '🌱' }).first()).toHaveAttribute('title', /^Growth/);

  // The choice is saved with the review.
  await expect.poll(async () => (await savedReviews(page))[0]?.you).toBe('w');
  await page.reload();
  await page.locator('.reviews li', { hasText: 'Morphy vs Duke and Count' }).getByRole('button', { name: 'Open' }).click();
  await expect(page.getByRole('radio', { name: 'Morphy' })).toBeChecked();
  expect((await badges(page)).length).toBeGreaterThan(0);

  await page.getByRole('radio', { name: 'Neither' }).check();
  await expect(hint).toBeVisible();
  expect(await badges(page)).toEqual([]);
});

test('a side picked by hand uses the rating in the game file', async ({ page }) => {
  test.setTimeout(360_000);
  const tags = '[Site "https://lichess.org/abcd1234"]\n[WhiteElo "800"]\n[BlackElo "800"]\n';
  await review(page, tags + fixture('opera.pgn'));
  await ratingsSaved(page, 'Morphy', 33, 340_000);
  await page.getByRole('radio', { name: 'Morphy' }).check();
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
  await page.getByRole('radio', { name: 'Test White' }).check();   // the side still matters for the graph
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
  await page.getByRole('button', { name: 'New game' }).click();
  await expect(page.locator('.reviews li')).toContainText(`${name} vs Bob`);
  await expect(page.locator('img')).toHaveCount(0);
  expect(dialogs).toBe(0);
});

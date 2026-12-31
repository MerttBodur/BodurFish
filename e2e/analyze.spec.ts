import { expect, test, type Page } from '@playwright/test';
import { button, click, fen, holdEngine, loadPgn, openPgnDialog, pastePgn, play, playAll, recordCommands } from './support';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const BAD_FEN = 'This position cannot be analyzed. Check that it is a complete FEN.';
const GAME = '[White "Ann"]\n[Black "Bob"]\n[Result "*"]\n\n1. e4 e5 2. Nf3 Nc6 *\n';
const NUMBER = /^[+−](\d+\.\d|M\d+)$/;

const lineMove = (page: Page, id: number) => page.locator(`[data-line="${id}"]`);
const lineMoves = (page: Page) => page.locator('[data-line]');
const label = (page: Page, id: number) => expect(lineMove(page, id)).toHaveAttribute('data-label', /./);
const pgn = (page: Page) => page.getByLabel('PGN', { exact: true });
const coach = (page: Page, part: 'tag' | 'title' | 'text') => page.locator(`.coach-${part}`);
const engineNumber = (page: Page) => page.locator('.engine-number');
const home = (page: Page) => page.getByRole('link', { name: 'BodurFish', exact: true });

async function analyze(page: Page) {
  await button(page, 'Analyze').click();
  await expect(page.locator('cg-board')).toBeVisible();
}

async function loadFen(page: Page, text: string) {
  await fen(page).fill(text);
  await button(page, 'Load').click();
}

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

test('Analyze opens a board with the engine and no game', async ({ page }) => {
  await analyze(page);
  await expect(fen(page)).toHaveValue(START);
  await expect(pgn(page)).toHaveValue('');
  await expect(coach(page, 'title')).toHaveText('Your move');
  await expect(coach(page, 'tag')).toHaveText('Analysis');
  await expect(coach(page, 'text')).toHaveText('Play a move for either side and I will tell you what I think of it. '
    + 'Press Review to have the whole line reviewed.');
  await expect(page.locator('.opening')).toHaveText('Analysis board');
  await expect(button(page, 'Analyze')).toHaveAttribute('aria-current', 'page');
  await expect(engineNumber(page)).toHaveText(NUMBER);
  await expect(page.locator('.cg-shapes line')).toHaveCount(1);
  await expect(page.locator('.player-name')).toHaveText(['Black', 'White']);
  await expect(button(page, 'Review')).toBeDisabled();
  await click(page, 'g1');
  await expect(page.locator('cg-board .move-dest')).toHaveCount(2);
  for (const text of ['Who was winning', 'Which side were you?', 'Change side', 'Back to game', 'New game', 'Jump to next mistake']) {
    await expect(page.getByText(text, { exact: true }), text).toBeHidden();
  }
  await expect(page.getByRole('region', { name: 'Move summary' })).toBeHidden();
});

test('moves get marks, comments and branches', async ({ page }) => {
  await analyze(page);
  await playAll(page, 'e2e4 e7e5 g1f3');
  await expect(lineMoves(page)).toHaveText(['1. e4', 'e5', '2. Nf3']);
  for (const id of [1, 2, 3]) await label(page, id);
  await expect(coach(page, 'tag')).toHaveText('2. Nf3: book');
  await expect(pgn(page)).toHaveValue('1. e4 e5 2. Nf3');
  await page.keyboard.press('ArrowLeft');
  await expect(pgn(page)).toHaveValue('1. e4 e5');
  await playAll(page, 'f1c4');
  await expect(lineMoves(page)).toHaveText(['1. e4', 'e5', '2. Nf3', '2. Bc4']);
  await expect(page.locator('.line')).toHaveCount(2);
  const [line, branch] = [(await lineMove(page, 1).boundingBox())!, (await lineMove(page, 4).boundingBox())!];
  expect(branch.x).toBeGreaterThan(line.x + 5);
  await label(page, 4);
  await lineMove(page, 4).click({ button: 'right' });
  await button(page, 'Delete move').click();
  await expect(lineMoves(page)).toHaveText(['1. e4', 'e5', '2. Nf3']);
  await expect(pgn(page)).toHaveValue('1. e4 e5');
});

test('the step buttons walk from the start through the line', async ({ page }) => {
  await analyze(page);
  await expect(button(page, 'Next move')).toBeDisabled();
  await playAll(page, 'e2e4 e7e5');
  await page.keyboard.press('Home');
  await expect(fen(page)).toHaveValue(START);
  await expect(coach(page, 'title')).toHaveText('Your move');
  await expect(engineNumber(page)).toHaveText(NUMBER);
  await button(page, 'Next move').click();
  await button(page, 'Next move').click();
  await expect(lineMove(page, 2)).toHaveAttribute('aria-current', 'step');
  await expect(button(page, 'Next move')).toBeDisabled();
  await button(page, 'First move').click();
  await button(page, 'Last move').click();
  await expect(lineMove(page, 2)).toHaveAttribute('aria-current', 'step');
});

test('a pasted FEN opens that position', async ({ page }) => {
  await analyze(page);
  await playAll(page, 'e2e4');
  await loadFen(page, ' 4k3/8/8/8/8/8/8/4K2R b K - 5 23 ');
  await expect(lineMoves(page)).toHaveCount(0);
  await expect(fen(page)).toHaveValue('4k3/8/8/8/8/8/8/4K2R b K - 5 23');
  await expect(coach(page, 'title')).toHaveText('Your move');
  await playAll(page, 'e8d7');
  await expect(lineMoves(page)).toHaveText(['23… Kd7']);
  await expect(pgn(page)).toHaveValue('[SetUp "1"] [FEN "4k3/8/8/8/8/8/8/4K2R b K - 5 23"] 23... Kd7');
  await label(page, 1);
  await expect(coach(page, 'tag')).toHaveText(/^23… Kd7: /);
});

test('Enter loads the FEN, and the position on the board is not loaded again', async ({ page }) => {
  await analyze(page);
  await playAll(page, 'e2e4');
  await button(page, 'Load').click();
  await expect(lineMoves(page)).toHaveText(['1. e4']);
  await fen(page).fill('4k3/8/8/8/8/8/8/4K2R w K - 0 1');
  await fen(page).press('Enter');
  await expect(lineMoves(page)).toHaveCount(0);
});

test('a FEN that cannot be analyzed leaves the board alone', async ({ page }) => {
  await analyze(page);
  await playAll(page, 'e2e4');
  await loadFen(page, '4k3/8/8/8/8/8/4Q3/4K3 w - - 0 1');
  await expect(page.getByRole('alert')).toHaveText(BAD_FEN);
  await expect(fen(page)).toHaveValue('4k3/8/8/8/8/8/4Q3/4K3 w - - 0 1');
  await expect(lineMoves(page)).toHaveText(['1. e4']);
  await loadFen(page, '4k3/8/8/8/8/8/8/4K2R w K - 0 1');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(lineMoves(page)).toHaveCount(0);
});

test('a finished position shows its result', async ({ page }) => {
  await page.route('**/engine/*', route => route.abort());
  await analyze(page);
  await expect(page.getByText(/^The engine stopped/)).toBeVisible();
  await loadFen(page, 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3');
  await expect(page.locator('.engine-words')).toHaveText('Black won');
  await expect(coach(page, 'title')).toHaveText('The game is over here');
  await expect(page.getByText(/^The engine stopped/)).toBeHidden();
  await expect(page.locator('cg-board square.check')).toHaveCount(1);
  await play(page, 'e2', 'e4');
  await expect(page.locator('cg-board .selected')).toHaveCount(0);
  await expect(lineMoves(page)).toHaveCount(0);
});

test('a missed mate on the first move is named', async ({ page }) => {
  await analyze(page);
  await loadFen(page, '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1');
  await playAll(page, 'g1f1');
  await label(page, 1);
  await expect(coach(page, 'text')).toContainText('mate');
  await expect(coach(page, 'text')).toContainText('Ra8#');
});

test('BodurFish leads to the main page from everywhere', async ({ page }) => {
  await analyze(page);
  await playAll(page, 'e2e4');
  await home(page).click();
  await expect(page.getByLabel('Player name')).toBeVisible();
  await expect(page.locator('cg-board')).toBeHidden();
  await expect(button(page, 'Analyze')).not.toHaveAttribute('aria-current', /./);
  await expect(page.locator('.reviews li')).toHaveCount(0);        // an analysis is not saved
  await analyze(page);
  await expect(lineMoves(page)).toHaveCount(0);
  await expect(fen(page)).toHaveValue(START);
  await home(page).click();
  await pastePgn(page, GAME);
  await expect(page.locator('[data-ply]:visible')).toHaveCount(4);
  await expect(fen(page)).not.toBeEditable();
  await expect(button(page, 'Load')).toBeHidden();
  await home(page).click();
  await expect(page.getByLabel('Player name')).toBeVisible();
});

test('Analyze while the board is open keeps the line', async ({ page }) => {
  await analyze(page);
  await playAll(page, 'e2e4');
  await button(page, 'Analyze').click();
  await expect(lineMoves(page)).toHaveText(['1. e4']);
});

test('leaving while the engine thinks stops it', async ({ page }) => {
  const sent = await recordCommands(page);
  const release = await holdEngine(page);
  await analyze(page);
  await playAll(page, 'b2b4');
  await expect(engineNumber(page)).toHaveText('…');
  await home(page).click();
  release();
  await page.waitForTimeout(1500);                             // the engine starts, but has nothing to do
  expect((await sent()).filter(c => c.startsWith('go '))).toEqual([]);
  await pastePgn(page, GAME);
  await expect(page.locator('[data-ply]:visible')).toHaveCount(4);
  await expect(lineMoves(page)).toHaveCount(0);
  await expect(fen(page)).toHaveValue(START);
  await expect(engineNumber(page)).toHaveText(NUMBER);
  await expect(page.locator('.cg-shapes line')).toHaveCount(0);
  await expect(page.locator('[data-ply="1"]')).toHaveAttribute('data-label', 'Book');
  await expect(page.getByRole('heading', { name: 'Who was winning' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Move summary' })).toBeVisible();
});

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Load a PGN' });
const gameMoves = (page: Page) => page.locator('[data-ply]:visible');
const chooseFile = (page: Page, text: string) => page.getByLabel('Choose a PGN file')
  .setInputFiles({ name: 'games.pgn', mimeType: 'text/plain', buffer: Buffer.from(text) });

test('a pasted PGN opens on the board, and Review reviews it', async ({ page }) => {
  await loadPgn(page, GAME);
  await expect(dialog(page)).toBeHidden();
  await expect(gameMoves(page)).toHaveCount(0);
  await expect(lineMoves(page)).toHaveText(['1. e4', 'e5', '2. Nf3', 'Nc6']);
  await expect(page.locator('.player-name')).toHaveText(['Bob', 'Ann']);
  await expect(coach(page, 'title')).toHaveText('Your game is on the board');
  await expect(fen(page)).toHaveValue(START);
  await expect(engineNumber(page)).toHaveText(NUMBER);
  await expect(page.locator('[data-line][data-label]')).toHaveCount(0);      // not analyzed before it is asked for
  await button(page, 'Next move').click();
  await label(page, 1);
  await button(page, 'Review').click();
  await expect(gameMoves(page)).toHaveCount(4);
  await expect(page.getByRole('heading', { name: 'Who was winning' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Move summary' })).toBeVisible();
  await expect(page.locator('.accuracy')).toHaveCount(2);
  await expect(button(page, 'New game')).toBeVisible();
  await expect(button(page, 'Review')).toBeHidden();
  await expect(button(page, 'Load a PGN')).toBeHidden();
  await expect(button(page, 'Analyze')).not.toHaveAttribute('aria-current', /./);
  await openPgnDialog(page);                                   // for the next game it is empty again
  await expect(page.getByLabel('Paste a PGN')).toHaveValue('');
});

test('a bad PGN keeps the dialog and the text', async ({ page }) => {
  const bad = '1. e4 e5 2. Ke3 *';
  await loadPgn(page, bad);
  await expect(dialog(page).getByRole('alert')).toHaveText('This game could not be read. Check that it is a complete PGN.');
  await expect(page.getByLabel('Paste a PGN')).toHaveValue(bad);
  await button(page, 'Close').click();
  await button(page, 'Load a PGN').click();
  await expect(dialog(page).getByRole('alert')).toHaveCount(0);
  await expect(page.getByLabel('Paste a PGN')).toHaveValue(bad);
});

test('a file with two games asks which one to open', async ({ page }) => {
  const other = '[White "Cat"]\n[Black "Dan"]\n[Date "2024.01.02"]\n[Result "0-1"]\n\n1. d4 d5 0-1\n';
  await openPgnDialog(page);
  await chooseFile(page, `${GAME}\n${other}`);
  await expect(page.getByRole('button', { name: /Ann vs Bob/ })).toBeVisible();
  await page.getByRole('button', { name: /Cat vs Dan/ }).click();
  await expect(dialog(page)).toBeHidden();
  await expect(lineMoves(page)).toHaveText(['1. d4', 'd5']);
  await expect(page.locator('.player-name')).toHaveText(['Dan', 'Cat']);
});

test('a list of many games scrolls inside the dialog on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await openPgnDialog(page);
  await chooseFile(page, Array.from({ length: 60 }, (_, i) => GAME.replace('Ann', `Ann${i}`)).join('\n'));
  await expect(dialog(page).locator('.games li')).toHaveCount(50);
  await button(page, 'Show more games').click();
  await expect(dialog(page).locator('.games li')).toHaveCount(60);
  const box = (await dialog(page).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(360);
  expect(box.y + box.height).toBeLessThanOrEqual(640);
  await page.getByRole('button', { name: /^Ann59 vs Bob/ }).click();
  await expect(lineMoves(page)).toHaveCount(4);
});

test('Escape closes the dialog and keeps the analysis', async ({ page }) => {
  await analyze(page);
  await playAll(page, 'e2e4');
  await button(page, 'Load a PGN').press('Enter');             // a click gives a button no focus in Safari
  await expect(page.getByLabel('Paste a PGN')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await expect(lineMoves(page)).toHaveText(['1. e4']);
  await expect(button(page, 'Load a PGN')).toBeFocused();
});

test('keys in the dialog do not step the board', async ({ page }) => {
  await analyze(page);
  await playAll(page, 'e2e4');
  const before = await fen(page).inputValue();
  await button(page, 'Load a PGN').click();
  await button(page, 'Open on board').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(fen(page)).toHaveValue(before);
});

test('moves played by hand are reviewed and saved', async ({ page }) => {
  await analyze(page);
  await playAll(page, 'f2f3 e7e5 g2g4 d8h4');
  await page.keyboard.press('Home');                           // the whole line is reviewed from any place in it
  await button(page, 'Review').click();
  await expect(gameMoves(page)).toHaveCount(4);
  await expect(page.locator('.accuracy')).toHaveCount(2);
  await expect(page.locator('[data-ply="3"]')).toHaveAttribute('data-label', 'Blunder');
  const count = (name: string) => page.getByRole('region', { name: 'Move summary' })
    .getByRole('row').filter({ has: page.getByRole('rowheader', { name, exact: true }) }).locator('.count');
  await expect(count('Blunder')).toHaveText(['1', '0']);
  await home(page).click();
  await expect(page.locator('.reviews li')).toHaveCount(1);
  await button(page, 'Open').click();
  await expect(gameMoves(page)).toHaveCount(4);
});

test('a line from a FEN is reviewed, with Black to move first', async ({ page }) => {
  await analyze(page);
  await loadFen(page, '6k1/5ppp/8/8/8/8/r4PPP/1R4K1 b - - 0 23');
  await playAll(page, 'a2a5 b1b8');
  await button(page, 'Review').click();
  await expect(gameMoves(page)).toHaveCount(2);
  await expect(page.locator('.opening')).toHaveText('Game from a set position');
  await expect(page.locator('.move-row')).toHaveText([/^23…Ra5\?\?$/, /^24Rb8#/]);
  await button(page, 'Black').click();
  await button(page, 'Mistakes (1)').click();
  await page.getByRole('button', { name: /Move 23, Ra5/ }).click();
  await expect(page.locator('[data-ply="1"]')).toHaveAttribute('aria-current', 'step');
  await expect(coach(page, 'tag')).toHaveText(/^23… Ra5: blunder/);
  await expect(coach(page, 'text')).toContainText('Rb8#');
  await page.keyboard.press('End');
  await expect(page.locator('[data-ply="2"]')).toHaveAttribute('aria-current', 'step');
  await expect(page.locator('.engine-words')).toHaveText('White won');
});

test('a review of a changed game does not get the names of its players', async ({ page }) => {
  await loadPgn(page, GAME);
  await button(page, 'Next move').click();
  await button(page, 'Next move').click();
  await playAll(page, 'f1c4');
  await button(page, 'Review').click();
  await expect(gameMoves(page)).toHaveCount(3);
  await expect(page.locator('.player-name')).toHaveText(['Black', 'White']);
});

test('the board comes back with its branches when the engine cannot review it', async ({ page }) => {
  await page.route('**/engine/*', route => route.abort());
  await loadPgn(page, GAME);
  await button(page, 'Next move').click();
  await button(page, 'Next move').click();
  await playAll(page, 'f1c4');
  await button(page, 'Review').click();
  await expect(page.getByText(/^The engine stopped/)).toBeVisible();
  await expect(lineMoves(page)).toHaveText(['1. e4', 'e5', '2. Nf3', '2. Bc4', '2… Nc6']);
  await expect(page.locator('[data-line="5"]')).toHaveAttribute('aria-current', 'step');
  await expect(page.locator('.player-name')).toHaveText(['Bob', 'Ann']);
  await expect(button(page, 'Review')).toBeEnabled();
});

test('Analyze leads from a review back to its board, also while it is running', async ({ page }) => {
  const release = await holdEngine(page);
  await analyze(page);
  await playAll(page, 'e2e4 e7e5');
  await button(page, 'Review').click();
  await expect(page.getByText('Starting the engine…')).toBeVisible();
  await button(page, 'Analyze').click();
  await expect(lineMoves(page)).toHaveText(['1. e4', 'e5']);
  release();
  await button(page, 'Review').click();
  await expect(gameMoves(page)).toHaveCount(2);
  await button(page, 'Analyze').click();
  await expect(lineMoves(page)).toHaveText(['1. e4', 'e5']);
  await expect(page.locator('[data-ply]')).toHaveCount(0);
  await home(page).click();                                    // leaving it for another page clears it
  await analyze(page);
  await expect(lineMoves(page)).toHaveCount(0);
});

test('the page fits a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await analyze(page);
  const overlaps = await page.evaluate(() => {
    const boxes = [...document.querySelectorAll('h1, header button, .opening, .review-columns')]
      .map(node => node.getBoundingClientRect()).filter(box => box.width > 0);
    return boxes.flatMap((a, i) => boxes.slice(i + 1).filter(b =>
      a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)).length;
  });
  expect(overlaps).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

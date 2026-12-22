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

// Square to piece ("white queen"), read from chessground's own piece elements.
const board = (page: Page) => page.evaluate(() => Object.fromEntries(
  [...document.querySelectorAll('cg-board piece')]
    .filter(p => !p.classList.contains('fading'))
    .map(p => [(p as HTMLElement & { cgKey: string }).cgKey, p.className.replace(/\b(anim|dragging)\b/g, '').trim()]),
)) as Promise<Record<string, string | undefined>>;

// The load screen shows only the rating panel until a rating is saved.
async function saveRating(page: Page) {
  await page.getByLabel('Rating (Lichess blitz)', { exact: true }).fill('1700');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByLabel('Paste a PGN')).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await saveRating(page);
});

test('reviews a pasted game', async ({ page }) => {
  test.setTimeout(180_000);
  await review(page, fixture('opera.pgn'));
  await expect(page.getByRole('progressbar')).toBeVisible();
  await expect(page.getByText('C41 Philidor Defense')).toBeVisible({ timeout: 170_000 });
  await expect(moves(page)).toHaveCount(33);
  const nxb5 = page.locator('[data-ply="19"]');
  await expect(nxb5).toContainText('Nxb5');
  await expect(nxb5).toContainText('Brilliant');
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

test('a file with two games asks which one to review', async ({ page }) => {
  const text = game('Ann', 'Bob', '1. e4 e5', '1-0') + '\n' + game('Cat', 'Dan', '1. d4 d5', '0-1');
  await page.getByLabel('Choose a PGN file').setInputFiles({ name: 'two.pgn', mimeType: 'text/plain', buffer: Buffer.from(text) });
  await expect(page.getByRole('button', { name: /Ann vs Bob/ })).toBeVisible();
  await page.getByRole('button', { name: /Cat vs Dan/ }).click();
  await expect(moves(page)).toHaveCount(2);
  await expect(page.locator('.players')).toContainText('Cat');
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
  await expect(page.locator('.players')).toContainText('Ann');

  // Longer than a full Opera review takes (19-29 s), so a review that was not stopped would come back.
  await page.waitForTimeout(40_000);
  await expect(page.locator('.players')).toContainText('Ann');
  await expect(moves(page)).toHaveCount(4);

  await page.getByRole('button', { name: 'New game' }).click();
  await expect(page.locator('.reviews li')).toHaveCount(1);
  await expect(page.locator('.reviews li')).toContainText('Ann vs Bob');
});

test('a finished review reopens after a page reload without running the engine', async ({ page }) => {
  let engineRequests = 0;
  page.on('request', r => { if (r.url().includes('stockfish')) engineRequests++; });
  await review(page, SHORT);
  await expect(moves(page)).toHaveCount(4);
  expect(engineRequests).toBeGreaterThan(0);                 // proves the counter sees the engine

  engineRequests = 0;
  await page.reload();
  const saved = page.locator('.reviews li', { hasText: 'Ann vs Bob' });
  await saved.getByRole('button', { name: 'Open' }).click();
  await expect(moves(page)).toHaveCount(4);
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  await page.keyboard.press('End');
  await expect(selected(page)).toContainText('2... Nc6');
  expect(engineRequests).toBe(0);
});

test('player names are shown as plain text', async ({ page }) => {
  const name = '<img src=x onerror=alert(1)>';
  let dialogs = 0;
  page.on('dialog', d => { dialogs++; void d.dismiss(); });
  await review(page, game(name, 'Bob', '1. e4 e5'));
  await expect(moves(page)).toHaveCount(2);
  await expect(page.locator('.players')).toContainText(name);
  await page.getByRole('button', { name: 'New game' }).click();
  await expect(page.locator('.reviews li')).toContainText(`${name} vs Bob`);
  await expect(page.locator('img')).toHaveCount(0);
  expect(dialogs).toBe(0);
});

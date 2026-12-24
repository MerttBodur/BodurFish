import { expect, test, type Page } from '@playwright/test';

const user = (blitz?: { rating: number; games: number }) =>
  JSON.stringify({ id: 'x', perfs: blitz ? { blitz } : {} });

async function mockLichess(page: Page, body: string, status = 200) {
  await page.route('https://lichess.org/api/user/*', route =>
    route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body }));
}

async function mockChesscom(page: Page, rating: number) {
  await page.route('https://api.chess.com/pub/player/*/stats', route =>
    route.fulfill({
      status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ chess_blitz: { last: { rating } } }),
    }));
}

const ratingField = (page: Page) => page.getByLabel('Rating (Lichess blitz)', { exact: true });

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

const openForm = (page: Page) => page.getByRole('button', { name: 'Set', exact: true }).click();

test('a first visit opens on Review a game', async ({ page }) => {
  await expect(page.getByLabel('Paste a PGN')).toBeVisible();
  await expect(page.getByText('Rating for other games: not set')).toBeVisible();
  await openForm(page);
  await page.getByLabel('Or pick a level').selectOption({ label: 'Club player' });
  await page.getByRole('button', { name: 'Use this level' }).click();
  await expect(ratingField(page)).toHaveValue('1700');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Rating for other games: 1700')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Rating for other games: 1700')).toBeVisible();
  await page.getByRole('button', { name: 'Change' }).click();
  await expect(page.getByRole('heading', { name: 'Your rating' })).toBeVisible();
});

test('the Lichess name fills in the blitz rating', async ({ page }) => {
  await mockLichess(page, user({ rating: 1834, games: 120 }));
  await openForm(page);
  await page.getByLabel('Lichess name').fill('somebody');
  await page.getByRole('button', { name: 'Use my Lichess rating' }).click();
  await expect(ratingField(page)).toHaveValue('1834');
});

test('the Chess.com suggestion is converted', async ({ page }) => {
  await mockChesscom(page, 1000);
  await openForm(page);
  await page.getByLabel('Chess.com name').fill('somebody');
  await page.getByRole('button', { name: 'Suggest from Chess.com' }).click();
  await expect(ratingField(page)).toHaveValue('1425');
});

test('a failed lookup explains itself and the level picker still works', async ({ page }) => {
  await mockLichess(page, user());
  await openForm(page);
  await page.getByLabel('Lichess name').fill('nobody');
  await page.getByRole('button', { name: 'Use my Lichess rating' }).click();
  await expect(page.getByText('"nobody" has no blitz rating on Lichess.')).toBeVisible();
  await page.getByLabel('Or pick a level').selectOption({ label: 'Expert' });
  await page.getByRole('button', { name: 'Use this level' }).click();
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Rating for other games: 2300')).toBeVisible();
});

test('a rating out of range is refused', async ({ page }) => {
  await openForm(page);
  await ratingField(page).fill('5000');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Enter a whole number from 400 to 3300.')).toBeVisible();
  await expect(page.getByLabel('Paste a PGN')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Rating for other games: not set')).toBeVisible();
});

test('a name found with Find games survives changing the rating', async ({ page }) => {
  await page.route('https://lichess.org/api/games/user/*', route => route.fulfill({
    status: 200, contentType: 'application/x-chess-pgn', headers: { 'access-control-allow-origin': '*' },
    body: '[White "magnus"]\n[Black "Bob"]\n[Date "2024.01.02"]\n[Result "1-0"]\n\n1. e4 e5 1-0\n\n'
      + '[White "Cat"]\n[Black "magnus"]\n[Date "2024.01.03"]\n[Result "0-1"]\n\n1. d4 d5 0-1\n',
  }));
  await mockLichess(page, user());
  await openForm(page);
  await ratingField(page).fill('1700');
  await page.getByRole('button', { name: 'Save' }).click();
  await page.getByLabel('Player name').fill('magnus');
  await page.getByRole('button', { name: 'Find games' }).click();
  await page.getByRole('button', { name: /^Other 2 games/ }).click();
  await expect(page.getByRole('button', { name: /against Bob, as White/ })).toBeVisible();
  await page.getByRole('button', { name: 'Change' }).click();
  await ratingField(page).fill('1800');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Rating for other games: 1800')).toBeVisible();
  await page.reload();
  const saved = await page.evaluate(() => localStorage.getItem('bodurfish.profile'));
  expect(JSON.parse(saved!)).toMatchObject({ rating: 1800, names: ['magnus'] });
});

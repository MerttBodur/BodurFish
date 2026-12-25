// The bottom of every page: the privacy text, the credits and the license notices.
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { button, openings } from './support';

const versionOf = (name: string): string => JSON.parse(readFileSync(`node_modules/${name}/package.json`, 'utf8')).version;

test.beforeEach(({ page }) => page.goto('./'));

test('the privacy promise is on every page', async ({ page }) => {
  const promise = page.getByText('BodurFish has no accounts, no cookies, no ads and no tracking.');
  await expect(promise).toBeVisible();
  await button(page, 'Analyze').click();
  await expect(promise).toBeVisible();
  await openings(page);
  await expect(promise).toBeVisible();
});

test('the full privacy text opens on a click', async ({ page }) => {
  const footer = page.locator('footer');
  const heading = footer.getByRole('heading', { name: 'How to delete your data' });
  await expect(heading).toBeHidden();
  await footer.getByText('How BodurFish handles your data').click();
  await expect(heading).toBeVisible();
  for (const name of ['What stays in your browser', 'What is sent when you look for a player', 'Visiting this site', 'Questions']) {
    await expect(footer.getByRole('heading', { name })).toBeVisible();
  }
  await expect(footer.getByRole('link', { name: 'Lichess privacy policy' })).toHaveAttribute('href', 'https://lichess.org/privacy');
  await expect(footer.getByRole('link', { name: 'Chess.com privacy policy' }))
    .toHaveAttribute('href', 'https://www.chess.com/legal/privacy');
});

test('the open privacy text fits the screen', async ({ page }) => {
  await page.locator('footer').getByText('How BodurFish handles your data').click();
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(extra).toBeLessThanOrEqual(0);
});

test('the site really sets no cookies', async ({ page, context }) => {
  await button(page, 'Analyze').click();
  await openings(page);
  expect(await context.cookies()).toEqual([]);
});

test('the footer says that BodurFish is independent', async ({ page }) => {
  await expect(page.locator('footer')).toContainText('BodurFish is not affiliated with Stockfish, Lichess or Chess.com.');
});

test('the footer links the source code of the Stockfish version in use', async ({ page }) => {
  await expect(page.getByRole('link', { name: 'Stockfish source code' }))
    .toHaveAttribute('href', `https://github.com/nmrugg/stockfish.js/tree/v${versionOf('stockfish')}`);
});

test('the license notices of the libraries come with the site', async ({ page, request }) => {
  const href = await page.getByRole('link', { name: 'license notices' }).getAttribute('href');
  const response = await request.get(new URL(href!, page.url()).href);
  expect(response.ok()).toBe(true);
  const text = await response.text();
  for (const notice of ['Jeff Hlywa', 'Jake Archibald', 'Microsoft Corporation', 'The Rubik Project Authors',
    'SIL OPEN FONT LICENSE', 'Permission is hereby granted', `chessground ${versionOf('chessground')}`]) {
    expect(text).toContain(notice);
  }
});

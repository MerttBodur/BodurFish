// The links at the bottom of every page, and the page they lead to: the credits, the license notices and the privacy text.
import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { button, openings } from './support';

const versionOf = (name: string): string => JSON.parse(readFileSync(`node_modules/${name}/package.json`, 'utf8')).version;
const footerLink = (page: Page, name: string) => page.locator('footer').getByRole('link', { name, exact: true });

/** The text of a file that the licenses page links to. */
async function linkedText(page: Page, name: string): Promise<string> {
  const href = await page.getByRole('link', { name, exact: true }).first().getAttribute('href');
  const response = await page.request.get(new URL(href!, page.url()).href);
  expect(response.ok()).toBe(true);
  return response.text();
}

test.describe('the bottom of every page', () => {
  test.beforeEach(({ page }) => page.goto('./'));

  test('links to the licenses and the privacy text only', async ({ page }) => {
    const check = async () => {
      await expect(footerLink(page, 'Licenses')).toHaveAttribute('href', 'licenses.html');
      await expect(footerLink(page, 'Privacy')).toHaveAttribute('href', 'licenses.html#privacy');
      await expect(page.locator('footer').getByRole('link')).toHaveCount(2);
    };
    await check();
    await button(page, 'Analyze').click();
    await check();
    await openings(page);
    await check();
  });

  test('the licenses open in a new tab, so a review is not lost', async ({ page }) => {
    const opened = page.waitForEvent('popup');
    await footerLink(page, 'Licenses').click();
    const licenses = await opened;
    await expect(licenses.getByRole('heading', { name: 'Licenses', exact: true })).toBeVisible();
    await expect(footerLink(page, 'Licenses')).toBeVisible();
  });

  test('the site really sets no cookies', async ({ page, context }) => {
    await button(page, 'Analyze').click();
    await openings(page);
    await page.goto('./licenses.html');
    expect(await context.cookies()).toEqual([]);
  });
});

test.describe('the licenses page', () => {
  test.beforeEach(({ page }) => page.goto('./licenses.html'));

  test('leads back to the main page', async ({ page }) => {
    await page.getByRole('link', { name: 'BodurFish', exact: true }).click();
    await expect(button(page, 'Find games')).toBeVisible();
  });

  test('names the license of BodurFish, its copyright and that there is no warranty', async ({ page }) => {
    const main = page.locator('main');
    await expect(main).toContainText('Copyright © 2026 the BodurFish authors');
    await expect(main).toContainText('AGPL-3.0-or-later');
    await expect(main).toContainText('without any warranty');
    await expect(main).toContainText('BodurFish is not affiliated with Stockfish, Lichess or Chess.com.');
    expect(await linkedText(page, 'AGPL-3.0-or-later')).toContain('GNU AFFERO GENERAL PUBLIC LICENSE');
  });

  test('credits everything that BodurFish is made of', async ({ page }) => {
    for (const [name, href] of [
      ['Maia-3', 'https://github.com/CSSLab/maia3'],
      ['ONNX Runtime', 'https://github.com/microsoft/onnxruntime'],
      ['chessground', 'https://github.com/lichess-org/chessground'],
      ['chess.js', 'https://github.com/jhlywa/chess.js'],
      ['idb', 'https://github.com/jakearchibald/idb'],
      ['lichess-puzzler', 'https://github.com/ornicar/lichess-puzzler'],
      ['Lichess opening list', 'https://github.com/lichess-org/chess-openings'],
      ['Enigmahack', 'https://github.com/Enigmahack'],
      ['Rubik', 'https://github.com/googlefonts/rubik'],
      ['Chess Opening Theory', 'https://en.wikibooks.org/wiki/Chess_Opening_Theory'],
      ['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'],
    ]) {
      await expect(page.getByRole('link', { name, exact: true })).toHaveAttribute('href', href);
    }
  });

  test('links the source code of BodurFish', async ({ page }) => {
    await expect(page.getByRole('link', { name: 'source code of BodurFish' }))
      .toHaveAttribute('href', 'https://github.com/MerttBodur/BodurFish');
  });

  test('links the source code of the Stockfish version and the Maia-3 model in use', async ({ page }) => {
    await expect(page.getByRole('link', { name: 'Stockfish source code' }))
      .toHaveAttribute('href', `https://github.com/nmrugg/stockfish.js/tree/v${versionOf('stockfish')}`);
    const revision = /maia3-onnx\/resolve\/(\w+)\//.exec(readFileSync('scripts/fetch-maia.mjs', 'utf8'))![1];
    await expect(page.getByRole('link', { name: 'Maia-3 model files' }))
      .toHaveAttribute('href', `https://huggingface.co/bqrio/maia3-onnx/tree/${revision}`);
  });

  test('the license notices of the libraries come with the site', async ({ page }) => {
    const text = await linkedText(page, 'license notices');
    for (const notice of ['Jeff Hlywa', 'Jake Archibald', 'Microsoft Corporation', 'The Rubik Project Authors',
      'SIL OPEN FONT LICENSE', 'Permission is hereby granted', `chessground ${versionOf('chessground')}`,
      // Libraries inside the ONNX Runtime .wasm file.
      'protocolbuffers/protobuf', 'abseil-cpp', 'Eigen']) {
      expect(text).toContain(notice);
    }
    expect(await linkedText(page, 'GPL-3.0')).toContain('GNU GENERAL PUBLIC LICENSE');
  });

  test('the whole privacy text is there', async ({ page }) => {
    const privacy = page.locator('#privacy');
    await expect(privacy).toContainText('BodurFish has no accounts, no cookies, no ads and no tracking.');
    for (const name of ['What stays in your browser', 'What is sent when you look for a player', 'Visiting this site',
      'How to delete your data', 'Questions']) {
      await expect(privacy.getByRole('heading', { name })).toBeVisible();
    }
    await expect(privacy.getByRole('link', { name: 'Lichess privacy policy' })).toHaveAttribute('href', 'https://lichess.org/privacy');
    await expect(privacy.getByRole('link', { name: 'Chess.com privacy policy' }))
      .toHaveAttribute('href', 'https://www.chess.com/legal/privacy');
  });

  test('fits the screen', async ({ page }) => {
    const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(extra).toBeLessThanOrEqual(0);
  });
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('the licenses page can be read', async ({ page }) => {
    await page.goto('./licenses.html');
    await expect(page.getByRole('heading', { name: 'Licenses', exact: true })).toBeVisible();
    await expect(page.locator('#privacy')).toBeVisible();
  });
});

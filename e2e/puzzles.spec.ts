import { expect, test, type Page } from '@playwright/test';
import { Chess } from 'chess.js';
import { readFileSync } from 'node:fs';
import { readPuzzle, type PuzzleData } from '../src/core/puzzles';
import { button, play } from './support';

const loadCatalog = (name: string): PuzzleData[] =>
  JSON.parse(readFileSync(new URL('../src/data/puzzles/' + name + '.json', import.meta.url), 'utf8'));
const catalog = loadCatalog('lichess');
const generated = loadCatalog('bodurfish');
const target = readPuzzle(catalog.find(puzzle => puzzle.categories.includes('endgame')
  && puzzle.categories.includes('fork') && puzzle.line.length >= 3)!);
const status = (page: Page) => page.locator('.puzzle-message:visible');
const move = (page: Page, uci: string) => play(page, uci.slice(0, 2), uci.slice(2, 4));
const card = (page: Page, name: string) => page.locator('.puzzle-card').filter({ hasText: name });
const board = (page: Page) => page.getByRole('group', { name: /^Puzzle board/ });

test.beforeEach(async ({ page }) => {
  await page.route('**/engine/**', route => route.abort());
  await page.goto('./');
});

async function chooseTarget(page: Page, selected = target) {
  await page.evaluate(({ finish, id }) => {
    localStorage.setItem('bodurfish.puzzles', JSON.stringify(finish.filter(other => other !== id)));
  }, { id: selected.data.id, finish: [...catalog, ...generated].map(item => item.id) });
  await button(page, 'Puzzles').click();
  await card(page, 'Endgame').click();
  await expect(board(page)).toHaveAttribute('aria-label', 'Puzzle board after ' + selected.setup.san);
}

test('solves an overlapping puzzle with the engine blocked and keeps completion after reload', async ({ page }) => {
  await chooseTarget(page);
  const expected = target.moves[0];
  const wrong = new Chess(expected.before).moves({ verbose: true })
    .find(candidate => candidate.lan !== expected.lan && !candidate.san.endsWith('#') && !candidate.promotion)!;
  await move(page, wrong.lan);
  await expect(status(page)).toHaveText('Try another move.');
  await expect(board(page)).toHaveAttribute('aria-label', 'Puzzle board after ' + target.setup.san);
  for (const [index, played] of target.moves.entries()) {
    if (index % 2 !== 0) continue;
    await move(page, played.lan);
    if (index + 1 < target.moves.length) {
      await expect(board(page)).toHaveAttribute('aria-label', 'Puzzle board after ' + target.moves[index + 1].san);
    }
  }
  await expect(status(page)).toHaveText('Solved.');
  await page.reload();
  await button(page, 'Puzzles').click();
  const forkTotal = catalog.filter(item => item.categories.includes('fork')).length
    + generated.filter(item => item.categories.includes('fork')).length;
  await expect(card(page, 'Fork')).toContainText(forkTotal + ' of ' + forkTotal + ' solved');
});

test('stops a pending reply when leaving and revealing alone leaves the puzzle unsolved', async ({ page }) => {
  await chooseTarget(page);
  await move(page, target.moves[0].lan);
  await button(page, 'Analyze').click();
  await expect(page.getByLabel('FEN')).toBeVisible();
  await button(page, 'Puzzles').click();
  await card(page, 'Endgame').click();
  await expect(board(page)).toHaveAttribute('aria-label', 'Puzzle board after ' + target.setup.san);
  await button(page, 'Show solution').click();
  await expect(status(page)).toHaveText('Solution shown.');
  await expect(page.locator('.puzzle-solution')).toContainText(target.moves.at(-1)!.san);
  await button(page, 'All categories').click();
  const endTotal = catalog.filter(item => item.categories.includes('endgame')).length
    + generated.filter(item => item.categories.includes('endgame')).length;
  await expect(card(page, 'Endgame')).toContainText((endTotal - 1) + ' of ' + endTotal + ' solved');
});


test('chooses a knight on the published underpromotion puzzle', async ({ page }) => {
  const promoted = readPuzzle(generated.find(item => item.origin === 'stockfish'
    && item.categories.includes('endgame') && item.line[0].endsWith('n'))!);
  await chooseTarget(page, promoted);
  await move(page, promoted.moves[0].lan);
  await page.getByRole('group', { name: 'Promote to' }).getByRole('button', { name: 'Knight' }).click();
  await expect(board(page)).toHaveAttribute('aria-label', 'Puzzle board after ' + promoted.moves[1].san);
});

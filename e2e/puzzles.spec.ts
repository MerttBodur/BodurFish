import { expect, test, type Page } from '@playwright/test';
import { Chess } from 'chess.js';
import { readFileSync } from 'node:fs';
import { pieceName } from '../src/core/board';
import { readPuzzle, type PuzzleData } from '../src/core/puzzles';
import { button, play } from './support';

const loadCatalog = (name: string): PuzzleData[] =>
  JSON.parse(readFileSync(new URL('../src/data/puzzles/' + name + '.json', import.meta.url), 'utf8'));
const catalog = loadCatalog('lichess');
const generated = loadCatalog('bodurfish');
const target = readPuzzle(catalog.find(puzzle => puzzle.categories.includes('endgame')
  && puzzle.categories.includes('fork') && puzzle.line.length >= 3)!);
const status = (page: Page) => page.locator('.puzzle-message:visible');
const hintText = (page: Page) => page.locator('.puzzle-hint');
const move = (page: Page, uci: string) => play(page, uci.slice(0, 2), uci.slice(2, 4));
const card = (page: Page, name: string) =>
  page.locator('.puzzle-card', { has: page.locator(`strong:text-is("${name}")`) });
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

test('uses both hints, solves with the engine blocked, and keeps completion after reload', async ({ page }) => {
  await chooseTarget(page);
  const expected = target.moves[0];
  const hint = button(page, 'Hint');
  const ring = board(page).locator('svg.cg-shapes circle');
  const arrow = board(page).locator('svg.cg-shapes line');
  await expect(page.locator('.puzzle-details')).toHaveText(target.data.difficulty);
  await expect(page.locator('.puzzle-panel')).not.toContainText(/Lichess|BodurFish/);
  await hint.click();
  await expect(hintText(page)).toHaveText('Move the ' + pieceName(expected.piece) + ' on ' + expected.from + '.');
  await expect(ring).toHaveCount(1);
  await expect(arrow).toHaveCount(0);
  await expect(board(page)).toHaveAttribute('aria-label', 'Puzzle board after ' + target.setup.san);

  const wrong = new Chess(expected.before).moves({ verbose: true })
    .find(candidate => candidate.lan !== expected.lan && !candidate.san.endsWith('#') && !candidate.promotion)!;
  await move(page, wrong.lan);
  await expect(status(page)).toHaveText('Try another move.');
  await expect(ring).toHaveCount(1);
  await expect(board(page)).toHaveAttribute('aria-label', 'Puzzle board after ' + target.setup.san);
  await hint.click();
  await expect(hintText(page)).toHaveText('Next move: ' + expected.san);
  await expect(ring).toHaveCount(0);
  await expect(arrow).toHaveCount(1);
  await expect(board(page)).toHaveAttribute('aria-label', 'Puzzle board after ' + target.setup.san);

  for (const [index, played] of target.moves.entries()) {
    if (index % 2 !== 0) continue;
    await move(page, played.lan);
    if (index + 1 < target.moves.length) {
      await expect(board(page)).toHaveAttribute('aria-label', 'Puzzle board after ' + target.moves[index + 1].san);
      await expect(hintText(page)).toBeEmpty();
      await expect(arrow).toHaveCount(0);
      await expect(hint).toBeEnabled();
    }
  }
  await expect(status(page)).toHaveText('Solved.');
  await expect(hint).toBeDisabled();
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
  const hint = button(page, 'Hint');
  await hint.click();
  await expect(hintText(page)).not.toBeEmpty();
  await button(page, 'Show solution').click();
  await expect(status(page)).toHaveText('Solution shown.');
  await expect(hintText(page)).toBeEmpty();
  await expect(hint).toBeDisabled();
  await expect(page.locator('.puzzle-solution')).toContainText(target.moves.at(-1)!.san);
  await button(page, 'All categories').click();
  const endTotal = catalog.filter(item => item.categories.includes('endgame')).length
    + generated.filter(item => item.categories.includes('endgame')).length;
  await expect(card(page, 'Endgame')).toContainText((endTotal - 1) + ' of ' + endTotal + ' solved');
});

test('lists the new category groups and resets hints on difficulty and puzzle changes', async ({ page }) => {
  await chooseTarget(page);
  const hint = button(page, 'Hint');
  await hint.click();
  await page.getByLabel('Difficulty').selectOption(target.data.difficulty);
  await expect(hintText(page)).toBeEmpty();
  await hint.click();
  await button(page, 'Next puzzle').click();
  await expect(hintText(page)).toBeEmpty();
  await button(page, 'All categories').click();
  for (const [label, count] of [['Endgame variations', 7], ['More Tactics', 9]] as const) {
    const group = page.locator('.puzzles section', { has: page.getByRole('heading', { name: label, exact: true }) });
    await expect(group.locator('.puzzle-card:enabled')).toHaveCount(count);
  }
});

test('chooses a knight on the published underpromotion puzzle', async ({ page }) => {
  const promoted = readPuzzle(generated.find(item => item.origin === 'stockfish'
    && item.categories.includes('endgame') && item.line[0].endsWith('n'))!);
  await chooseTarget(page, promoted);
  await expect(page.locator('.puzzle-details')).toHaveText(promoted.data.difficulty);
  await expect(page.locator('.puzzle-panel')).not.toContainText(/Stockfish|BodurFish/);
  await button(page, 'Hint').click();
  await button(page, 'Hint').click();
  await expect(hintText(page)).toHaveText('Next move: ' + promoted.moves[0].san);
  await move(page, promoted.moves[0].lan);
  await page.getByRole('group', { name: 'Promote to' }).getByRole('button', { name: 'Knight' }).click();
  await expect(board(page)).toHaveAttribute('aria-label', 'Puzzle board after ' + promoted.moves[1].san);
});

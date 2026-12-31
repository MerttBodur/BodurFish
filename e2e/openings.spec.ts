import { expect, test, type Page } from '@playwright/test';
import { button, card, choice, fen, holdEngine, lesson, openings, play } from './support';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const MAIN = 'e2e4 g1f3 f1c4 c2c3 d2d3'.split(' ');

const panel = (page: Page) => page.locator('.lesson-panel');
const now = (page: Page) => page.locator('.lesson-now');
const other = (page: Page) => page.locator('.lesson-other');
const verdict = (page: Page) => page.locator('.lesson-verdict');
const arrow = (page: Page) => page.locator('.lesson .cg-shapes line');
const plan = (page: Page) => page.getByRole('heading', { name: 'The plan' });
const board = (page: Page) => page.locator('.lesson > .board-frame');

const move = (page: Page, uci: string) => play(page, uci.slice(0, 2), uci.slice(2, 4));

/** Plays the lesson to its end with the button. */
async function finish(page: Page, moves: number) {
  for (let i = 0; i < moves; i++) {
    const next = button(page, 'Play it for me');
    await expect(next).toHaveAttribute('aria-disabled', 'false');
    await next.click();
  }
  await expect(plan(page)).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

test('the main idea can be played to its end', async ({ page }) => {
  await lesson(page, 'Italian Game', 'The main idea');
  await expect(panel(page).getByRole('heading', { level: 2 })).toHaveText('Italian Game · The main idea');
  await expect(now(page)).toHaveText('Now play e4.');
  await expect(arrow(page)).toHaveCount(1);
  await expect(page.locator('.lesson-count')).toHaveText('Move 1 of 5');
  await move(page, 'e2e4');
  await expect(now(page)).toHaveText('Now play Nf3.');
  await expect(page.locator('.lesson-said')).toHaveText([/^You: e4\. The pawn takes space/, /^Black: e5\. Black takes/]);
  await expect(page.locator('.lesson-count')).toHaveText('Move 2 of 5');
  for (const [i, uci] of MAIN.slice(1).entries()) {
    await move(page, uci);
    if (i < 3) await expect(page.locator('.lesson-count')).toHaveText(`Move ${i + 3} of 5`);
    await expect(i < 3 ? arrow(page) : plan(page)).toHaveCount(1);
  }
  await expect(plan(page)).toBeVisible();
  await expect(page.locator('.lesson-watch')).toHaveText(/^Watch out: /);
  await expect(arrow(page)).toHaveCount(0);
  await expect(button(page, 'Play it for me')).toBeHidden();
  await expect(now(page)).toBeHidden();
});

test('the first arrow goes from square to square', async ({ page }) => {
  await lesson(page, 'Italian Game', 'The main idea');
  // chessground counts from the middle of the board: e2 is half a square to the right and 2.5 squares down.
  await expect(arrow(page)).toHaveAttribute('x1', '0.5');
  await expect(arrow(page)).toHaveAttribute('y1', '2.5');
  await expect(arrow(page)).toHaveAttribute('x2', /^0\.5/);
});

test('the top of the page keeps one row on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const [analyze, open] = await Promise.all(['Analyze', 'Openings'].map(name => button(page, name).boundingBox()));
  expect(open!.y).toBe(analyze!.y);
});

test('a different move is commented at once and goes back', async ({ page }) => {
  await holdEngine(page);
  await lesson(page, 'Italian Game', 'The main idea');
  await move(page, 'h2h4');
  await expect(other(page)).toContainText(/^h4 .+\./, { timeout: 1000 });
  await expect(other(page)).toContainText('In this lesson the move is e4.');
  await expect(board(page)).toHaveAttribute('aria-label', 'Board at the starting position');
  await expect(arrow(page)).toHaveCount(1);
  await expect(now(page)).toHaveText('Now play e4.');
  await move(page, 'e2e4');
  await expect(other(page)).toBeHidden();
});

test('a mistake gets its verdict later, without a better move', async ({ page }) => {
  await lesson(page, 'Italian Game', 'The main idea');
  await move(page, 'e2e4');
  await expect(now(page)).toHaveText('Now play Nf3.');
  await move(page, 'f1a6');
  await expect(other(page)).toContainText(/^Ba6 /);
  await expect(verdict(page)).toHaveText(/^It is a mistake\. .*bishop/);
  await expect(other(page)).not.toContainText(/was better|best move|was best|stronger/);
});

test('another theory move is named and gets no verdict', async ({ page }) => {
  await lesson(page, 'Italian Game', 'The main idea');
  await move(page, 'd2d4');
  await expect(other(page)).toContainText("That is theory too: Queen's Pawn Game.");
  await expect(board(page)).toHaveAttribute('aria-label', 'Board at the starting position');
  await expect(verdict(page)).toBeHidden();
});

test('the verdict is dropped when the learner goes on', async ({ page }) => {
  const release = await holdEngine(page);
  await lesson(page, 'Italian Game', 'The main idea');
  await move(page, 'e2e4');
  await expect(now(page)).toHaveText('Now play Nf3.');
  await move(page, 'f1a6');
  await expect(other(page)).toContainText(/^Ba6 /);
  await expect(board(page)).toHaveAttribute('aria-label', 'Board after e5');
  await move(page, 'g1f3');
  release();
  await expect(now(page)).toHaveText('Now play Bc4.');
  await page.waitForTimeout(3000);
  await expect(other(page)).toBeHidden();
  await expect(panel(page)).not.toContainText('It is a');
});

test('a lesson works without the engine', async ({ page }) => {
  await page.route('**/engine/*', route => route.abort());
  await lesson(page, 'Italian Game', 'The main idea');
  await move(page, 'h2h4');
  await expect(other(page)).toContainText(/^h4 /);
  await expect(board(page)).toHaveAttribute('aria-label', 'Board at the starting position');
  await finish(page, 5);
  await expect(page.locator('.error:visible')).toHaveCount(0);
  await expect(page.locator('main')).not.toContainText('engine could not start');
});

test('leaving while an answer is on its way changes nothing', async ({ page }) => {
  await lesson(page, 'Italian Game', 'The main idea');
  await move(page, 'e2e4');
  await button(page, 'Analyze').click();
  await page.waitForTimeout(1200);
  await expect(fen(page)).toHaveValue(START);
  await openings(page);
  await expect(card(page, 'Italian Game')).toBeVisible();
  await expect(page.locator('.lesson')).toHaveCount(0);
});

test('Back and Start again work at any moment', async ({ page }) => {
  await lesson(page, 'Italian Game', 'The main idea');
  await expect(button(page, 'Back')).toHaveAttribute('aria-disabled', 'true');
  await move(page, 'e2e4');
  await button(page, 'Back').click();
  await page.waitForTimeout(1000);
  await expect(now(page)).toHaveText('Now play e4.');
  await expect(board(page)).toHaveAttribute('aria-label', 'Board at the starting position');
  await move(page, 'h2h4');
  await button(page, 'Back').click();
  await expect(board(page)).toHaveAttribute('aria-label', 'Board at the starting position', { timeout: 500 });
  await expect(other(page)).toBeHidden();
  await finish(page, 5);
  await button(page, 'Back').click();
  await expect(now(page)).toHaveText('Now play d3.');
  await button(page, 'Start again').click();
  await expect(now(page)).toHaveText('Now play e4.');
});

test('a lesson can be finished with the keyboard only', async ({ page }) => {
  await lesson(page, 'Italian Game', 'The main idea');
  const next = button(page, 'Play it for me');
  await next.focus();
  for (let i = 0; i < 5; i++) {
    await expect(next).toHaveAttribute('aria-disabled', 'false');
    await expect(next).toBeFocused();
    await page.keyboard.press('Enter');
  }
  await expect(plan(page)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(plan(page)).toBeVisible();
});

test('the last position opens on the Analyze board', async ({ page }) => {
  await lesson(page, 'Italian Game', 'The main idea');
  await finish(page, 5);
  await button(page, 'Open on the Analyze board').click();
  await expect(fen(page)).toHaveValue('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2PP1N2/PP3PPP/RNBQK2R b KQkq - 0 5');
  await expect(button(page, 'Analyze')).toHaveAttribute('aria-current', 'page');
});

test('the credit links to Wikibooks and the license', async ({ page }) => {
  await lesson(page, 'Italian Game', 'The main idea');
  const credit = page.locator('.lesson-credit');
  await expect(credit).toHaveText(/^Based on Wikibooks: 3\. Bc4, .+ \(changed\), CC BY-SA 4\.0$/);
  await expect(credit.getByRole('link').first()).toHaveAttribute('href',
    'https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...e5/2._Nf3/2...Nc6/3._Bc4');
  await expect(credit.getByRole('link').last()).toHaveAttribute('href', 'https://creativecommons.org/licenses/by-sa/4.0/');
});

test('Openings is marked and always leads to the cards', async ({ page }) => {
  await lesson(page, 'Italian Game', 'The main idea');
  await expect(button(page, 'Openings')).toHaveAttribute('aria-current', 'page');
  await expect(button(page, 'Analyze')).not.toHaveAttribute('aria-current', 'page');
  await expect(page.locator('.review-head')).toBeHidden();
  await button(page, 'Openings').click();
  await expect(card(page, 'Italian Game')).toBeVisible();
  await page.getByRole('link', { name: 'BodurFish', exact: true }).click();
  await expect(page.locator('.openings')).toBeHidden();
  await expect(button(page, 'Openings')).not.toHaveAttribute('aria-current', 'page');
});

test('the cards are grouped', async ({ page }) => {
  await openings(page);
  await expect(page.getByRole('heading', { level: 2, name: 'Openings' })).toBeFocused();
  await expect(page.getByRole('heading', { level: 3, name: 'You play White' })).toBeVisible();
  await expect(card(page, 'Italian Game')).toContainText('Bring your pieces out fast and look at f7.');
  await expect(card(page, 'Italian Game')).toContainText('6 lessons');
  await expect(card(page, 'Italian Game').locator('cg-board piece')).toHaveCount(32);
});

test('an opening shows its lessons with their moves', async ({ page }) => {
  await openings(page);
  await card(page, 'Italian Game').click();
  await expect(page.getByRole('heading', { level: 2, name: 'Italian Game' })).toBeFocused();
  await expect(page.locator('.lesson-choice')).toHaveCount(6);
  await expect(choice(page, 'The main idea')).toHaveAttribute('aria-pressed', 'true');
  await expect(choice(page, 'The main idea')).toContainText('1. e4 e5 2. Nf3 Nc6 3. Bc4');
  await expect(page.locator('.mini-board cg-board piece')).toHaveCount(32);
  await choice(page, 'Evans Gambit').click();
  await expect(choice(page, 'Evans Gambit')).toHaveAttribute('aria-pressed', 'true');
  await expect(choice(page, 'The main idea')).toHaveAttribute('aria-pressed', 'false');
  await button(page, 'Start lesson').click();
  await expect(now(page)).toHaveText('Now play b4.');
  await expect(page.locator('.lesson-intro')).toBeVisible();
  await button(page, 'Openings').click();
  await card(page, 'Italian Game').click();
  await button(page, 'All openings').click();
  await expect(page.getByRole('heading', { level: 2, name: 'Openings' })).toBeVisible();
});

test('a finished lesson is checked, counted and skipped', async ({ page }) => {
  await lesson(page, 'Italian Game', 'The main idea');
  await finish(page, 5);
  await button(page, 'Next lesson').click();
  await expect(panel(page).getByRole('heading', { level: 2 })).toHaveText('Italian Game · Two Knights Defense');
  await expect(plan(page)).toBeHidden();
  for (const again of [false, true]) {
    if (again) await page.reload();
    await openings(page);
    await expect(card(page, 'Italian Game')).toContainText('1 of 6 done');
    await card(page, 'Italian Game').click();
    await expect(choice(page, 'The main idea').getByRole('img', { name: 'finished' })).toBeVisible();
    await expect(choice(page, 'Two Knights Defense')).toHaveAttribute('aria-pressed', 'true');
  }
});

test('lessons finished before there were more still count', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('bodurfish.lessons', JSON.stringify(
    ['main', 'giuoco-piano', 'two-knights', 'evans-gambit'].map(id => `italian-game/${id}`))));
  await openings(page);
  await expect(card(page, 'Italian Game')).toContainText('4 of 6 done');
  await card(page, 'Italian Game').click();
  await expect(page.getByRole('img', { name: 'finished' })).toHaveCount(4);
  await expect(choice(page, 'Anti-Fried Liver')).toHaveAttribute('aria-pressed', 'true');
});

test('a finished lesson does not mark the lesson of the same name in another opening', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('bodurfish.lessons', JSON.stringify(['french-defense/exchange'])));
  await openings(page);
  await expect(card(page, 'French Defense')).toContainText('1 of 6 done');
  await expect(card(page, 'Caro-Kann Defense')).toContainText('6 lessons');
});

test('the last lesson has no Next lesson', async ({ page }) => {
  await lesson(page, 'Italian Game', 'Evans Gambit');
  await finish(page, 4);
  await expect(button(page, 'Next lesson')).toBeHidden();
  await button(page, 'All openings').click();
  await expect(card(page, 'Italian Game')).toContainText('1 of 6 done');
});

test('lessons work when the browser blocks storage', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
  });
  await page.reload();
  await lesson(page, 'Italian Game', 'Evans Gambit');
  await finish(page, 4);
  await button(page, 'All openings').click();
  await expect(card(page, 'Italian Game')).toContainText('1 of 6 done');
});

test('nothing is wider than the screen', async ({ page }) => {
  const { width } = page.viewportSize()!;
  const fits = async () => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  for (const size of [width, 360]) {
    await page.setViewportSize({ width: size, height: 780 });
    await openings(page);
    await fits();
    await card(page, 'Italian Game').click();
    await fits();
    await choice(page, 'The main idea').click();
    await button(page, 'Start lesson').click();
    await finish(page, 5);
    await fits();
  }
});

test('a new view starts at the top', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 400 });
  await openings(page);
  await page.evaluate(() => window.scrollTo(0, 9999));
  await card(page, 'Italian Game').dispatchEvent('click');
  await expect(page.locator('.lesson-choice')).toHaveCount(6);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('with Black, the first move of White is played by itself', async ({ page }) => {
  await lesson(page, 'French Defense', 'Advance');
  await expect(now(page)).toHaveText('Now play c5.');
  await expect(page.locator('.lesson .cg-wrap')).toHaveClass(/orientation-black/);
  await move(page, 'c7c5');
  await expect(now(page)).toHaveText('Now play Nc6.');
  await button(page, 'Back').click();
  await expect(now(page)).toHaveText('Now play c5.');
  await finish(page, 3);
});

test('the plan waits for the last answer of the other side', async ({ page }) => {
  await lesson(page, 'English Opening', 'The main idea');
  await finish(page, 6);
  expect(await page.locator('.lesson-said').last().textContent()).toMatch(/^Black: Nb6\. /);
  await expect(now(page)).toBeHidden();
});

test('thirteen openings in two groups', async ({ page }) => {
  await openings(page);
  await expect(page.locator('.opening-cards')).toHaveCount(2);
  await expect(page.locator('.opening-count')).toHaveText(Array(13).fill('6 lessons'));
});

test('a lesson with Black can be played to its end', async ({ page }) => {
  await lesson(page, 'Caro-Kann Defense', 'The main idea');
  for (const [san, uci] of [['c6', 'c7c6'], ['d5', 'd7d5'], ['Bg4', 'c8g4'], ['Bxf3', 'g4f3'], ['e6', 'e7e6']]) {
    // The text says whose turn it is at once; the arrow alone may still be the one of the move before.
    await expect(now(page)).toHaveText(`Now play ${san}.`);
    await expect(arrow(page)).toHaveCount(1);
    await move(page, uci);
  }
  await expect(plan(page)).toBeVisible();
});

test('no opening is wider than a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  for (let i = 0; i < 13; i++) {
    await openings(page);
    await page.locator('.opening-card').nth(i).click();
    await expect(page.locator('.lesson-choice')).toHaveCount(6);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  }
});

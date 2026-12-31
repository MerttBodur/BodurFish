// What the end-to-end tests share: loading a game, playing on the board and holding the engine.
import { expect, type Page } from '@playwright/test';

export const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
export const fen = (page: Page) => page.getByLabel('FEN');

/** Opens the dialog on the analysis board, from any page. */
export async function openPgnDialog(page: Page) {
  await button(page, 'Analyze').click();
  await button(page, 'Load a PGN').click();
}

/** Opens a game on the analysis board, or leaves the dialog open when it cannot be read. */
export async function loadPgn(page: Page, text: string) {
  await openPgnDialog(page);
  await page.getByLabel('Paste a PGN').fill(text);
  await button(page, 'Open on board').click();
}

/** Opens a game and reviews it. */
export async function pastePgn(page: Page, text: string) {
  await loadPgn(page, text);
  await button(page, 'Review').click();
}

/** The cards of the openings, from any page. */
export async function openings(page: Page) {
  await button(page, 'Openings').click();
  await expect(page.locator('.opening-card').first()).toBeVisible();
}

/** The card of the opening with exactly this name: "Queen's Gambit" is not "Queen's Gambit Declined". */
export const card = (page: Page, name: string) =>
  page.locator('.opening-card', { has: page.locator(`.opening-name:text-is("${name}")`) });

/** The lesson with exactly this name, in the list of an opening. */
export const choice = (page: Page, name: string) =>
  page.locator('.lesson-choice', { has: page.locator(`.lesson-name:text-is("${name}")`) });

/** Starts a lesson, from any page. */
export async function lesson(page: Page, opening: string, name: string) {
  await openings(page);
  await card(page, opening).click();
  await choice(page, name).click();
  await button(page, 'Start lesson').click();
  await expect(page.locator('.lesson-now')).toBeVisible();
}

/** The middle of a square, from the box of the board and the side at the bottom. */
export async function pointOf(page: Page, square: string) {
  const board = page.locator('cg-board:visible');
  await board.scrollIntoViewIfNeeded();
  const box = (await board.boundingBox())!;
  const isBlackUp = await page.locator('.cg-wrap.orientation-black:visible').count() > 0;
  const file = 'abcdefgh'.indexOf(square[0]);
  const rank = Number(square[1]) - 1;
  const [column, row] = isBlackUp ? [7 - file, rank] : [file, 7 - rank];
  return { x: box.x + (column + 0.5) * box.width / 8, y: box.y + (row + 0.5) * box.height / 8 };
}

export async function click(page: Page, square: string) {
  const { x, y } = await pointOf(page, square);
  await page.mouse.click(x, y);
}

export async function play(page: Page, from: string, to: string) {
  await click(page, from);
  await click(page, to);
}

/** Plays moves such as "e2e4 e7e5", each one after the board shows the one before. */
export async function playAll(page: Page, moves: string) {
  for (const move of moves.split(' ')) {
    const before = await fen(page).inputValue();
    await play(page, move.slice(0, 2), move.slice(2, 4));
    await expect(fen(page)).not.toHaveValue(before);
  }
}

/** The engine does not start before the returned function is called. */
export async function holdEngine(page: Page) {
  let release = () => {};
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/engine/*', async route => { await held; await route.continue(); });
  return release;
}

/** Everything sent to the engine from now on, read with the returned function. */
export async function recordCommands(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { sent: string[] };
    w.sent = [];
    const post = Worker.prototype.postMessage as (...args: unknown[]) => void;
    Worker.prototype.postMessage = function (this: Worker, ...args: unknown[]) {
      if (typeof args[0] === 'string') w.sent.push(args[0]);
      post.apply(this, args);
    };
  });
  await page.reload();
  return () => page.evaluate(() => (window as unknown as { sent: string[] }).sent);
}

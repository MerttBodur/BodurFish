import { expect, test, type Page } from '@playwright/test';
import { Chess } from 'chess.js';

const game = (moves: string, result = '*') =>
  `[White "Ann"]\n[Black "Bob"]\n[Date "2024.01.02"]\n[Result "${result}"]\n\n${moves} ${result}\n`;
const GAME = game('1. e4 e5 2. Nf3 Nc6 3. Bc4 Nf6 4. d3 Bc5');
// After the last move the pawn on a7 can take on b8 and promote.
const PROMOTION = game('1. a4 b5 2. axb5 a6 3. bxa6 Nc6 4. a7 Nb8');

const gameMove = (page: Page, ply: number) => page.locator(`[data-ply="${ply}"]`);
const lineMove = (page: Page, id: number) => page.locator(`[data-line="${id}"]`);
const lineMoves = (page: Page) => page.locator('[data-line]');
const current = (page: Page) => page.locator('.move-list [aria-current="step"]');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const backToGame = (page: Page) => button(page, 'Back to game');
const promotion = (page: Page) => page.getByRole('group', { name: 'Promote to' });
const fen = (page: Page) => page.getByLabel('FEN');

async function review(page: Page, pgn: string, count: number) {
  await page.getByLabel('Paste a PGN').fill(pgn);
  await button(page, 'Review game').click();
  // The rows of an earlier review stay in the page, hidden, until this one is ready.
  await expect(page.locator('[data-ply]:visible')).toHaveCount(count);
}

/** The middle of a square, from the box of the board and the side at the bottom. */
async function pointOf(page: Page, square: string) {
  const board = page.locator('cg-board');
  await board.scrollIntoViewIfNeeded();
  const box = (await board.boundingBox())!;
  const isBlackUp = await page.locator('.cg-wrap.orientation-black').count() > 0;
  const file = 'abcdefgh'.indexOf(square[0]);
  const rank = Number(square[1]) - 1;
  const [column, row] = isBlackUp ? [7 - file, rank] : [file, 7 - rank];
  return { x: box.x + (column + 0.5) * box.width / 8, y: box.y + (row + 0.5) * box.height / 8 };
}

async function click(page: Page, square: string) {
  const { x, y } = await pointOf(page, square);
  await page.mouse.click(x, y);
}

async function play(page: Page, from: string, to: string) {
  await click(page, from);
  await click(page, to);
}

async function playAll(page: Page, moves: string) {
  for (const move of moves.split(' ')) {
    const before = await fen(page).inputValue();
    await play(page, move.slice(0, 2), move.slice(2, 4));
    await expect(fen(page)).not.toHaveValue(before);
  }
}

async function drag(page: Page, from: string, to: { x: number; y: number }) {
  const start = await pointOf(page, from);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move((start.x + to.x) / 2, (start.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();
}

// The piece drawn on a square ("white knight"), read from chessground's own piece elements.
const pieceOn = (page: Page, square: string) => page.evaluate(key => {
  const piece = [...document.querySelectorAll('cg-board piece')]
    .find(p => (p as HTMLElement & { cgKey: string }).cgKey === key && !p.classList.contains('fading'));
  return piece ? piece.className.replace(/\b(anim|dragging)\b/g, '').trim() : 'empty';
}, square);
const expectPiece = (page: Page, square: string, piece: string) =>
  expect.poll(() => pieceOn(page, square), { message: square, timeout: 10_000 }).toBe(piece);

const top = async (page: Page, selector: string) => (await page.locator(selector).boundingBox())!.y;

async function expectNg5Line(page: Page) {
  await expectPiece(page, 'g5', 'white knight');
  await expectPiece(page, 'f3', 'empty');
  await expect(lineMoves(page)).toHaveText(['4. Ng5']);
  await expect(lineMove(page, 1)).toHaveAttribute('aria-current', 'step');
  await expect(current(page)).toHaveCount(1);
  await expect(backToGame(page)).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

test('a move of your own starts a line', async ({ page }) => {
  await review(page, GAME, 8);
  await gameMove(page, 6).click();
  await expect(backToGame(page)).toBeHidden();
  await play(page, 'f3', 'g5');
  await expectNg5Line(page);
  const [d3, ng5, bc5] = [await top(page, '[data-ply="7"]'), await top(page, '[data-line="1"]'), await top(page, '[data-ply="8"]')];
  expect(d3).toBeLessThan(ng5);
  expect(ng5).toBeLessThan(bc5);
  await expect(page.locator('.move-row').filter({ has: gameMove(page, 7) })).toHaveText('4d3');
  await expect(page.locator('.move-row').filter({ has: gameMove(page, 8) })).toHaveText('4…Bc5');
});

test('a piece can be dragged', async ({ page }) => {
  await review(page, GAME, 8);
  await gameMove(page, 6).click();
  await drag(page, 'f3', await pointOf(page, 'g5'));
  await expectNg5Line(page);
});

test('an illegal move or a drop off the board puts the piece back', async ({ page }) => {
  await review(page, GAME, 8);
  await gameMove(page, 6).click();
  const before = await fen(page).inputValue();
  const targets = [await pointOf(page, 'f5'), { x: (await pointOf(page, 'a8')).x, y: await top(page, 'cg-board') - 20 }];
  for (const target of targets) {
    await drag(page, 'f3', target);
    await expect(page.locator('cg-board piece.dragging')).toHaveCount(0);
    await expectPiece(page, 'f3', 'white knight');
  }
  await play(page, 'f3', 'f5');
  await play(page, 'f6', 'g4');                                // Black's knight, but it is White's turn
  await expectPiece(page, 'f6', 'black knight');
  await expect(fen(page)).toHaveValue(before);
  await expect(lineMoves(page)).toHaveCount(0);
  await play(page, 'f3', 'g5');                                // the board still works
  await expectNg5Line(page);
});

test('a chosen piece shows where it can go, until the position changes', async ({ page }) => {
  await review(page, GAME, 8);
  await gameMove(page, 6).click();
  await click(page, 'c4');
  await expect(page.locator('cg-board .move-dest')).toHaveCount(9);        // Bc4: b3 d3 e2 f1, b5 a6, d5 e6 and f7
  await expect(page.locator('cg-board .move-dest.oc')).toHaveCount(1);     // the pawn on f7
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('cg-board .move-dest')).toHaveCount(0);
  await expect(page.locator('cg-board .selected')).toHaveCount(0);
});

test('playing the move of the game follows the game', async ({ page }) => {
  await review(page, GAME, 8);
  await gameMove(page, 6).click();
  await play(page, 'd2', 'd3');
  await expect(gameMove(page, 7)).toHaveAttribute('aria-current', 'step');
  await expect(lineMoves(page)).toHaveCount(0);
  await expect(backToGame(page)).toBeHidden();
});

test('lines can branch', async ({ page }) => {
  await review(page, GAME, 8);
  await gameMove(page, 6).click();
  await playAll(page, 'f3g5 d7d5 e4d5 c6a5');
  await page.keyboard.press('ArrowLeft');
  await playAll(page, 'f6d5');
  const expectBranch = async () => {
    await expect(lineMoves(page)).toHaveText(['4. Ng5', 'd5', '5. exd5', 'Na5', '5… Nxd5']);
    const [first, second] = [(await lineMove(page, 1).boundingBox())!, (await lineMove(page, 5).boundingBox())!];
    expect(second.x).toBeGreaterThan(first.x + 5);
    expect(second.y).toBeGreaterThan((await lineMove(page, 4).boundingBox())!.y);
  };
  await expectBranch();
  await expect(lineMove(page, 5)).toHaveAttribute('aria-current', 'step');
  await page.keyboard.press('Home');
  for (let ply = 1; ply <= 8; ply++) await page.keyboard.press('ArrowRight');
  await expect(gameMove(page, 8)).toHaveAttribute('aria-current', 'step');
  await expectBranch();
  await lineMove(page, 4).click();
  await expectPiece(page, 'a5', 'black knight');
  await expect(lineMove(page, 4)).toHaveAttribute('aria-current', 'step');
});

const lineMenu = (page: Page) => page.getByRole('group', { name: /^Change the line at/ });

test('a right click on a line move deletes it with all that follows', async ({ page }) => {
  await review(page, GAME, 8);
  await gameMove(page, 6).click();
  await playAll(page, 'f3g5 d7d5 e4d5 c6a5');
  await lineMove(page, 3).click({ button: 'right' });
  await expect(lineMenu(page).getByRole('button')).toHaveText(['Delete move', 'Delete path']);
  const [move, menu] = [(await lineMove(page, 3).boundingBox())!, (await lineMenu(page).boundingBox())!];
  expect(Math.abs(menu.y - move.y - move.height)).toBeLessThan(10);
  await button(page, 'Delete move').click();
  await expect(lineMenu(page)).toBeHidden();
  await expect(lineMoves(page)).toHaveText(['4. Ng5', 'd5']);
  await expect(lineMove(page, 2)).toHaveAttribute('aria-current', 'step');    // the board showed a deleted move
  await expectPiece(page, 'e4', 'white pawn');
  await expect(button(page, 'Next move')).toBeDisabled();
  await expect(lineMove(page, 2)).toHaveAttribute('data-label', /./);

  await playAll(page, 'c4d5');                                 // takes the number of the deleted move, not its mark
  await expect(lineMoves(page)).toHaveText(['4. Ng5', 'd5', '5. Bxd5']);
  await expect(lineMove(page, 3)).toHaveAttribute('data-label', /./);
  await lineMove(page, 3).click();
  await expectPiece(page, 'd5', 'white bishop');
});

test('Delete path takes out the line the move stands in', async ({ page }) => {
  await review(page, GAME, 8);
  await gameMove(page, 6).click();
  await playAll(page, 'f3g5 d7d5 e4d5 c6a5');
  await page.keyboard.press('ArrowLeft');
  await playAll(page, 'f6d5 d2d4');
  await gameMove(page, 2).click();
  const before = await fen(page).inputValue();
  await lineMove(page, 6).click({ button: 'right' });          // in the branch
  await button(page, 'Delete path').click();
  await expect(lineMoves(page)).toHaveText(['4. Ng5', 'd5', '5. exd5', 'Na5']);
  await lineMove(page, 3).click({ button: 'right' });          // in the middle of the line itself
  await button(page, 'Delete path').click();
  await expect(lineMoves(page)).toHaveCount(0);
  await expect(fen(page)).toHaveValue(before);                 // the board shows a game move and stays there
  await expect(page.locator('.move-row')).toHaveCount(4);
});

test('deleting the whole line on the board goes back to the game', async ({ page }) => {
  await review(page, GAME, 8);
  await gameMove(page, 6).click();
  await playAll(page, 'f3g5 d7d5');
  await lineMove(page, 1).click({ button: 'right' });
  await button(page, 'Delete path').click();
  await expect(gameMove(page, 6)).toHaveAttribute('aria-current', 'step');
  await expect(backToGame(page)).toBeHidden();
  await expectPiece(page, 'f3', 'white knight');
  await play(page, 'f3', 'g5');
  await expectNg5Line(page);
});

test('the line menu closes without deleting', async ({ page }) => {
  await review(page, GAME, 8);
  await gameMove(page, 6).click();
  await playAll(page, 'f3g5');
  await lineMove(page, 1).click({ button: 'right' });
  await expect(button(page, 'Delete move')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(lineMenu(page)).toBeHidden();
  await expect(lineMove(page, 1)).toBeFocused();
  await lineMove(page, 1).click({ button: 'right' });
  await page.getByRole('heading', { name: 'Moves' }).click();
  await expect(lineMenu(page)).toBeHidden();
  await page.setViewportSize({ width: 800, height: 500 });     // low enough for the page to scroll
  await lineMove(page, 1).click({ button: 'right' });
  await expect(lineMenu(page)).toBeVisible();
  await page.evaluate(() => window.scrollBy(0, window.scrollY > 100 ? -100 : 100));
  await expect(lineMenu(page)).toBeHidden();
  await expect(lineMoves(page)).toHaveText(['4. Ng5']);
});

test('the step buttons and keys follow the line', async ({ page }) => {
  await review(page, GAME, 8);
  await gameMove(page, 6).click();
  await playAll(page, 'f3g5 d7d5 e4d5');
  const [previous, next, last] = ['Previous move', 'Next move', 'Last move'].map(name => button(page, name));
  await expect(next).toBeDisabled();
  await expect(last).toBeDisabled();
  await previous.click();
  await expect(lineMove(page, 2)).toHaveAttribute('aria-current', 'step');
  await next.click();
  await expect(lineMove(page, 3)).toHaveAttribute('aria-current', 'step');
  for (const id of [2, 1]) {
    await page.keyboard.press('ArrowLeft');
    await expect(lineMove(page, id)).toHaveAttribute('aria-current', 'step');
  }
  await page.keyboard.press('End');
  await expect(lineMove(page, 3)).toHaveAttribute('aria-current', 'step');
  await lineMove(page, 1).click();
  await page.keyboard.press('ArrowLeft');
  await expect(gameMove(page, 6)).toHaveAttribute('aria-current', 'step');
  await page.keyboard.press('ArrowRight');
  await expect(gameMove(page, 7)).toHaveAttribute('aria-current', 'step');
  await lineMove(page, 2).click();
  await page.keyboard.press('Home');
  await expect(current(page)).toHaveCount(0);
  await expect(button(page, 'First move')).toBeDisabled();
});

test('Back to game returns to the move the line started from', async ({ page }) => {
  await review(page, GAME, 8);
  const heading = async () => (await page.locator('.move-list').boundingBox())!.y - (await page.locator('.moves-card').boundingBox())!.y;
  await gameMove(page, 6).click();
  const before = await heading();
  await playAll(page, 'f3g5 d7d5');
  expect(await heading()).toBe(before);
  await backToGame(page).click();
  await expect(gameMove(page, 6)).toHaveAttribute('aria-current', 'step');
  await expectPiece(page, 'f3', 'white knight');
  await expect(backToGame(page)).toBeHidden();
  await expect(lineMoves(page)).toHaveCount(2);
});

test('a promotion asks for the piece', async ({ page }) => {
  await review(page, PROMOTION, 8);
  await gameMove(page, 8).click();
  const before = await fen(page).inputValue();
  const expectPawnBack = async () => {
    await expect(promotion(page)).toBeHidden();
    await expectPiece(page, 'a7', 'white pawn');
    await expectPiece(page, 'b8', 'black knight');
    await expect(fen(page)).toHaveValue(before);
    await expect(lineMoves(page)).toHaveCount(0);
  };
  await play(page, 'a7', 'b8');
  await expect(promotion(page).getByRole('button')).toHaveCount(4);
  for (const [i, name] of ['Queen', 'Rook', 'Bishop', 'Knight'].entries()) {
    await expect(promotion(page).getByRole('button').nth(i)).toHaveAccessibleName(name);
  }
  await expect(button(page, 'Queen')).toBeFocused();
  await page.keyboard.press('Escape');
  await expectPawnBack();

  await play(page, 'a7', 'b8');
  await expect(promotion(page)).toBeVisible();
  await click(page, 'e4');
  await expectPawnBack();

  await play(page, 'a7', 'b8');
  await expect(promotion(page)).toBeVisible();
  await page.keyboard.press('ArrowLeft');                      // stepping away leaves the choice too
  await expect(promotion(page)).toBeHidden();
  await expect(gameMove(page, 7)).toHaveAttribute('aria-current', 'step');
  await page.keyboard.press('ArrowRight');
  await expectPawnBack();

  await play(page, 'a7', 'b8');
  await button(page, 'Knight').click();
  await expect(promotion(page)).toBeHidden();
  await expectPiece(page, 'b8', 'white knight');
  await expect(lineMoves(page)).toHaveText(['5. axb8=N']);
});

test('the promotion choice stays on a flipped board', async ({ page }) => {
  await review(page, PROMOTION, 8);
  await gameMove(page, 8).click();
  await button(page, 'Flip board').click();
  await play(page, 'a7', 'b8');
  const [board, choice] = [(await page.locator('cg-board').boundingBox())!, (await promotion(page).boundingBox())!];
  expect(choice.y).toBeGreaterThanOrEqual(board.y + board.height / 2 - 2);
  expect(choice.y + choice.height).toBeLessThanOrEqual(board.y + board.height + 8);
  const queen = (await button(page, 'Queen').boundingBox())!;
  const square = await pointOf(page, 'b8');
  expect(Math.abs(queen.x + queen.width / 2 - square.x)).toBeLessThan(8);
  expect(Math.abs(queen.y + queen.height / 2 - square.y)).toBeLessThan(8);
});

test('you can play on after the last move, but not after checkmate', async ({ page }) => {
  await review(page, game('1. e4 e5 2. Nf3 Nc6'), 4);
  await page.keyboard.press('End');
  await playAll(page, 'f1b5');
  await expect(lineMoves(page)).toHaveText(['3. Bb5']);
  expect(await top(page, '[data-line="1"]')).toBeGreaterThan(await top(page, '[data-ply="4"]'));

  await button(page, 'New game').click();
  await review(page, game('1. f3 e5 2. g4 Qh4#', '0-1'), 4);
  await page.keyboard.press('End');
  await play(page, 'e2', 'e4');
  await expect(page.locator('cg-board .selected')).toHaveCount(0);
  await expect(lineMoves(page)).toHaveCount(0);
});

test('you can play from the starting position, and for Black with the board flipped', async ({ page }) => {
  await review(page, GAME, 8);
  await playAll(page, 'd2d4');
  await expect(lineMoves(page)).toHaveText(['1. d4']);
  await page.keyboard.press('ArrowLeft');
  await expect(current(page)).toHaveCount(0);

  await gameMove(page, 1).click();
  await button(page, 'Flip board').click();
  await playAll(page, 'c7c5');
  await expectPiece(page, 'c5', 'black pawn');
  await expect(lineMoves(page)).toHaveText(['1. d4', '1… c5']);
  await expect(lineMove(page, 2)).toHaveAttribute('aria-current', 'step');
  expect(await top(page, '[data-line="2"]')).toBeGreaterThan(await top(page, '[data-ply="2"]'));
  expect(await top(page, '[data-line="2"]')).toBeLessThan(await top(page, '[data-ply="3"]'));
});

test('the game stays the same', async ({ page }) => {
  await review(page, GAME, 8);
  const ofGame = async () => ({
    moves: await page.locator('[data-ply]').allTextContents(),
    counts: await page.locator('.move-summary .count').allTextContents(),
    accuracy: await page.locator('.accuracy').allTextContents(),
    graph: [await page.locator('.graph-area').getAttribute('d'), await page.locator('.graph-dots').getAttribute('d')],
    pgn: await page.getByLabel('PGN', { exact: true }).inputValue(),
  });
  await gameMove(page, 6).click();
  const before = await ofGame();
  const marked = await page.locator('.graph-now').getAttribute('d');
  await playAll(page, 'f3g5');
  await expect(fen(page)).toHaveValue('r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R b KQkq - 5 4');
  await playAll(page, 'd7d5');
  expect(await ofGame()).toEqual(before);
  expect(before.accuracy).toHaveLength(2);
  expect(await page.locator('.graph-now').getAttribute('d')).toBe(marked);   // where the line starts
});

test('a new line leaves the keyboard focus where it is in the move list', async ({ page }) => {
  await review(page, GAME, 8);
  await gameMove(page, 6).click();
  await gameMove(page, 6).focus();
  await playAll(page, 'f3g5');
  await expect(gameMove(page, 6)).toBeFocused();
  await lineMove(page, 1).focus();
  await playAll(page, 'd7d5');
  await expect(lineMove(page, 1)).toBeFocused();
});

test('lines are gone after opening the review again', async ({ page }) => {
  await review(page, GAME, 8);
  await gameMove(page, 6).click();
  await playAll(page, 'f3g5');
  await button(page, 'New game').click();
  await page.locator('.reviews li').first().getByRole('button', { name: 'Open' }).click();
  await expect(page.locator('[data-ply]')).toHaveCount(8);
  await expect(lineMoves(page)).toHaveCount(0);
  await expect(backToGame(page)).toBeHidden();
  await expect(button(page, 'First move')).toBeDisabled();
});

test('lines do not move the step buttons', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1008 });
  await review(page, GAME, 8);
  const nextTop = () => button(page, 'Next move').evaluate(b => b.getBoundingClientRect().top + window.scrollY);
  const start = await nextTop();
  for (const line of ['f3g5 d7d5 e4d5 c6a5 c4b5 c7c6', 'e1g1 f6e4 d2d3 e4f6 f1e1 d7d6', 'd2d4 e5d4 e4e5 d7d5 c4b5 f6e4']) {
    await gameMove(page, 6).click();
    await playAll(page, line);
    expect(Math.abs(await nextTop() - start)).toBeLessThanOrEqual(1);
    const outside = await page.evaluate(() => {
      const list = document.querySelector('.move-list')!.getBoundingClientRect();
      const move = document.querySelector('[data-line][aria-current="step"]')!.getBoundingClientRect();
      return Math.max(0, list.top - move.top, move.bottom - list.bottom);
    });
    expect(outside).toBeLessThanOrEqual(1);
  }
  await expect(lineMoves(page)).toHaveCount(18);
});

test('playing a move makes its sound', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { played: string[] };
    w.played = [];
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      w.played.push(this.src.split('/').pop()!);
      return Promise.resolve();
    };
  });
  await page.reload();
  const played = () => page.evaluate(() => (window as unknown as { played: string[] }).played.splice(0));
  await review(page, GAME, 8);
  await gameMove(page, 6).click();
  await played();
  await playAll(page, 'c4f7');
  expect(await played()).toEqual(['check.mp3']);
  await playAll(page, 'e8f7');
  expect(await played()).toEqual(['capture.mp3']);
  await page.keyboard.press('ArrowLeft');
  expect(await played()).toEqual(['move.mp3']);
  await backToGame(page).click();
  expect(await played()).toEqual(['move.mp3']);
  await lineMove(page, 2).click();
  expect(await played()).toEqual(['capture.mp3']);
});

test('a press right after the page scrolled finds its square', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 700 });
  await review(page, GAME, 8);
  await click(page, 'e2');                                     // the board has measured where it is
  await expect(page.locator('cg-board .selected')).toHaveCount(1);
  await page.keyboard.press('ArrowRight');
  await expectPiece(page, 'e4', 'white pawn');
  const before = await top(page, 'cg-board');
  await page.evaluate(() => {                                  // the click comes before the board hears of the scroll
    window.addEventListener('scroll', e => e.stopImmediatePropagation(), { capture: true });
    window.scrollBy(0, 60);
  });
  expect(await top(page, 'cg-board')).toBeLessThan(before - 50);
  const { x, y } = await pointOf(page, 'c7');
  await page.mouse.click(x, y);
  await expect(page.locator('cg-board .move-dest')).toHaveCount(2);        // c6 and c5
});

test('on a touch screen a tap plays, and a swipe from an empty square scrolls', async ({ page, hasTouch }) => {
  test.skip(!hasTouch, 'needs a touch screen');
  await review(page, GAME, 8);
  await gameMove(page, 6).click();
  const tap = async (square: string) => {
    const { x, y } = await pointOf(page, square);
    await page.touchscreen.tap(x, y);
  };
  await tap('f3');
  await expect(page.locator('cg-board .selected')).toHaveCount(1);
  await tap('g5');
  await expectNg5Line(page);

  const cdp = await page.context().newCDPSession(page);
  const swipeUp = async (square: string) => {
    const { x, y } = await pointOf(page, square);
    const before = await page.evaluate(() => window.scrollY);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 8; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - i * 15 }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(300);
    return await page.evaluate(() => window.scrollY) - before;
  };
  expect(await swipeUp('d6')).toBeGreaterThan(50);             // empty, beside the pawn on d7
  expect(await swipeUp('d7')).toBe(0);                         // a piece is dragged, not the page
  await expectNg5Line(page);
});

// From here on: the engine and the coach on your own moves.

const label = (page: Page, id: number) => expect(lineMove(page, id), `line move ${id} is judged`).toHaveAttribute('data-label', /./);
const bar = (page: Page) => page.getByRole('img', { name: /^Evaluation:/ });
const barHeight = (page: Page) => bar(page).locator('div').getAttribute('style');
const coach = (page: Page, part: 'tag' | 'title' | 'text') => page.locator(`.coach-${part}`);
const engineNumber = (page: Page) => page.locator('.engine-number');
const arrows = (page: Page) => page.locator('.cg-shapes line');
const ratingProgress = (page: Page) => page.getByText(/^Finding Growth moves…/);
const STOPPED = 'The engine stopped, so your moves have no evaluation.';
const NUMBER = /^[+−](\d+\.\d|M\d+)$/;

interface Look { fen: string; number: string; line: string; arrow: string[] }

/** What the screen says about the position on the board, read in one go. The arrow is its two squares, White at the bottom. */
const look = (page: Page) => page.evaluate((): Look => {
  const text = (selector: string) => document.querySelector(selector)!.textContent!;
  const square = (x: string, y: string) => 'abcdefgh'[Math.round(Number(x) + 3.5)] + (Math.round(3.5 - Number(y)) + 1);
  const at = (line: Element, name: string) => line.getAttribute(name)!;
  return {
    fen: document.querySelector<HTMLInputElement>('#review-fen')!.value, number: text('.engine-number'), line: text('.engine-line'),
    arrow: [...document.querySelectorAll('.cg-shapes line')]
      .map(l => square(at(l, 'x1'), at(l, 'y1')) + square(at(l, 'x2'), at(l, 'y2'))),
  };
});

/** The first move of the best line, in UCI; throws when it is not legal in the position on the board. */
const bestMove = ({ fen: position, line }: Look) => new Chess(position).move(line.replace('Best line: ', '').split(' ')[0]).lan;

/** Reviews the game with its ratings, then opens it from the saved reviews: the engine has not started. */
async function openSaved(page: Page, pgn: string, count: number) {
  await review(page, pgn, count);
  await expect(ratingProgress(page)).toBeVisible();
  await expect(ratingProgress(page)).toBeHidden();
  await page.reload();
  await page.locator('.reviews li').first().getByRole('button', { name: 'Open' }).click();
  await expect(page.locator('[data-ply]')).toHaveCount(count);
  await expect(ratingProgress(page)).toBeHidden();
}

/** The engine does not start before the returned function is called. */
async function holdEngine(page: Page) {
  let release = () => {};
  const held = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/engine/*', async route => { await held; await route.continue(); });
  return release;
}

/** Everything sent to the engine from now on, read with the returned function. */
async function recordCommands(page: Page) {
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

test('the engine follows your move', async ({ page }) => {
  await review(page, GAME, 8);
  await gameMove(page, 6).click();
  const ofGame = await bar(page).getAttribute('aria-label');
  await playAll(page, 'f3g5');
  await label(page, 1);
  const shown = await look(page);
  expect(shown.number).toMatch(NUMBER);
  expect(shown.fen.split(' ')[1]).toBe('b');
  bestMove(shown);
  await expect(bar(page)).toHaveAttribute('aria-label', new RegExp(`^Evaluation: ${shown.number.replace('+', '\\+')}, `));
  expect(await bar(page).getAttribute('aria-label')).not.toBe(ofGame);
});

test('the board and the page work while the engine thinks', async ({ page }) => {
  await openSaved(page, game('1. e4 e5 2. Ba6'), 3);
  const release = await holdEngine(page);
  await page.keyboard.press('End');
  await expect(arrows(page)).toHaveCount(1);
  const height = await barHeight(page);
  await playAll(page, 'b7a6');
  // Nothing of the game is left, and nothing is claimed yet; the bar stays where it was.
  await expect(engineNumber(page)).toHaveText('…');
  await expect(page.locator('.engine-words')).toHaveText('Thinking…');
  await expect(page.locator('.engine-line')).toHaveText('');
  await expect(bar(page)).toHaveAttribute('aria-label', 'Evaluation: thinking…');
  expect(await barHeight(page)).toBe(height);
  await expect(page.locator('.sticker')).toBeHidden();
  await expect(arrows(page)).toHaveCount(0);
  await expect(page.locator('.better')).toBeHidden();
  await expect(coach(page, 'tag')).toHaveText('2… bxa6');
  await expect(coach(page, 'title')).toHaveText('Looking at your move');
  await expect(coach(page, 'text')).toHaveText('');

  // The engine answers while a piece is in the hand.
  const [from, to] = [await pointOf(page, 'g1'), await pointOf(page, 'f3')];
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x, from.y - 40, { steps: 4 });
  await expect(page.locator('cg-board piece.dragging')).toHaveCount(1);
  release();
  await label(page, 1);
  await expect(page.locator('cg-board piece.dragging')).toHaveCount(1);
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();
  await expect(lineMoves(page)).toHaveCount(2);
  await label(page, 2);
});

test('an open promotion and a pressed move survive the answer of the engine', async ({ page }) => {
  await openSaved(page, PROMOTION, 8);
  const release = await holdEngine(page);
  await gameMove(page, 8).click();
  await playAll(page, 'g1f3 g8f6');
  await play(page, 'a7', 'b8');
  await expect(promotion(page)).toBeVisible();
  release();
  await label(page, 2);
  await expect(promotion(page)).toBeVisible();
  await button(page, 'Queen').click();
  await expect(lineMoves(page)).toHaveCount(3);
  await label(page, 3);

  await play(page, 'h7', 'h6');                                // the button is pressed before the mark and let go after it
  await lineMove(page, 1).scrollIntoViewIfNeeded();
  const move = (await lineMove(page, 1).boundingBox())!;
  await page.mouse.move(move.x + 12, move.y + move.height / 2);
  await page.mouse.down();
  await label(page, 4);
  await page.mouse.up();
  await expect(lineMove(page, 1)).toHaveAttribute('aria-current', 'step');
});

test('your move gets its mark and a comment', async ({ page }) => {
  await review(page, game('1. e4 e5 2. Qh5 Nc6'), 4);
  await page.keyboard.press('End');
  await playAll(page, 'h5f7');
  await expect(lineMove(page, 1)).toHaveAttribute('data-label', 'Blunder');
  await expect(lineMove(page, 1)).toHaveText('3. Qxf7+??');
  await expect(page.locator('.sticker')).toBeVisible();
  await expect(page.locator('.sticker')).toHaveText('??');
  await expect(coach(page, 'tag')).toHaveText('3. Qxf7+: blunder');
  await expect(coach(page, 'text')).toContainText('Kxf7');
  await expect(page.locator('.better-label')).toBeVisible();
  await expect(button(page, 'Hide arrow')).toBeHidden();
  await expect(button(page, 'Show on board')).toBeHidden();
  await playAll(page, 'e8f7');
  await label(page, 2);
  await lineMove(page, 1).click();                             // known already: no waiting text
  await expect(coach(page, 'tag')).toHaveText('3. Qxf7+: blunder');
  await expect(page.locator('.sticker')).toHaveText('??');
});

test('the arrow shows the best next move in a line', async ({ page }) => {
  await review(page, game('1. e4 e5 2. Ba6'), 3);
  await page.keyboard.press('End');
  await expect(arrows(page)).toHaveCount(1);
  const ofGame = (await look(page)).arrow;
  await playAll(page, 'g8f6');
  await label(page, 1);
  const shown = await look(page);
  // The board draws an arrow a frame after it is set.
  await expect.poll(async () => (await look(page)).arrow).toEqual([bestMove(shown).slice(0, 4)]);
  expect([bestMove(shown).slice(0, 4)]).not.toEqual(ofGame);
  await backToGame(page).click();
  await expect.poll(async () => (await look(page)).arrow).toEqual(ofGame);
});

test('quick moves all get their marks', async ({ page }) => {
  await review(page, GAME, 8);
  await gameMove(page, 6).click();
  // Everything the engine card says, with the position it says it about.
  await page.evaluate(() => {
    const w = window as unknown as { seen: { fen: string; line: string }[] };
    w.seen = [];
    const line = document.querySelector('.engine-line')!;
    new MutationObserver(() => w.seen.push({
      fen: document.querySelector<HTMLInputElement>('#review-fen')!.value, line: line.textContent!,
    })).observe(line, { childList: true, characterData: true, subtree: true });
  });
  for (const move of ['f3g5', 'd7d5', 'e4d5', 'c6a5']) await play(page, move.slice(0, 2), move.slice(2, 4));
  await expect(lineMoves(page)).toHaveText([/^4\. Ng5/, /^d5/, /^5\. exd5/, /^Na5/]);
  await expect(lineMove(page, 4)).toHaveAttribute('aria-current', 'step');
  for (const id of [4, 3, 2, 1]) await label(page, id);
  const shown = await look(page);
  expect(shown.number).toMatch(NUMBER);
  expect(shown.fen).toContain('r1bqkb1r/ppp2ppp/5n2/n2Pp1N1/2B5/8/PPPP1PPP/RNBQK2R w');
  const seen = await page.evaluate(() => (window as unknown as { seen: { fen: string; line: string }[] }).seen);
  const claims = seen.filter(({ line }) => line !== '');
  expect(claims.length).toBeGreaterThan(0);
  for (const claim of claims) bestMove({ ...claim, number: '', arrow: [] });     // legal in the position shown
});

test('every kind of line gets its marks', async ({ page }) => {
  await review(page, PROMOTION, 8);
  await playAll(page, 'e2e4 a7a6 e4e5 d7d5 e5d6');             // from the start, with en passant
  await gameMove(page, 8).click();
  await playAll(page, 'g1f3 g8f6 g2g3 g7g6 f1g2 f8g7 e1g1');   // after the last move, with castling
  await play(page, 'e8', 'g8');
  await play(page, 'a7', 'b8');
  await button(page, 'Queen').click();
  await expect(lineMoves(page)).toHaveCount(14);
  await expect(lineMove(page, 14)).toContainText('axb8=Q');
  for (let id = 1; id <= 14; id++) await label(page, id);
  await expect(coach(page, 'tag')).toHaveText(/^9\. axb8=Q: /);
});

test('checkmate in a line needs no engine', async ({ page }) => {
  await openSaved(page, GAME, 8);
  const release = await holdEngine(page);
  await playAll(page, 'f2f3 e7e5 g2g4 d8h4');
  await expect(page.locator('.engine-words')).toHaveText('Black won');
  await expect(page.locator('.engine-line')).toHaveText('The game is over.');
  await expect(bar(page)).toHaveAttribute('aria-label', /Black won/);
  release();
  await label(page, 4);
  await expect(coach(page, 'tag')).toHaveText(/^2… Qh4#: /);
  await expect(coach(page, 'text')).toHaveText('This is checkmate.');
  await expect(arrows(page)).toHaveCount(0);
});

test('ratings that arrive in a line leave it alone', async ({ page }) => {
  await button(page, 'Set').click();                           // Growth badges need a rating
  await page.getByLabel('Rating (Lichess blitz)', { exact: true }).fill('400');
  await button(page, 'Save').click();
  await review(page, game('1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7#', '1-0'), 7);
  await page.getByRole('region', { name: 'Coach' }).getByRole('button', { name: 'Bob', exact: true }).click();
  await gameMove(page, 5).click();
  await expect(ratingProgress(page)).toBeVisible();
  await playAll(page, 'd7d5');
  await label(page, 1);
  await expect(ratingProgress(page)).toBeVisible();            // still to come
  const now = async () => ({ ...await look(page), said: await page.locator('.coach-speech').innerText() });
  const before = await now();
  expect(before.said).toContain('3… d5: ');
  await expect(ratingProgress(page)).toBeHidden();
  await expect(page.locator('[data-ply] .badge').first()).toBeVisible();
  expect(await now()).toEqual(before);
  await expect(lineMove(page, 1)).toHaveAttribute('aria-current', 'step');
  await backToGame(page).click();
  await expect(page.locator('[data-ply] .badge').first()).toBeVisible();
});

test('the ratings wait for your moves, and then go on', async ({ page }) => {
  const sent = await recordCommands(page);
  await review(page, GAME, 8);
  await gameMove(page, 6).click();
  await expect(ratingProgress(page)).toBeVisible();
  await playAll(page, 'f3g5 d7d5 e4d5 c6a5');
  const asked = (await sent()).length;
  for (const id of [1, 2, 3, 4]) await label(page, id);
  const searches = (await sent()).slice(asked).filter(c => c.startsWith('go '));
  // At most the one that was running or next in line when the moves were played.
  expect(searches.filter(c => c.includes('searchmoves')).length).toBeLessThanOrEqual(1);
  await expect(ratingProgress(page)).toBeHidden();
});

test('the Engine switch hides the evaluation and the arrow in a line', async ({ page }) => {
  await review(page, GAME, 8);
  await gameMove(page, 6).click();
  await playAll(page, 'f3g5');
  await label(page, 1);
  await expect(arrows(page)).toHaveCount(1);
  const engine = page.getByRole('switch', { name: 'Engine' });
  await engine.click();
  await expect(engineNumber(page)).toHaveText('Off');
  await expect(bar(page)).toHaveAttribute('aria-label', 'Evaluation: off');
  await expect(arrows(page)).toHaveCount(0);
  await playAll(page, 'd7d5');
  await label(page, 2);                                        // the marks and the coach go on
  await expect(engineNumber(page)).toHaveText('Off');
  await expect(arrows(page)).toHaveCount(0);
  await engine.click();
  await expect(engineNumber(page)).toHaveText(NUMBER);
  await expect(arrows(page)).toHaveCount(1);
});

test('an engine that fails leaves the board playable', async ({ page }) => {
  await openSaved(page, GAME, 8);
  await page.route('**/engine/*', route => route.abort());
  await gameMove(page, 6).click();
  await playAll(page, 'f3g5');
  await expect(page.getByText(STOPPED)).toBeVisible();
  await expect(engineNumber(page)).toHaveText('–');
  await expect(page.locator('.engine-words')).toHaveText('No evaluation');
  await expect(bar(page)).toHaveAttribute('aria-label', 'Evaluation: none');
  await expect(coach(page, 'tag')).toHaveText('4. Ng5');
  await expect(coach(page, 'title')).toHaveText('No evaluation for this move');
  await playAll(page, 'd7d5');
  await expect(page.getByText(STOPPED)).toBeVisible();
  await backToGame(page).click();                              // the game keeps its own
  await expect(engineNumber(page)).toHaveText(NUMBER);

  await page.unroute('**/engine/*');
  await lineMove(page, 2).click();
  await playAll(page, 'e4d5');                                 // the next move tries again
  for (const id of [1, 2, 3]) await label(page, id);
  await expect(page.getByText(STOPPED)).toBeHidden();
  await expect(engineNumber(page)).toHaveText(NUMBER);
});

test('leaving the review during the analysis of a line', async ({ page }) => {
  const sent = await recordCommands(page);
  await review(page, game('1. d4 d5'), 2);
  await expect(ratingProgress(page)).toBeVisible();
  await expect(ratingProgress(page)).toBeHidden();
  await button(page, 'New game').click();
  await review(page, GAME, 8);
  await expect(ratingProgress(page)).toBeVisible();
  await expect(ratingProgress(page)).toBeHidden();
  await playAll(page, 'b2b4 g8h6 b4b5 h6g4');
  await button(page, 'New game').click();
  const searches = async () => (await sent()).filter(c => c.startsWith('go ')).length;
  await page.locator('.reviews li', { hasText: 'Ann vs Bob' }).last().getByRole('button', { name: 'Open' }).click();
  await expect(page.locator('[data-ply]')).toHaveCount(2);
  await expect(arrows(page)).toHaveCount(0);                   // the line's arrow goes with the next frame
  const asked = await searches();
  const before = { ...await look(page), said: await page.locator('.coach-speech').innerText() };
  await page.waitForTimeout(4000);                             // longer than the four searches would take
  expect(await searches()).toBe(asked);
  expect({ ...await look(page), said: await page.locator('.coach-speech').innerText() }).toEqual(before);
  await expect(lineMoves(page)).toHaveCount(0);
  // The same first position in another review: it is analyzed as usual.
  await playAll(page, 'b2b4');
  await label(page, 1);
  await expect(coach(page, 'tag')).toHaveText(/^1\. b4: /);
});

test('the coach speaks once per own move', async ({ page }) => {
  await openSaved(page, GAME, 8);
  const release = await holdEngine(page);
  await gameMove(page, 6).click();
  await page.evaluate(() => {
    const w = window as unknown as { said: [string, string][] };
    w.said = [];
    new MutationObserver(records => w.said.push(...records
      .filter(r => r.type === 'characterData' || r.addedNodes.length > 0)
      .map((r): [string, string] => {
        const node = r.target instanceof Element ? r.target : r.target.parentElement!;
        return [node.className, node.textContent ?? ''];
      })))
      .observe(document.querySelector('.coach-speech')!, { childList: true, characterData: true, subtree: true });
  });
  const said = () => page.evaluate(() => (window as unknown as { said: [string, string][] }).said.splice(0));
  await playAll(page, 'f3g5');
  expect(await said()).toEqual([['coach-tag', '4. Ng5'], ['coach-title', 'Looking at your move']]);
  release();
  await label(page, 1);
  expect((await said()).map(([node]) => node)).toEqual(['coach-tag', 'coach-title', 'coach-text']);
  await page.getByRole('switch', { name: 'Engine' }).click();
  expect(await said()).toEqual([]);
});

test('the mistakes list and the side go on from a line', async ({ page }) => {
  await review(page, game('1. e4 e5 2. Ba6 bxa6 3. Nf3 Qg5 4. Nc3 Qxg2'), 8);
  const answer = (name: string) => page.getByRole('region', { name: 'Coach' }).getByRole('button', { name, exact: true }).click();
  await playAll(page, 'g2g4');                                 // a line from the start, where the side can be changed
  await label(page, 1);
  const comment = await coach(page, 'tag').textContent();
  await button(page, 'Change side').click();
  await expect(coach(page, 'title')).toHaveText('Which side were you?');
  await answer('Ann');
  await expect(coach(page, 'tag')).toHaveText(comment!);
  await expect(page.locator('.player-name').last()).toHaveText('Ann (You)');

  await gameMove(page, 4).click();
  await playAll(page, 'b1c3');
  await button(page, 'Jump to next mistake').click();
  await expect(current(page)).toHaveAttribute('data-ply', '7');       // 4. Nc3, not 2. Ba6 again
});

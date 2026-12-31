import { expect, test, type Page, type Route } from '@playwright/test';
import { button, pastePgn } from './support';

const cors = { 'access-control-allow-origin': '*' };
const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });

type Tags = Record<string, string>;
const pgn = (tags: Tags, moves = '1. e4 e5 2. Nf3 Nc6') =>
  [...Object.entries(tags).map(([name, value]) => `[${name} "${value}"]`), '', `${moves} ${tags.Result}`, ''].join('\n');

// `count` games of one time control, each against its own opponent so no two are the same game.
const series = (player: string, count: number, timeControl: string, prefix: string) =>
  Array.from({ length: count }, (_, i) => pgn({
    White: player, Black: `${prefix}${i + 1}`, Date: '2024.01.02', Result: '1-0',
    WhiteElo: '2001', BlackElo: String(1900 + i), TimeControl: timeControl,
  }));

const MAGNUS = [
  ...series('magnus', 27, '60+0', 'bullet'),
  ...series('magnus', 12, '180+2', 'blitz'),
  ...series('magnus', 1, '600+0', 'rapid'),
];
const RATINGS = { perfs: { bullet: { rating: 2000, games: 50 }, blitz: { rating: 1740, games: 20 } } };

const gamesRoute = (player: string) => `https://lichess.org/api/games/user/${player}?*`;
const userRoute = (player: string) => `https://lichess.org/api/user/${player}`;

async function mockGames(page: Page, player: string, games: string[]) {
  await page.route(gamesRoute(player), route =>
    route.fulfill({ status: 200, contentType: 'application/x-chess-pgn', headers: cors, body: games.join('\n') }));
}

async function mockLichess(page: Page, player = 'magnus', games = MAGNUS, ratings: unknown = RATINGS) {
  await mockGames(page, player, games);
  await page.route(userRoute(player), route => json(route, ratings));
}

async function find(page: Page, player = 'magnus', site = 'Lichess') {
  await page.getByLabel('Player name').fill(player);
  await page.getByRole('combobox', { name: 'Site', exact: true }).selectOption({ label: site });
  await page.getByRole('button', { name: 'Find games' }).click();
}

const bars = (page: Page) => page.locator('.group-bar');
const bar = (page: Page, type: string) => page.getByRole('button', { name: new RegExp(`^${type}\\b`) });
const rows = (page: Page) => page.locator('.found-game:visible');
const more = (page: Page) => page.getByRole('button', { name: 'Load more' });
const ratingOf = (page: Page, type: string) => bar(page, type).locator('.group-rating');

test.beforeEach(async ({ page }) => {
  await page.goto('./');
});

test('found games are bars by type with the rating of that type', async ({ page }) => {
  await mockLichess(page);
  await find(page);
  await expect(bars(page)).toHaveCount(3);
  await expect(ratingOf(page, 'Bullet')).toHaveText('2000');
  await expect(ratingOf(page, 'Blitz')).toHaveText('1740');
  await expect(ratingOf(page, 'Rapid')).toHaveText('');
  const expected = [['Bullet', '2000', '27 games'], ['Blitz', '1740', '12 games'], ['Rapid', '1 game']];
  for (const [i, parts] of expected.entries()) {
    for (const part of parts) await expect(bars(page).nth(i)).toContainText(part);
    await expect(bars(page).nth(i)).toHaveAttribute('aria-expanded', 'false');
  }
  await expect(rows(page)).toHaveCount(0);
});

test('a bar opens to 10 games, then 25, then all', async ({ page }) => {
  await mockLichess(page);
  await find(page);
  await bar(page, 'Bullet').click();
  await expect(bar(page, 'Bullet')).toHaveAttribute('aria-expanded', 'true');
  await expect(rows(page)).toHaveCount(10);
  await more(page).click();
  await expect(rows(page)).toHaveCount(25);
  await expect(rows(page).nth(10)).toBeFocused();
  await more(page).click();
  await expect(rows(page)).toHaveCount(27);
  await expect(rows(page).nth(25)).toBeFocused();
  await expect(more(page)).toBeHidden();

  await bar(page, 'Bullet').click();
  await expect(bar(page, 'Bullet')).toHaveAttribute('aria-expanded', 'false');
  await expect(rows(page)).toHaveCount(0);
  await bar(page, 'Bullet').click();
  await expect(rows(page)).toHaveCount(10);

  await bar(page, 'Blitz').click();
  await expect(rows(page)).toHaveCount(20);
  await expect(bar(page, 'Bullet')).toHaveAttribute('aria-expanded', 'true');
  const panel = await bar(page, 'Blitz').getAttribute('aria-controls');
  await expect(page.locator(`#${panel} .found-game`)).toHaveCount(10);
});

test('a game shows its time control, opponent, color, result and day', async ({ page }) => {
  await mockLichess(page);
  await find(page);
  await bar(page, 'Bullet').click();
  const first = rows(page).first();
  for (const part of ['1+0', 'bullet1 (1900)', 'White', 'Won', 'Jan 2, 2024']) await expect(first).toContainText(part);
  await expect(first).toHaveAccessibleName('1+0, against bullet1 (1900), as White, Won, Jan 2, 2024');
});

test('a game without a known side, time or day leaves those out', async ({ page }) => {
  await mockLichess(page, 'magnus', [pgn({ White: 'Ann', Black: 'Bob', Date: '????.??.??', Result: '1/2-1/2' })]);
  await find(page);
  await expect(bar(page, 'Other')).toContainText('1 game');
  await expect(ratingOf(page, 'Other')).toHaveText('');
  await bar(page, 'Other').click();
  await expect(rows(page)).toHaveAccessibleName('Ann vs Bob');
  await expect(rows(page)).toHaveText('Ann vs Bob');
});

test('picking a found game reviews it from the side of the player', async ({ page }) => {
  await mockLichess(page, 'magnus', [pgn(
    { White: 'Cat', Black: 'magnus', Date: '2024.01.03', Result: '0-1', TimeControl: '180+2' }, '1. d4 d5',
  )]);
  await find(page);
  await bar(page, 'Blitz').click();
  await rows(page).click();
  await expect(page.locator('.coach-text')).toContainText('You had Black');
});

const playerNames = (page: Page) => page.locator('.player-name');
// The rows of an earlier review stay in the page, hidden, until the next review is ready.
const reviewedMoves = (page: Page) => page.locator('[data-ply]:visible');
const FRIENDS = { White: 'friend', Black: 'me', Date: '2024.01.03', TimeControl: '180+2', Site: 'https://lichess.org/abcd1234' };

test('a picked game opens from the color in its row, with the rating of that color', async ({ page }) => {
  // Growth badges stop at 2500, so only Black's own rating can give one.
  await mockLichess(page, 'me', [pgn(
    { ...FRIENDS, Result: '1-0', WhiteElo: '2600', BlackElo: '400' }, '1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7#',
  )]);
  await find(page, 'me');
  await bar(page, 'Blitz').click();
  await expect(rows(page)).toHaveAccessibleName(/against friend \(2600\), as Black/);
  await rows(page).click();
  await expect(reviewedMoves(page)).toHaveCount(7);
  await expect(playerNames(page)).toHaveText(['friend', 'me (You)']);
  await expect(page.locator('.cg-wrap')).toHaveClass(/orientation-black/);
  await expect(page.locator('[data-ply] .badge[title^="Growth"]').first()).toBeVisible();
});

test('a game picked again keeps the side saved with its review', async ({ page }) => {
  await mockLichess(page, 'me', [pgn({ ...FRIENDS, Result: '0-1' }, '1. d4 d5')]);
  await find(page, 'me');
  await bar(page, 'Blitz').click();
  await rows(page).click();
  await expect(playerNames(page)).toHaveText(['friend', 'me (You)']);
  for (const [answer, names] of [['friend', ['me', 'friend (You)']], ['Neither', ['me', 'friend']]] as const) {
    await page.getByRole('button', { name: 'Change side' }).click();
    await page.getByRole('region', { name: 'Coach' }).getByRole('button', { name: answer, exact: true }).click();
    await page.getByRole('button', { name: 'New game' }).click();
    await rows(page).click();
    await expect(reviewedMoves(page)).toHaveCount(2);
    await expect(playerNames(page)).toHaveText([...names]);
  }
});

test('a game that cannot be reviewed says so where it can be seen', async ({ page }) => {
  const empty = pgn({ White: 'magnus', Black: 'nobody', Date: '2024.01.01', Result: '1-0', TimeControl: '60+0' }, '');
  await mockLichess(page, 'magnus', [...series('magnus', 30, '60+0', 'bullet'), empty]);
  await find(page);
  await bar(page, 'Bullet').click();
  await more(page).click();
  await more(page).click();
  await rows(page).last().click();
  await expect(page.getByRole('alert')).toHaveText('This game has no moves.');
  await expect(page.getByRole('alert')).toBeInViewport();
});

test('ratings that cannot be loaded leave the bars', async ({ page }) => {
  await mockGames(page, 'magnus', MAGNUS);
  await page.route(userRoute('magnus'), route => json(route, {}, 500));
  const failed = page.waitForResponse(userRoute('magnus'));
  await find(page);
  await failed;
  await expect(bars(page)).toHaveCount(3);
  await expect(page.locator('.group-rating')).toHaveText(['', '', '']);
  await expect(page.getByRole('alert')).toBeHidden();
});

test('chess.com games show Daily', async ({ page }) => {
  const base = 'https://api.chess.com/pub/player/magnus';
  await page.route(`${base}/games/archives`, route => json(route, { archives: [`${base}/games/2024/01`] }));
  await page.route(`${base}/games/2024/01`, route => json(route, {
    games: [{
      rules: 'chess',
      pgn: pgn({ White: 'magnus', Black: 'Bob', Date: '2024.01.02', Result: '0-1', TimeControl: '1/86400' }),
    }],
  }));
  await page.route(`${base}/stats`, route => json(route, { chess_daily: { last: { rating: 1500 } } }));
  await find(page, 'magnus', 'Chess.com');
  await expect(bars(page)).toHaveCount(1);
  await expect(ratingOf(page, 'Daily')).toHaveText('1500');
  await bar(page, 'Daily').click();
  await expect(rows(page)).toContainText('1 day');
  await expect(rows(page)).toContainText('Lost');
});

test('a second search replaces the first', async ({ page }) => {
  await mockLichess(page);
  await mockLichess(page, 'other', series('other', 2, '180+0', 'foe'), { perfs: { blitz: { rating: 1111, games: 3 } } });
  await find(page);
  await bar(page, 'Bullet').click();
  await expect(rows(page)).toHaveCount(10);
  await find(page, 'other');
  await expect(bars(page)).toHaveCount(1);
  await expect(ratingOf(page, 'Blitz')).toHaveText('1111');
  await expect(bar(page, 'Blitz')).toHaveAttribute('aria-expanded', 'false');
  await expect(rows(page)).toHaveCount(0);
});

// Holds a mocked address back until `release` is called.
async function held(page: Page, url: string, answer: (route: Route) => Promise<void>) {
  let release = () => {};
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(url, async route => {
    await gate;
    await answer(route);
  });
  return () => release();
}

test('ratings that arrive late stay off the next search', async ({ page }) => {
  await mockGames(page, 'magnus', MAGNUS);
  const release = await held(page, userRoute('magnus'), route => json(route, RATINGS));
  await mockLichess(page, 'other', series('other', 2, '180+0', 'foe'), { perfs: { blitz: { rating: 1111, games: 3 } } });
  await find(page);
  await expect(bars(page)).toHaveCount(3);
  await find(page, 'other');
  await expect(ratingOf(page, 'Blitz')).toHaveText('1111');
  const late = page.waitForResponse(userRoute('magnus'));
  release();
  await (await late).finished();
  // Lets the page read the answer before the bars are checked.
  await page.evaluate(() => new Promise(done => setTimeout(done, 200)));
  await expect(ratingOf(page, 'Blitz')).toHaveText('1111');
});

test('a slow search cannot be overtaken by a second one', async ({ page }) => {
  const release = await held(page, gamesRoute('magnus'), route =>
    route.fulfill({ status: 200, contentType: 'application/x-chess-pgn', headers: cors, body: MAGNUS.join('\n') }));
  await page.route(userRoute('magnus'), route => json(route, RATINGS));
  await find(page);
  await expect(page.getByRole('button', { name: 'Find games' })).toBeDisabled();
  await page.getByLabel('Player name').fill('other');
  await page.getByLabel('Player name').press('Enter');
  release();
  await expect(ratingOf(page, 'Bullet')).toHaveText('2000');
  await expect(bars(page)).toHaveCount(3);
});

const FRIENDLY = pgn({ White: 'Ann', Black: 'Bob', Date: '2024.01.02', Result: '*' });
const reviewsPanel = (page: Page) => page.locator('.panel').filter({ has: page.getByRole('heading', { name: 'Your reviews' }) });

test('the main page asks only for a username', async ({ page }) => {
  await expect(page.locator('.panel:visible')).toHaveCount(1);
  await expect(page.locator('.panel:visible').getByRole('heading')).toHaveText('Find games by player');
  for (const text of ['Paste a PGN', 'Review a game', 'Your rating', /^Rating for other games/, 'Your reviews', 'No saved reviews yet.']) {
    await expect(page.getByText(text), String(text)).toBeHidden();
  }
});

test('saved reviews show below the username', async ({ page }) => {
  await pastePgn(page, FRIENDLY);
  await expect(reviewedMoves(page)).toHaveCount(4);
  await button(page, 'New game').click();
  await expect(reviewsPanel(page).locator('li')).toHaveCount(1);
  await expect(reviewsPanel(page)).toContainText('Ann vs Bob');
  const [search, reviews] = [(await page.getByLabel('Player name').boundingBox())!, (await reviewsPanel(page).boundingBox())!];
  expect(reviews.y).toBeGreaterThan(search.y + search.height);
  await reviewsPanel(page).getByRole('button', { name: 'Delete' }).click();
  await expect(reviewsPanel(page)).toBeHidden();
});

test('a rating saved by an older version is ignored', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.evaluate(() => localStorage.setItem('bodurfish.profile',
    JSON.stringify({ rating: 1406, source: 'manual', names: ['Ann'] })));
  await page.reload();
  await expect(page.getByLabel('Player name')).toBeVisible();
  await pastePgn(page, FRIENDLY);
  await expect(reviewedMoves(page)).toHaveCount(4);
  await page.getByRole('region', { name: 'Coach' }).getByRole('button', { name: 'Ann', exact: true }).click();
  await expect(page.getByText(/^Finding Growth moves/)).toBeHidden();
  const counts = (kind: string) => page.locator('.move-summary tbody tr').filter({ hasText: kind }).locator('.count').first();
  await expect(counts('Heroic')).toHaveText(/^\d/);              // the move ratings are there
  await expect(counts('Growth')).toHaveText('–');
  expect(errors).toEqual([]);
});

test('the list fits a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await mockLichess(page, 'magnus', series('magnus', 3, '180+2', 'a-very-long-opponent-name-without-any-break'));
  await find(page);
  await bar(page, 'Blitz').click();
  await expect(rows(page)).toHaveCount(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

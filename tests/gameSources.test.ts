import { expect, test, vi } from 'vitest';
import { blitzRating, recentGames } from '../src/core/gameSources';

const pgn = (white: string) => `[White "${white}"]\n[Black "X"]\n\n1. e4 *`;
const json = (body: unknown) => new Response(JSON.stringify(body));
const fakeFetch = (routes: Record<string, () => Response>) =>
  vi.fn(async (url: string | URL | Request) => (routes[String(url)] ?? (() => new Response('', { status: 404 })))());
const months = (n: number) => Array.from({ length: n }, (_, i) => `https://api.chess.com/pub/player/some/games/2026/0${i + 1}`);
const monthOf = (prefix: string, count: number, rules = 'chess') =>
  Array.from({ length: count }, (_, i) => ({ rules, pgn: pgn(`${prefix}${i}`) }));

test('lichess request', async () => {
  const url = 'https://lichess.org/api/games/user/Some%20Name?max=20&clocks=false&evals=false&perfType=ultraBullet,bullet,blitz,rapid,classical,correspondence';
  const fetchFn = fakeFetch({ [url]: () => new Response(`${pgn('A')}\n\n${pgn('B')}\n`) });
  const games = await recentGames('lichess', '  Some Name ', fetchFn as typeof fetch);
  expect(games.map(g => g.white)).toEqual(['A', 'B']);
  expect(fetchFn).toHaveBeenCalledWith(url, { headers: { Accept: 'application/x-chess-pgn' } });
});

test('chess.com request', async () => {
  const [m1, m2, m3, m4] = months(4);
  const fetchFn = fakeFetch({
    'https://api.chess.com/pub/player/some/games/archives': () => json({ archives: [m1, m2, m3, m4] }),
    [m4]: () => json({ games: monthOf('d', 5) }),
    [m3]: () => json({ games: monthOf('c', 5) }),
    [m2]: () => json({ games: monthOf('b', 5) }),
    [m1]: () => json({ games: monthOf('a', 5) }),
  });
  const games = await recentGames('chesscom', ' Some ', fetchFn as typeof fetch);
  expect(fetchFn.mock.calls.map(c => c[0])).toEqual(['https://api.chess.com/pub/player/some/games/archives', m4, m3, m2]);
  expect(games).toHaveLength(15);
});

test('chess.com stops once 20 games are found', async () => {
  const [m1, m2] = months(2);
  const fetchFn = fakeFetch({
    'https://api.chess.com/pub/player/some/games/archives': () => json({ archives: [m1, m2] }),
    [m2]: () => json({ games: monthOf('b', 25) }),
  });
  const games = await recentGames('chesscom', 'Some', fetchFn as typeof fetch);
  expect(fetchFn).toHaveBeenCalledTimes(2);
  expect(games).toHaveLength(20);
});

test("chess.com keeps only games with rules === 'chess' and returns the newest first", async () => {
  const [m1, m2] = months(2);
  const fetchFn = fakeFetch({
    'https://api.chess.com/pub/player/some/games/archives': () => json({ archives: [m1, m2] }),
    [m2]: () => json({ games: [...monthOf('b', 2), ...monthOf('v', 1, 'chess960')] }),
    [m1]: () => json({ games: monthOf('a', 2) }),
  });
  const games = await recentGames('chesscom', 'Some', fetchFn as typeof fetch);
  expect(games.map(g => g.white)).toEqual(['b1', 'b0', 'a1', 'a0']);
});

const status = (code: number) => fakeFetch({}).mockImplementation(async () => new Response('', { status: code }));

test.each([
  ['no-name', 'lichess', '  ', status(200), 'Enter a player name first.'],
  ['not-found', 'lichess', 'Nobody', status(404), 'No player called "Nobody" was found on Lichess.'],
  ['not-found', 'chesscom', 'Nobody', status(404), 'No player called "Nobody" was found on Chess.com.'],
  ['no-games', 'lichess', 'Quiet', status(200), '"Quiet" has no recent standard games on Lichess.'],
  ['no-games', 'chesscom', 'Quiet', fakeFetch({ 'https://api.chess.com/pub/player/quiet/games/archives': () => json({ archives: [] }) }),
    '"Quiet" has no recent standard games on Chess.com.'],
  ['busy', 'chesscom', 'Some', status(429), 'Chess.com is busy. Wait a minute and try again.'],
  ['unreachable', 'lichess', 'Some', fakeFetch({}).mockRejectedValue(new TypeError('Failed to fetch')),
    'Lichess could not be reached. You can paste the game as PGN instead.'],
  ['unreachable', 'lichess', 'Some', status(500), 'Lichess could not be reached. You can paste the game as PGN instead.'],
] as const)('%s on %s', async (code, site, player, fetchFn, message) => {
  await expect(recentGames(site, player, fetchFn as typeof fetch)).rejects.toMatchObject({ code, message });
});

test.each([
  ['an HTML page instead of JSON', () => new Response('<html>maintenance</html>')],
  ['JSON without archives', () => json({})],
])('chess.com archives with %s is unreachable', async (_, archives) => {
  const fetchFn = fakeFetch({ 'https://api.chess.com/pub/player/some/games/archives': archives });
  await expect(recentGames('chesscom', 'Some', fetchFn as typeof fetch)).rejects.toMatchObject({ code: 'unreachable' });
});

test('a chess.com month that fails is unreachable, not an unknown player', async () => {
  const [m1] = months(1);
  for (const month of [() => new Response('', { status: 404 }), () => json({})]) {
    const fetchFn = fakeFetch({ 'https://api.chess.com/pub/player/some/games/archives': () => json({ archives: [m1] }), [m1]: month });
    await expect(recentGames('chesscom', 'Some', fetchFn as typeof fetch)).rejects.toMatchObject({ code: 'unreachable' });
  }
});

test('chess.com games without a readable pgn are skipped', async () => {
  const [m1] = months(1);
  const fetchFn = fakeFetch({
    'https://api.chess.com/pub/player/some/games/archives': () => json({ archives: [m1] }),
    [m1]: () => json({ games: [{ rules: 'chess' }, { rules: 'chess', pgn: '' }, ...monthOf('a', 1)] }),
  });
  expect((await recentGames('chesscom', 'Some', fetchFn as typeof fetch)).map(g => g.white)).toEqual(['a0']);
});

test('a lichess download that breaks halfway is unreachable', async () => {
  const body = new ReadableStream({ start(c) { c.error(new Error('connection reset')); } });
  const fetchFn = vi.fn(async () => new Response(body));
  await expect(recentGames('lichess', 'Some', fetchFn as typeof fetch)).rejects.toMatchObject({ code: 'unreachable' });
});

const LICHESS_USER = 'https://lichess.org/api/user/DrNykterstein';
const CHESSCOM_STATS = 'https://api.chess.com/pub/player/erik/stats';

test('blitzRating reads the lichess blitz rating', async () => {
  const fetchFn = fakeFetch({ [LICHESS_USER]: () => json({ perfs: { blitz: { rating: 3131, games: 40 } } }) });
  expect(await blitzRating('lichess', ' DrNykterstein ', fetchFn as typeof fetch)).toBe(3131);
});

test('blitzRating reads the chess.com blitz rating from a lowercased name', async () => {
  const fetchFn = fakeFetch({ [CHESSCOM_STATS]: () => json({ chess_blitz: { last: { rating: 3300 } } }) });
  expect(await blitzRating('chesscom', 'Erik', fetchFn as typeof fetch)).toBe(3300);
});

test.each([
  ['lichess', 'no blitz entry', {}],
  ['lichess', 'blitz with no games', { perfs: { blitz: { rating: 1500, games: 0 } } }],
  ['chesscom', 'no blitz entry', {}],
  ['chesscom', 'blitz with no last rating', { chess_blitz: {} }],
] as const)('blitzRating on %s with %s is no-rating', async (site, _, body) => {
  const player = site === 'lichess' ? 'DrNykterstein' : 'erik';
  const fetchFn = fakeFetch({ [LICHESS_USER]: () => json(body), [CHESSCOM_STATS]: () => json(body) });
  const name = site === 'lichess' ? 'Lichess' : 'Chess.com';
  await expect(blitzRating(site, player, fetchFn as typeof fetch)).rejects.toMatchObject({
    code: 'no-rating', message: `"${player}" has no blitz rating on ${name}.`,
  });
});

test.each([
  ['no-name', '  ', status(200)],
  ['not-found', 'Nobody', status(404)],
  ['busy', 'Some', status(429)],
  ['unreachable', 'Some', status(500)],
  ['unreachable', 'Some', fakeFetch({}).mockRejectedValue(new TypeError('Failed to fetch'))],
  ['unreachable', 'Some', fakeFetch({}).mockImplementation(async () => new Response('<html>'))],
] as const)('blitzRating failure %s', async (code, player, fetchFn) => {
  await expect(blitzRating('lichess', player, fetchFn as typeof fetch)).rejects.toMatchObject({ code });
});

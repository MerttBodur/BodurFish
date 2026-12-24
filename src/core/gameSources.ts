import { SITE_TYPES, type GameType, type Site } from './gameTypes';
import { listGames } from './pgn';
import type { GameSummary } from './types';

export type { Site };
export type PlayerRatings = Partial<Record<GameType, number>>;
export type SourceErrorCode = 'no-name' | 'not-found' | 'no-games' | 'no-rating' | 'busy' | 'unreachable';

const SITE_NAMES: Record<Site, string> = { lichess: 'Lichess', chesscom: 'Chess.com' };
const MAX_GAMES = 50;
const MAX_MONTHS = 12;

export class SourceError extends Error {
  constructor(readonly code: SourceErrorCode, site: Site, player: string) {
    const name = SITE_NAMES[site];
    super({
      'no-name': 'Enter a player name first.',
      'not-found': `No player called "${player}" was found on ${name}.`,
      'no-games': `"${player}" has no recent standard games on ${name}.`,
      'no-rating': `"${player}" has no blitz rating on ${name}.`,
      'busy': `${name} is busy. Wait a minute and try again.`,
      'unreachable': `${name} could not be reached. You can load the game as a PGN on the Analyze page instead.`,
    }[code]);
  }
}

interface ChessComGame { rules: string; pgn?: string }

// `read` runs inside the guard, so a broken download or an unexpected body is 'unreachable' too.
// Only a 404 on the player's own address means the player does not exist.
async function get<T>(
  fetchFn: typeof fetch, fail: (code: SourceErrorCode) => SourceError,
  url: string, read: (res: Response) => Promise<T>, init?: RequestInit, isPlayerUrl = false,
): Promise<T> {
  let res: Response;
  try {
    res = await fetchFn(url, init);
  } catch {
    throw fail('unreachable');
  }
  if (res.status === 404 && isPlayerUrl) throw fail('not-found');
  if (res.status === 429) throw fail('busy');
  if (!res.ok) throw fail('unreachable');
  try {
    return await read(res);
  } catch {
    throw fail('unreachable');
  }
}

export async function recentGames(site: Site, player: string, fetchFn: typeof fetch = fetch): Promise<GameSummary[]> {
  const name = player.trim();
  const fail = (code: SourceErrorCode) => new SourceError(code, site, name);
  if (!name) throw fail('no-name');
  const fetchJson = <T>(url: string, read: (res: Response) => Promise<T>, init?: RequestInit, isPlayerUrl = false) =>
    get(fetchFn, fail, url, read, init, isPlayerUrl);

  const listOf = <T>(key: string) => async (res: Response): Promise<T[]> => {
    const list = (await res.json())[key];
    if (!Array.isArray(list)) throw new Error(`no ${key}`);
    return list;
  };

  let games: GameSummary[];
  if (site === 'lichess') {
    const url = `https://lichess.org/api/games/user/${encodeURIComponent(name)}?max=${MAX_GAMES}&clocks=false&evals=false`
      + '&perfType=ultraBullet,bullet,blitz,rapid,classical,correspondence';
    games = listGames(await fetchJson(url, res => res.text(), { headers: { Accept: 'application/x-chess-pgn' } }, true));
  } else {
    const base = `https://api.chess.com/pub/player/${encodeURIComponent(name.toLowerCase())}/games/archives`;
    const archives = await fetchJson(base, listOf<string>('archives'), undefined, true);
    games = [];
    for (const month of archives.slice(-MAX_MONTHS).reverse()) {
      if (games.length >= MAX_GAMES) break;
      const monthGames = await fetchJson(month, listOf<ChessComGame>('games'));
      games.push(...monthGames.filter(g => g.rules === 'chess').reverse().flatMap(g => listGames(g.pgn ?? '').slice(0, 1)));
    }
  }
  if (games.length === 0) throw fail('no-games');
  return games.slice(0, MAX_GAMES);
}

// The body is outside data: anything but a finite number means no rating for that type.
function readRatings(site: Site, body: any): PlayerRatings {
  return Object.fromEntries(SITE_TYPES[site].flatMap(type => {
    const perf = site === 'lichess' ? body?.perfs?.[type] : body?.[`chess_${type}`]?.last;
    if (site === 'lichess' && !(perf?.games > 0)) return [];
    return Number.isFinite(perf?.rating) ? [[type, perf.rating]] : [];
  }));
}

export async function playerRatings(site: Site, player: string, fetchFn: typeof fetch = fetch): Promise<PlayerRatings> {
  const name = player.trim();
  const fail = (code: SourceErrorCode) => new SourceError(code, site, name);
  if (!name) throw fail('no-name');

  const url = site === 'lichess'
    ? `https://lichess.org/api/user/${encodeURIComponent(name)}`
    : `https://api.chess.com/pub/player/${encodeURIComponent(name.toLowerCase())}/stats`;
  return get(fetchFn, fail, url, async res => readRatings(site, await res.json()), undefined, true);
}

export async function blitzRating(site: Site, player: string, fetchFn: typeof fetch = fetch): Promise<number> {
  const { blitz } = await playerRatings(site, player, fetchFn);
  if (blitz === undefined) throw new SourceError('no-rating', site, player.trim());
  return blitz;
}

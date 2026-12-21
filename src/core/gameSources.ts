import { listGames } from './pgn';
import type { GameSummary } from './types';

export type Site = 'lichess' | 'chesscom';
export type SourceErrorCode = 'no-name' | 'not-found' | 'no-games' | 'busy' | 'unreachable';

const SITE_NAMES: Record<Site, string> = { lichess: 'Lichess', chesscom: 'Chess.com' };
const MAX_GAMES = 20;
const MAX_MONTHS = 3;

export class SourceError extends Error {
  constructor(readonly code: SourceErrorCode, site: Site, player: string) {
    const name = SITE_NAMES[site];
    super({
      'no-name': 'Enter a player name first.',
      'not-found': `No player called "${player}" was found on ${name}.`,
      'no-games': `"${player}" has no recent standard games on ${name}.`,
      'busy': `${name} is busy. Wait a minute and try again.`,
      'unreachable': `${name} could not be reached. You can paste the game as PGN instead.`,
    }[code]);
  }
}

interface ChessComGame { rules: string; pgn?: string }

export async function recentGames(site: Site, player: string, fetchFn: typeof fetch = fetch): Promise<GameSummary[]> {
  const name = player.trim();
  const fail = (code: SourceErrorCode) => new SourceError(code, site, name);
  if (!name) throw fail('no-name');

  // `read` runs inside the guard, so a broken download or an unexpected body is 'unreachable' too.
  // Only a 404 on the player's own address means the player does not exist.
  const get = async <T>(url: string, read: (res: Response) => Promise<T>, init?: RequestInit, isPlayerUrl = false): Promise<T> => {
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
  };
  const listOf = <T>(key: string) => async (res: Response): Promise<T[]> => {
    const list = (await res.json())[key];
    if (!Array.isArray(list)) throw new Error(`no ${key}`);
    return list;
  };

  let games: GameSummary[];
  if (site === 'lichess') {
    const url = `https://lichess.org/api/games/user/${encodeURIComponent(name)}?max=${MAX_GAMES}&clocks=false&evals=false`
      + '&perfType=ultraBullet,bullet,blitz,rapid,classical,correspondence';
    games = listGames(await get(url, res => res.text(), { headers: { Accept: 'application/x-chess-pgn' } }, true));
  } else {
    const base = `https://api.chess.com/pub/player/${encodeURIComponent(name.toLowerCase())}/games/archives`;
    const archives = await get(base, listOf<string>('archives'), undefined, true);
    games = [];
    for (const month of archives.slice(-MAX_MONTHS).reverse()) {
      if (games.length >= MAX_GAMES) break;
      const monthGames = await get(month, listOf<ChessComGame>('games'));
      games.push(...monthGames.filter(g => g.rules === 'chess').reverse().flatMap(g => listGames(g.pgn ?? '').slice(0, 1)));
    }
  }
  if (games.length === 0) throw fail('no-games');
  return games.slice(0, MAX_GAMES);
}

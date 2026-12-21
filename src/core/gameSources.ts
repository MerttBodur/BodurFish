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

interface ChessComGame { rules: string; pgn: string }

export async function recentGames(site: Site, player: string, fetchFn: typeof fetch = fetch): Promise<GameSummary[]> {
  const name = player.trim();
  const fail = (code: SourceErrorCode) => new SourceError(code, site, name);
  if (!name) throw fail('no-name');

  const get = async (url: string, init?: RequestInit) => {
    let res: Response;
    try {
      res = await fetchFn(url, init);
    } catch {
      throw fail('unreachable');
    }
    if (res.status === 404) throw fail('not-found');
    if (res.status === 429) throw fail('busy');
    if (!res.ok) throw fail('unreachable');
    return res;
  };

  let games: GameSummary[];
  if (site === 'lichess') {
    const url = `https://lichess.org/api/games/user/${encodeURIComponent(name)}?max=${MAX_GAMES}&clocks=false&evals=false`
      + '&perfType=ultraBullet,bullet,blitz,rapid,classical,correspondence';
    games = listGames(await (await get(url, { headers: { Accept: 'application/x-chess-pgn' } })).text());
  } else {
    const base = `https://api.chess.com/pub/player/${encodeURIComponent(name.toLowerCase())}/games/archives`;
    const { archives } = await (await get(base)).json() as { archives: string[] };
    games = [];
    for (const month of archives.slice(-MAX_MONTHS).reverse()) {
      if (games.length >= MAX_GAMES) break;
      const { games: monthGames } = await (await get(month)).json() as { games: ChessComGame[] };
      games.push(...monthGames.filter(g => g.rules === 'chess').reverse().map(g => listGames(g.pgn)[0]));
    }
  }
  if (games.length === 0) throw fail('no-games');
  return games.slice(0, MAX_GAMES);
}

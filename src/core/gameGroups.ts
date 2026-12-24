import { SITE_TYPES, gameType, timeText, type GameType, type Site } from './gameTypes';
import type { Color, GameSummary } from './types';

export interface FoundGame {
  summary: GameSummary;
  color: Color | null;                          // the player's side; null when neither name matches
  opponent: string;                             // "White vs Black" when color is null
  opponentElo: number | null;
  outcome: 'Won' | 'Lost' | 'Draw' | null;      // null when unfinished or color is null
  time: string | null;
}
export interface GameGroup { type: GameType | null; games: FoundGame[] }    // newest first, as downloaded

const SHOWN_STEPS = [10, 25, 50];
const WINNERS: Record<string, Color> = { '1-0': 'w', '0-1': 'b' };
const DATE = /^(\d{4})\.(\d{2})\.(\d{2})$/;

const fold = (name: string) => name.trim().toLowerCase();

function outcomeOf(result: string, color: Color | null): FoundGame['outcome'] {
  if (!color) return null;
  if (result === '1/2-1/2') return 'Draw';
  const winner = WINNERS[result];
  if (!winner) return null;
  return winner === color ? 'Won' : 'Lost';
}

function foundGame(summary: GameSummary, name: string): FoundGame {
  const { white, black, result, whiteElo, blackElo, timeControl } = summary;
  const color = fold(white) === name ? 'w' : fold(black) === name ? 'b' : null;
  return {
    summary,
    color,
    opponent: color ? (color === 'w' ? black : white) : `${white} vs ${black}`,
    opponentElo: color ? (color === 'w' ? blackElo : whiteElo) ?? null : null,
    outcome: outcomeOf(result, color),
    time: timeText(timeControl),
  };
}

// The site's types run from fastest to slowest; games without a known type come last.
export function groupGames(games: readonly GameSummary[], site: Site, player: string): GameGroup[] {
  const name = fold(player);
  const typed = games.map(g => ({ type: gameType(site, g.timeControl), game: foundGame(g, name) }));
  return [...SITE_TYPES[site], null]
    .map(type => ({ type, games: typed.filter(t => t.type === type).map(t => t.game) }))
    .filter(group => group.games.length > 0);
}

export function nextCount(shown: number, total: number): number {
  return Math.min(SHOWN_STEPS.find(step => step > shown) ?? total, total);
}

export function dayText(date: string, today: Date): string {
  const m = DATE.exec(date);
  if (!m) return '';
  const [year, month, day] = [Number(m[1]), Number(m[2]) - 1, Number(m[3])];
  const read = new Date(year, month, day);
  // Date rolls an impossible day over into the next month.
  if (read.getFullYear() !== year || read.getMonth() !== month || read.getDate() !== day) return '';
  return read.toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', ...(year !== today.getFullYear() && { year: 'numeric' }),
  });
}

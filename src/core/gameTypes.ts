export type Site = 'lichess' | 'chesscom';
export type GameType = 'ultraBullet' | 'bullet' | 'blitz' | 'rapid' | 'classical' | 'correspondence' | 'daily';

export const TYPE_NAMES: Record<GameType, string> = {
  ultraBullet: 'UltraBullet', bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid',
  classical: 'Classical', correspondence: 'Correspondence', daily: 'Daily',
};

export const SITE_TYPES: Record<Site, readonly GameType[]> = {
  lichess: ['ultraBullet', 'bullet', 'blitz', 'rapid', 'classical', 'correspondence'],
  chesscom: ['bullet', 'blitz', 'rapid', 'daily'],
};

// A clock game is of the first type whose limit its estimated length is under, in seconds.
const LIMITS: Record<Site, readonly (readonly [number, GameType])[]> = {
  lichess: [[30, 'ultraBullet'], [180, 'bullet'], [480, 'blitz'], [1500, 'rapid'], [Infinity, 'classical']],
  chesscom: [[180, 'bullet'], [600, 'blitz'], [Infinity, 'rapid']],
};
const MOVES_PER_GAME = 40;    // the increments counted into a game's length
const CLOCK = /^(\d+)(?:\+(\d+))?$/;
const DAILY = /^1\/(\d+)$/;   // Chess.com: one move per so many seconds
const SECONDS_PER_DAY = 86_400;
const FRACTIONS: Record<number, string> = { 0: '', 15: '¼', 30: '½', 45: '¾' };

function readClock(timeControl: string | undefined): { start: number; increment: number } | null {
  const m = CLOCK.exec(timeControl ?? '');
  return m ? { start: Number(m[1]), increment: Number(m[2] ?? 0) } : null;
}

export function siteOf(siteTag: string | undefined): Site | null {
  if (/lichess\.org/i.test(siteTag ?? '')) return 'lichess';
  return /chess\.com/i.test(siteTag ?? '') ? 'chesscom' : null;
}

export function gameType(site: Site, timeControl: string | undefined): GameType | null {
  if (site === 'lichess' && timeControl === '-') return 'correspondence';
  if (site === 'chesscom' && DAILY.test(timeControl ?? '')) return 'daily';
  const clock = readClock(timeControl);
  if (!clock) return null;
  const length = clock.start + MOVES_PER_GAME * clock.increment;
  return LIMITS[site].find(([limit]) => length < limit)?.[1] ?? null;
}

// The starting time in minutes, with quarters as fractions; other times stay in seconds.
function startText(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const fraction = FRACTIONS[seconds % 60];
  if (fraction === undefined) return `${seconds}s`;
  return `${minutes || (fraction ? '' : 0)}${fraction}`;
}

export function timeText(timeControl: string | undefined): string | null {
  const daily = DAILY.exec(timeControl ?? '');
  if (daily) {
    const days = Number(daily[1]) / SECONDS_PER_DAY;
    return `${days} ${days === 1 ? 'day' : 'days'}`;
  }
  const clock = readClock(timeControl);
  return clock && `${startText(clock.start)}+${clock.increment}`;
}

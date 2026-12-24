import type { GameType, Site } from './gameTypes';

export const MIN_RATING = 400;
export const MAX_RATING = 3300;

export const LEVEL_CHOICES: readonly { name: string; rating: number }[] = [
  { name: 'Beginner', rating: 800 },
  { name: 'Novice', rating: 1100 },
  { name: 'Intermediate', rating: 1400 },
  { name: 'Club player', rating: 1700 },
  { name: 'Strong club player', rating: 2000 },
  { name: 'Expert', rating: 2300 },
  { name: 'Master', rating: 2500 },
];

export function isValidRating(n: number): boolean {
  return Number.isInteger(n) && n >= MIN_RATING && n <= MAX_RATING;
}

// [rating on the source scale, Lichess blitz rating] pairs.
type Anchors = readonly (readonly [number, number])[];

// From https://chessgoals.com/rating-comparison/, read 2026-12-24. The columns, in order:
// Chess.com blitz, bullet, rapid; Lichess blitz, bullet, rapid, classical.
const ROWS: readonly (readonly number[])[] = [
  [500, 550, 815, 1090, 1060, 1290, 1505],
  [600, 615, 905, 1160, 1120, 1360, 1540],
  [700, 685, 995, 1225, 1180, 1425, 1575],
  [800, 760, 1085, 1290, 1240, 1490, 1610],
  [900, 840, 1170, 1360, 1305, 1555, 1650],
  [1000, 920, 1255, 1425, 1375, 1615, 1690],
  [1100, 1010, 1340, 1490, 1445, 1680, 1730],
  [1150, 1055, 1380, 1525, 1480, 1710, 1750],
  [1200, 1100, 1420, 1555, 1515, 1740, 1770],
  [1250, 1145, 1460, 1590, 1550, 1765, 1795],
  [1300, 1195, 1500, 1620, 1585, 1795, 1815],
  [1350, 1240, 1540, 1655, 1625, 1825, 1835],
  [1400, 1290, 1580, 1685, 1660, 1850, 1860],
  [1450, 1340, 1620, 1720, 1700, 1880, 1880],
  [1500, 1385, 1655, 1755, 1735, 1905, 1900],
  [1550, 1435, 1690, 1785, 1775, 1935, 1925],
  [1600, 1485, 1730, 1820, 1815, 1960, 1945],
  [1650, 1540, 1765, 1850, 1855, 1990, 1970],
  [1700, 1590, 1800, 1885, 1890, 2015, 1990],
  [1750, 1640, 1835, 1915, 1930, 2040, 2015],
  [1800, 1690, 1870, 1950, 1970, 2065, 2035],
  [1850, 1745, 1900, 1980, 2010, 2090, 2055],
  [1900, 1795, 1935, 2015, 2050, 2115, 2080],
  [1950, 1850, 1965, 2045, 2095, 2140, 2100],
  [2000, 1900, 1995, 2080, 2135, 2165, 2120],
  [2100, 2005, 2055, 2145, 2215, 2215, 2165],
  [2200, 2110, 2110, 2210, 2300, 2260, 2205],
  [2300, 2215, 2165, 2275, 2380, 2310, 2245],
  [2400, 2320, 2215, 2340, 2465, 2355, 2280],
  [2500, 2425, 2260, 2410, 2550, 2400, 2320],
  [2600, 2530, 2300, 2475, 2635, 2445, 2350],
  [2700, 2630, 2340, 2540, 2715, 2490, 2385],
  [2800, 2725, 2375, 2610, 2800, 2530, 2415],
  [2900, 2825, 2405, 2675, 2885, 2575, 2440],
  [3000, 2915, 2430, 2745, 2970, 2615, 2465],
];

const COLUMNS = {
  chesscomBlitz: 0, chesscomBullet: 1, chesscomRapid: 2,
  lichessBlitz: 3, lichessBullet: 4, lichessRapid: 5, lichessClassical: 6,
} as const;

export type Scale = 'fide' | keyof typeof COLUMNS;

const SCALES: Record<Site, Record<GameType, Scale>> = {
  lichess: {
    ultraBullet: 'lichessBullet', bullet: 'lichessBullet', blitz: 'lichessBlitz', rapid: 'lichessRapid',
    classical: 'lichessClassical', correspondence: 'lichessClassical', daily: 'lichessClassical',
  },
  chesscom: {
    ultraBullet: 'chesscomBullet', bullet: 'chesscomBullet', blitz: 'chesscomBlitz', rapid: 'chesscomRapid',
    classical: 'chesscomRapid', correspondence: 'chesscomRapid', daily: 'chesscomRapid',
  },
};

/** The scale of a game's ratings; a game of unknown type counts as blitz. */
export function scaleOf(site: Site, type: GameType | null): Scale {
  return SCALES[site][type ?? 'blitz'];
}

// ChessGoals calls its FIDE data unreliable below about 1550, so this is only a suggestion.
const FIDE: Anchors = [
  [1700, 1655], [1740, 1755], [1780, 1820], [1800, 1850], [1820, 1885], [1840, 1915], [1865, 1950],
  [1890, 1980], [1915, 2015], [1940, 2045], [1965, 2080], [2020, 2145], [2075, 2210], [2135, 2275],
  [2190, 2340], [2245, 2410], [2300, 2475], [2350, 2540], [2400, 2610], [2445, 2675], [2485, 2745],
];

const anchorsOf = (scale: Scale): Anchors =>
  scale === 'fide' ? FIDE : ROWS.map(row => [row[COLUMNS[scale]], row[COLUMNS.lichessBlitz]] as const);

export function toLichessBlitz(scale: Scale, rating: number): number {
  const anchors = anchorsOf(scale);
  const first = anchors[0];
  const last = anchors[anchors.length - 1];
  let result: number;
  if (rating <= first[0]) {
    result = rating + (first[1] - first[0]);
  } else if (rating >= last[0]) {
    result = rating + (last[1] - last[0]);
  } else {
    const upper = anchors.findIndex(([from]) => from >= rating);
    const [x0, y0] = anchors[upper - 1];
    const [x1, y1] = anchors[upper];
    result = y0 + ((rating - x0) / (x1 - x0)) * (y1 - y0);
  }
  return Math.min(MAX_RATING, Math.max(MIN_RATING, Math.round(result)));
}

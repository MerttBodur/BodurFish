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

// [rating on the source scale, Lichess blitz rating] pairs from ChessGoals (July 2026).
type Anchors = readonly (readonly [number, number])[];

const CHESSCOM_BLITZ: Anchors = [
  [500, 1090], [600, 1160], [700, 1225], [800, 1290], [900, 1360], [1000, 1425], [1100, 1490],
  [1200, 1555], [1300, 1620], [1400, 1685], [1500, 1755], [1600, 1820], [1700, 1885], [1800, 1950],
  [1900, 2015], [2000, 2080], [2100, 2145], [2200, 2210], [2300, 2275], [2400, 2340], [2500, 2410],
  [2600, 2475], [2700, 2540], [2800, 2610], [2900, 2675], [3000, 2745],
];

// ChessGoals calls its FIDE data unreliable below about 1550, so this is only a suggestion.
const FIDE: Anchors = [
  [1700, 1655], [1740, 1755], [1780, 1820], [1800, 1850], [1820, 1885], [1840, 1915], [1865, 1950],
  [1890, 1980], [1915, 2015], [1940, 2045], [1965, 2080], [2020, 2145], [2075, 2210], [2135, 2275],
  [2190, 2340], [2245, 2410], [2300, 2475], [2350, 2540], [2400, 2610], [2445, 2675], [2485, 2745],
];

const TABLES = { chesscom: CHESSCOM_BLITZ, fide: FIDE } as const;

export function toLichessBlitz(scale: 'chesscom' | 'fide', rating: number): number {
  const anchors = TABLES[scale];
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

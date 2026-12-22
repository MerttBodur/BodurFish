/** The Maia-3 levels, Lichess blitz scale: 600, 700, ..., 2600. */
export const LEVELS: readonly number[] = Object.freeze(Array.from({ length: 21 }, (_, i) => 600 + 100 * i));

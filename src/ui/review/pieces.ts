// Piece images for chessground. The piece shapes (paths and styles) come from the design handoff,
// Documentations/chess-review-handoff/Main.dc.html (`PIECE`).

const INK = '#1D2321';
const WHITE = '#FFFFFF';

const circle = (x: number, y: number, r: number) => `M${x - r} ${y}a${r} ${r} 0 1 1 ${2 * r} 0a${r} ${r} 0 1 1 ${-2 * r} 0Z`;
const BASE = 'M22 90V84Q22 76 30 76H70Q78 76 78 84V90Z';

// For each piece: its outline, then its inner lines.
const PIECE: Record<string, [string, string]> = {
  pawn: [circle(50, 36, 15) + 'M41 46H59Q59 64 70 78H30Q41 64 41 46Z' + BASE, 'M34 77H66'],
  rook: ['M26 18H38V27H44V18H56V27H62V18H74V40L67 46V78H33V46L26 40Z' + BASE, 'M36 46H64M34 77H66'],
  knight: ['M34 78Q32 62 46 52L34 56Q24 58 21 50L19 44Q28 32 36 24L38 12L47 20Q74 24 74 56Q74 68 70 78Z' + BASE,
    'M41 34h.01M56 29Q66 39 65 56M34 77H66'],
  bishop: [circle(50, 14, 6) + 'M50 18Q72 36 68 52Q66 58 60 60Q60 70 68 78H32Q40 70 40 60Q34 58 32 52Q28 36 50 18Z' + BASE,
    'M57 30L48 43M41 60H59M34 77H66'],
  queen: ['M18 26L34 44L38 18L50 40L62 18L66 44L82 26L72 78H28Z' +
    circle(18, 24, 5) + circle(38, 16, 5) + circle(62, 16, 5) + circle(82, 24, 5) + BASE, 'M32 62H68M34 77H66'],
  king: ['M46 6H54V13H61V21H54V40H46V21H39V13H46Z' +
    'M50 38Q58 28 70 29Q86 33 80 50Q76 60 70 66V78H30V66Q24 60 20 50Q14 33 30 29Q42 28 50 38Z' + BASE,
  'M50 44V62M34 66H66M34 77H66'],
};

function pieceSvg([outline, lines]: [string, string], color: 'white' | 'black'): string {
  const fill = color === 'white' ? WHITE : INK;
  const line = color === 'white' ? INK : WHITE;
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">' +
    `<path d="${outline}" fill="${fill}" stroke="${INK}" stroke-width="7" stroke-linejoin="round" paint-order="stroke"/>` +
    `<path d="${lines}" fill="none" stroke="${line}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>` +
    '</svg>';
}

/** The 12 piece rules, for chessground and the promotion choice, each with its image as an SVG data URL. */
export function pieceCss(): string {
  return Object.entries(PIECE).flatMap(([role, shape]) => (['white', 'black'] as const).map(color =>
    `.cg-wrap piece.${role}.${color}, .promotion .${role}.${color} { background-image: url("data:image/svg+xml,${encodeURIComponent(pieceSvg(shape, color))}"); }`,
  )).join('\n');
}
